/**
 * 诊断袋：同一条诊断（行号 + 种类 + 码 + 文案）只记一次，附带源码片段供面板定位。
 *
 * `unsupported` 与 `semantic-drift` 必须分开：前者是「块模型里没有这个构造」，
 * 后者是「块出来了但语义不同」。面板据此决定显示成未识别还是漂移提示。
 */

import type { CDiagnostic, DiagnosticKind } from './types';

export interface DiagnosticInput {
  line: number;
  kind: DiagnosticKind;
  code: string;
  message: string;
}

export class DiagnosticBag {
  private readonly lines: string[];
  readonly items: CDiagnostic[] = [];
  private readonly seen = new Set<string>();

  constructor(sourceText: string) {
    this.lines = sourceText.split(/\r?\n/);
  }

  add({ line, kind, code, message }: DiagnosticInput): void {
    const key = `${line}:${kind}:${code}:${message}`;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.items.push({
      stage: 'V1',
      line,
      kind,
      code,
      message,
      snippet: (this.lines[line - 1] || '').trim().slice(0, 120),
    });
  }

  unsupported(line: number, code: string, message: string): void {
    this.add({ line, kind: 'unsupported', code, message });
  }

  drift(line: number, code: string, message: string): void {
    this.add({ line, kind: 'semantic-drift', code, message });
  }
}
