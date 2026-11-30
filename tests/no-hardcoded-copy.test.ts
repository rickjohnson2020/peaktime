import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// CLAUDE.md: 画面に出す文言は lib/copy.ts にまとめ、コンポーネントに直書きしない（Phase 1.2b）。
// components/ と app/ の .tsx から、英語の文言らしきものを探す。
// コメントは除いてから調べる。記号だけのテキスト（"↺" など）は対象外。

const ROOTS = ["components", "app"];

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return full.endsWith(".tsx") ? [full] : [];
  });
}

function stripComments(src: string): string {
  return src
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "") // JSX のコメント
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/** ソースから、直書きの文言らしきものを返す */
export function findHardcodedCopy(source: string): string[] {
  const src = stripComments(source);
  const hits: string[] = [];

  // JSX のテキスト: >Start< のように、タグの間に英字が直接書かれているもの。
  // コード（a > b && c < d、() => ...）の誤検出を避けるため、コードに使う記号を含むものは除く
  // 「=>」の「>」（アロー関数・関数の型）は JSX のタグではないので除く（例: `=> Promise<void>`）
  for (const m of src.matchAll(/(?<!=)>([^<>{}]*)</g)) {
    const text = m[1].trim();
    if (/[A-Za-z]{2,}/.test(text) && !/[(){};=&|]/.test(text)) hits.push(`>${text}<`);
  }

  // 画面や支援技術に出る属性: aria-label="Reset" など
  for (const m of src.matchAll(/\b(aria-label|title|placeholder|alt)="([^"]*[A-Za-z][^"]*)"/g)) {
    hits.push(`${m[1]}="${m[2]}"`);
  }
  return hits;
}

describe("文言の直書きチェック（Phase 1.2b）", () => {
  it("components/ と app/ に英語の文言が直書きされていない（lib/copy.ts を使う）", () => {
    const files = ROOTS.flatMap((d) => tsxFiles(path.join(process.cwd(), d)));
    expect(files.length).toBeGreaterThan(0);

    const hits = files.flatMap((f) =>
      findHardcodedCopy(readFileSync(f, "utf8")).map((h) => `${path.relative(process.cwd(), f)}: ${h}`),
    );
    expect(hits).toEqual([]);
  });

  it("直書きを見つけられる", () => {
    const sample = `
      <button aria-label="Close panel" onClick={() => close()}>Start now</button>
      <p title={copy.hint}>{copy.label}</p>
    `;
    expect(findHardcodedCopy(sample)).toEqual([">Start now<", 'aria-label="Close panel"']);
  });

  it("コード・コメント・記号だけのテキストは誤検出しない", () => {
    const sample = `
      // <span>Old label</span>
      {/* <b>Note</b> */}
      const ok = a > b && c < d;
      const f = (x: Array<string>) => x.length > 0 ? x : null;
      type Handle = { fadeTo: (volume: number) => Promise<void> };
      <span aria-hidden="true">{"\\u21BA"}</span>
      <span>↺</span>
      <span>: 12</span>
    `;
    expect(findHardcodedCopy(sample)).toEqual([]);
  });
});
