/**
 * Demo 生成代码回归 harness
 * 用法:
 *   node dist-verify/verify-demo.js <demo.json>            # 仅打印生成代码
 *   node dist-verify/verify-demo.js <demo.json> --exec     # 执行生成代码 + 对比仓库登记的期望输出
 *
 * 加载 Blockly workspace JSON → 生成 Python/JS 代码（headless + jsdom DOM 桩）
 * --exec 模式: 通过 demos/tests.json 注册表取每 demo 的 driver 片段与期望输出；该回归仅说明
 * 生成代码符合仓库回归项，不代表独立标准符合性或正式算法验证。
 * 附加到生成代码后执行（python3 / node），对比 stdout。
 */
import { JSDOM } from 'jsdom';
import { TYPE_BYTES } from '@/constants/block-types';

const DRIVER_TIMEOUT_MS = 25_000;

interface TestSpec {
  py: { driver: string; expect: string };
  js: { driver: string; expect: string };
  /**
   * C 腿可选：只有登记的 demo 才跑。C 腿的 `driver` 与 py/js 语义不同——
   * 它是插进生成代码 main() 输出区的 C 片段，空串表示用生成器的默认打印。
   * 未登记 `c` 的 demo 输出 `[C] SKIPPED`，不参与 allPass。
   */
  c?: { driver: string; expect: string };
}

type DemoGlobals = typeof globalThis & {
  document: unknown;
  window: unknown;
  DOMParser: unknown;
  XMLSerializer: unknown;
  Node: unknown;
  Element: unknown;
};

function errorDetail(error: unknown, field: 'message' | 'stderr'): string {
  if (error instanceof Error && field === 'message') return error.message;
  if (typeof error === 'object' && error !== null && field in error) {
    return String((error as Record<string, unknown>)[field] ?? '');
  }
  return String(error);
}

