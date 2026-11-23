#!/usr/bin/env node
// Focused D-line browser acceptance; CDP approach follows verify-ai-helper-model.mjs.
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const base = process.env.BASE_URL || 'http://127.0.0.1:5268';
const port = Number(process.env.CDP_PORT || 9388);
const out = process.env.OUT_DIR || 'experiments/ai-helper-2026-11-14/out/s1-daccept-2026-11-23';
const chromeBin = process.env.CHROME_BIN || `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
mkdirSync(out, { recursive: true });
mkdirSync('.tmp-build', { recursive: true });
const profile = mkdtempSync(join(process.cwd(), '.tmp-build', 'chrome-doc-'));
// Chrome 的进程单例 socket 由 TMPDIR 拼出，超过 107 字符的 unix socket 上限就 FATAL 退出；
// 本仓库路径很长，TMPDIR=.tmp-build 时会必死，而 stdio=ignore 只剩「CDP unavailable」。
// 故单独给 Chrome 一个短 TMPDIR（只放 socket 与崩溃转储，空间占用极小）。
const chromeTmp = mkdtempSync(join('/tmp', 'cc-cdp-'));
const chrome = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu', '--window-size=1440,900', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `${base}/#/editor/1`], { stdio: 'ignore', env: { ...process.env, TMPDIR: chromeTmp } });
let ws;
let passes = 0;
let failures = 0;
const check = (label, value, detail = '') => { console.log(`${value ? 'PASS' : 'FAIL'} ${label}${value ? '' : ` ${JSON.stringify(detail)}`}`); if (value) passes++; else failures++; };
try {
  let target;
  for (let i = 0; i < 120 && !target; i++) {
    try { target = (await (await globalThis.fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === 'page' && x.url.startsWith('http')); } catch { /* Chrome starting */ }
    if (!target) await sleep(250);
  }
  if (!target) throw new Error('Chrome CDP unavailable');
  ws = new globalThis.WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  const external = [];
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Network.requestWillBeSent') {
      const u = m.params.request.url;
      if (/^https?:/.test(u) && !u.startsWith(base)) external.push(u);
    }
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
  const js = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result?.result?.value; };
  const wait = async (expr, timeout = 45000) => { for (let t = 0; t < timeout; t += 200) { if (await js(expr)) return true; await sleep(200); } return false; };
  const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, `${name}.png`), Buffer.from(r.result.data, 'base64')); };
  const query = async (selector, value) => js(`(() => {const e=document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)}); e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  check('编辑器就绪', await wait("!!document.querySelector('.editor-view')", 90000));
  check('打开助手', await js("(() => {const e=[...document.querySelectorAll('.activity-btn')].find(x=>x.title==='问答助手'); if(!e)return false;e.click();return true})()"));
  check('文档输入就绪', await wait("!!document.querySelector('.dsp-input')"));
  await query('.dsp-input', 'SM4 密钥扩展');
  check('文档有答案', await wait("document.querySelectorAll('.ac-item').length>0"));
  const cite = await js("[...document.querySelectorAll('.ac-item')].map(e=>({text:e.querySelector('.ac-text')?.textContent,button:e.querySelector('button')?.textContent}))");
  check('每句有独立可点击引用', cite.length > 0 && cite.every((x) => x.text && /^\[\d+\]$/.test(x.button)), cite);
  check('出处含路径行号', await js("/docs\\/.+:\\d+/.test(document.querySelector('.ac-source')?.textContent || '')"));
  check('模型默认关闭', await js("document.querySelector('.as-toggle input')?.checked === false"));
  await shot('doc-answer');
  await query('.dsp-input', '如何用 TensorFlow 训练卷积神经网络');
  check('无依据明说拒答', await wait("document.querySelector('.ac-miss-text')?.textContent.includes('没有找到能直接回答')"));
  check('拒答未冒充答案', await js("document.querySelectorAll('.ac-item').length===0")); await shot('refusal');
  await query('.dsp-input', 'zzzxqv987654321');
  check('零命中也明确拒答', await wait("document.querySelector('.ac-miss-text')?.textContent.includes('没有找到能直接回答') && document.querySelector('.dsp-results')===null"));
  await js("document.querySelector('.dsp-pdf-toggle input').click()");
  await query('.dsp-input', 'FIPS 197 Advanced Encryption Standard');
  check('文献 PDF 命中有页码', await wait("[...document.querySelectorAll('.dsp-item')].some(e=>e.querySelector('.dsp-kind-pdf') && /pdf.*\\d/i.test(e.querySelector('.dsp-item-loc')?.textContent||''))", 60000)); await shot('literature');
  await js("[...document.querySelectorAll('.aip-tab')].find(e=>e.textContent.includes('查积木') || e.textContent.includes('查块')).click()");
  check('积木输入就绪', await wait("!!document.querySelector('.bsp-input')"));
  await query('.bsp-input', 'SM4');
  check('积木检索有结果', await wait("document.querySelectorAll('.bsp-item').length>0")); await shot('blocks');
  check('无外部网络请求', external.length === 0, external);
  console.log(`RESULT ${passes} passed, ${failures} failed`);
  if (failures) process.exitCode = 1;
} catch (error) { console.error('ENV/ERROR', error); process.exitCode = 2; }
finally { ws?.close(); chrome.kill(); }