async function main() {
  const file = process.argv[2];
  const execMode = process.argv.includes('--exec');
  if (!file) {
    console.error('用法: node dist-verify/verify-demo.js <demo.json> [--exec]');
    process.exit(1);
  }

  // headless DOM 桩（必须在 import Blockly 前设置）
  const dom = new JSDOM('<!DOCTYPE html><body></body>', { url: 'http://localhost/' });
  const demoGlobals = globalThis as DemoGlobals;
  demoGlobals.document = dom.window.document;
  demoGlobals.window = dom.window;
  demoGlobals.DOMParser = dom.window.DOMParser;
  demoGlobals.XMLSerializer = dom.window.XMLSerializer;
  demoGlobals.Node = dom.window.Node;
  demoGlobals.Element = dom.window.Element;

  // 动态 import（确保 DOM 桩先于 Blockly 模块初始化）
  const Blockly = (await import('blockly/core')).default ?? await import('blockly/core');
  // headless 环境无 i18n 加载：setLocale 灌入官方英文消息（原生块 + FieldVariable 所需全部 Msg 键；
  // v13 的 msg/*.mjs 只导出常量不自动设置 Msg，必须显式 setLocale）
  const { setLocale } = await import('blockly/core');
  const enMsgs = await import('blockly/msg/en');
  setLocale(enMsgs);
  await import('blockly/blocks');
  await import('@/blocks');
  await import('@/generators/python');
  await import('@/generators/javascript');
  const { pythonGenerator } = await import('blockly/python');
  const { javascriptGenerator } = await import('blockly/javascript');
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { execFileSync } = await import('node:child_process');
  // 旧变量名沿用一轮：已有脚本或 shell 配置里导出的 CIPHER_CAT_PYTHON 仍然有效，
  // 新名优先。下个大版本再删旧名。
  const pythonCommand = process.env.METACRYPTO_PYTHON ||
    process.env.CIPHER_CAT_PYTHON ||
    (process.platform === 'win32' ? 'python' : 'python3');

  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  const ws = new Blockly.Workspace();
  Blockly.serialization.workspaces.load(json, ws);

  const byteBlockTypes = execMode
    ? new Set(
      ws.getAllBlocks(false)
        .filter((block) => block.outputConnection?.getCheck()?.includes(TYPE_BYTES))
        .map((block) => block.type),
      )
    : new Set<string>();
  if (byteBlockTypes.size > 0) {
    for (const type of byteBlockTypes) {
      const jsOriginal = javascriptGenerator.forBlock[type];
      const pyOriginal = pythonGenerator.forBlock[type];
      if (!jsOriginal || !pyOriginal) throw new Error(`Missing code generator for Bytes block ${type}`);
      javascriptGenerator.forBlock[type] = function (block, generator) {
        const result = jsOriginal(block, generator);
        if (!Array.isArray(result)) throw new Error(`Bytes block ${type} did not generate a value expression`);
        return [`_metacrypto_assert_bytes_output(${result[0]}, ${JSON.stringify(type)})`, result[1]];
      };
      pythonGenerator.forBlock[type] = function (block, generator) {
        const result = pyOriginal(block, generator);
        if (!Array.isArray(result)) throw new Error(`Bytes block ${type} did not generate a value expression`);
        return [`_metacrypto_assert_bytes_output(${result[0]}, ${JSON.stringify(type)})`, result[1]];
      };
    }
  }

  const defs = ws.getBlocksByType('procedures_defreturn', false);
  console.log('== def 函数:', defs.map((b) => b.getFieldValue('NAME')));

  let pyCode = pythonGenerator.workspaceToCode(ws) as string;
  let jsCode = javascriptGenerator.workspaceToCode(ws) as string;
  if (execMode) {
    if (byteBlockTypes.size > 0) {
      pyCode = [
        'def _metacrypto_assert_bytes_output(value, block_type):',
        '    if type(value) is not bytes:',
        '        raise TypeError(f"{block_type} declares Bytes but returned {type(value).__name__}")',
        '    return value',
        '',
        pyCode,
      ].join('\n');
      jsCode = [
        'function _metacrypto_assert_bytes_output(value, blockType) {',
        '  var typedArrayName = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(Uint8Array.prototype), Symbol.toStringTag).get;',
        '  if (!ArrayBuffer.isView(value) || typedArrayName.call(value) !== "Uint8Array" || Object.getPrototypeOf(value) !== Uint8Array.prototype) throw new TypeError(blockType + " declares Bytes but returned " + Object.prototype.toString.call(value));',
        '  return value;',
        '}',
        jsCode,
      ].join('\n');
    }
  }

  if (!execMode) {
    console.log('\n===== PYTHON =====');
    console.log(pyCode);
    console.log('\n===== JAVASCRIPT =====');
    console.log(jsCode);
    return;
  }

  // --exec: 读取测试注册表
  const registry: Record<string, TestSpec> = JSON.parse(
    fs.readFileSync('demos/tests.json', 'utf8'),
  );
  const normalizedFile = file.replaceAll('\\', '/');
  const demosMarker = '/demos/';
  const demosIndex = normalizedFile.lastIndexOf(demosMarker);
  const rel = demosIndex >= 0
    ? normalizedFile.slice(demosIndex + demosMarker.length)
    : normalizedFile.replace(/^demos\//, '');
  const spec = registry[rel];
  if (!spec) {
    console.error(`FAIL: demos/tests.json 缺 ${rel} 的测试规格`);
    process.exit(1);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'metacrypto-verify-'));
  const results: Array<{ lang: string; pass: boolean; got: string; expect: string; skipped?: boolean }> = [];

  // Python
  let pyFile = '';
  try {
    const pyDriver = `${pyCode}\n${spec.py.driver}\n`;
    pyFile = `${tmpDir}/demo.py`;
    fs.writeFileSync(pyFile, pyDriver);
    const stdout = execFileSync(pythonCommand, [pyFile], {
      encoding: 'utf8',
      timeout: DRIVER_TIMEOUT_MS,
    }).trim();
    const pass = stdout === spec.py.expect;
    results.push({ lang: 'Python', pass, got: stdout, expect: spec.py.expect });
  } catch (e: unknown) {
    results.push({ lang: 'Python', pass: false, got: `EXEC ERROR: ${errorDetail(e, 'message')} | stderr: ${errorDetail(e, 'stderr')} | file: ${pyFile}`, expect: spec.py.expect });
  }

  // JS
  let jsFile = '';
  try {
    const jsDriver = `${jsCode}\n${spec.js.driver}\n`;
    jsFile = `${tmpDir}/demo.js`;
    fs.writeFileSync(jsFile, jsDriver);
    const stdout = execFileSync(process.execPath, [jsFile], {
      encoding: 'utf8',
      timeout: DRIVER_TIMEOUT_MS,
    }).trim();
    const pass = stdout === spec.js.expect;
    results.push({ lang: 'JS', pass, got: stdout, expect: spec.js.expect });
  } catch (e: unknown) {
    results.push({ lang: 'JS', pass: false, got: `EXEC ERROR: ${errorDetail(e, 'message')} | stderr: ${errorDetail(e, 'stderr')} | file: ${jsFile}`, expect: spec.js.expect });
  }

  // C（可选腿）：只有 tests.json 里该 demo 登记了 `c` 字段才跑。
  // 生成器是普通 node 脚本（不经 vite），运行时是脚本旁边的 cc_rt.c；不新增 vite 入口。
  // 路径与上面的 demos/tests.json 一样按 cwd 解析（verify-demos.mjs 以仓库根为 cwd 调用）。
  const cBackendDir = path.resolve(process.cwd(), 'scripts/c-backend');
  const cGenerator = path.join(cBackendDir, 'cgen.mjs');
  const cRuntime = path.join(cBackendDir, 'cc_rt.c');
  const ccCommand = process.env.METACRYPTO_CC || 'gcc';
  if (!spec.c) {
    results.push({ lang: 'C', pass: true, skipped: true, got: '', expect: '' });
  } else {
    let cSrc = '';
    try {
      const driverFile = path.join(tmpDir, 'driver.c');
      const driverText = spec.c.driver ?? '';
      fs.writeFileSync(driverFile, driverText);
      let src: string;
      try {
        src = execFileSync(process.execPath, [cGenerator, path.resolve(file), '--driver', driverFile], {
          encoding: 'utf8',
          timeout: DRIVER_TIMEOUT_MS,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (genError: unknown) {
        // 生成器把可读原因打在 stderr 的 C-GEN-ERROR 行上，转成一行失败理由。
        const detail = errorDetail(genError, 'stderr').trim().split('\n').filter(Boolean).pop()
          ?? errorDetail(genError, 'message');
        throw new Error(`C 代码生成失败: ${detail}`, { cause: genError });
      }
      cSrc = path.join(tmpDir, 'demo.c');
      fs.writeFileSync(cSrc, src);
      const cBin = path.join(tmpDir, 'demo-c');
      execFileSync(ccCommand, [
        '-std=c11', '-O2',
        '-I', cBackendDir,
        '-o', cBin, cSrc, cRuntime,
      ], { encoding: 'utf8', timeout: DRIVER_TIMEOUT_MS, stdio: ['ignore', 'pipe', 'pipe'] });
      const stdout = execFileSync(cBin, [], {
        encoding: 'utf8',
        timeout: DRIVER_TIMEOUT_MS,
      }).trim();
      const pass = stdout === spec.c.expect;
      results.push({ lang: 'C', pass, got: stdout, expect: spec.c.expect });
    } catch (e: unknown) {
      const message = errorDetail(e, 'message');
      const parts = [`C 腿失败: ${message}`];
      const notFound = /ENOENT/.test(message);
      if (notFound && message.includes(ccCommand)) {
        parts.push(`未找到 C 编译器 \`${ccCommand}\`：该 demo 登记了 c 腿，需装好 gcc 或用 METACRYPTO_CC 指定`);
      }
      // 生成器的 C-GEN-ERROR 行已并进 message，stderr 与之重复时不重复贴。
      const stderr = errorDetail(e, 'stderr').trim();
      if (stderr && !stderr.includes(message)) {
        parts.push(`stderr: ${stderr.split('\n').filter(Boolean).slice(-3).join(' | ')}`);
      }
      if (cSrc) parts.push(`src: ${cSrc}`);
      results.push({
        lang: 'C',
        pass: false,
        got: parts.join(' | '),
        expect: spec.c.expect,
      });
    }
  }

  let allPass = true;
  for (const r of results) {
    if (r.skipped) {
      console.log('\n[C] SKIPPED (未登记 c 腿)');
      continue;
    }
    console.log(`\n[${r.lang}] ${r.pass ? 'PASS' : 'FAIL'}`);
    if (!r.pass) {
      allPass = false;
      console.log(`  expect: ${r.expect}`);
      console.log(`  got:    ${r.got}`);
    }
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log(allPass ? '\n=== DEMO REGRESSION PASS ===' : '\n=== DEMO REGRESSION MISMATCH ===');
  process.exit(allPass ? 0 : 1);
}

main().catch((e) => {
  console.error('FAILED:', e);
  process.exit(1);
});
