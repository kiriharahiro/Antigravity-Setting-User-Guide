/**
 * 【第1層：Static（静的解析）テスト】
 * コードを実行せずに index.html の構造・構文・セキュリティ・データ整合性を検査します。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.resolve(__dirname, '..', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

test('Static-1: HTMLの基本構造・必須メタタグが揃っている', () => {
  assert.match(html, /^<!DOCTYPE html>/i, 'DOCTYPE宣言が必要です');
  assert.match(html, /<html lang="ja">/i, 'lang="ja" が設定されていること');
  assert.match(html, /<meta charset="UTF-8">/i, 'UTF-8 文字コード指定があること');
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1\.0">/i, 'viewport設定があること');
  assert.match(html, /<\/html>\s*$/i, '</html> で正しく閉じていること');
});

test('Static-2: HTML内に重複した id 属性が存在しない', () => {
  const idMatches = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  const seen = new Set();
  const duplicates = [];
  for (const id of idMatches) {
    if (seen.has(id)) duplicates.push(id);
    seen.add(id);
  }
  assert.deepEqual(duplicates, [], `重複IDが見つかりました: ${duplicates.join(', ')}`);
});

test('Static-3: インライン JavaScript に構文エラーがない', () => {
  const scriptMatches = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(scriptMatches.length > 0, '<script> タグが存在すること');
  for (const [, code] of scriptMatches) {
    assert.doesNotThrow(() => new Function(code), 'JavaScript に構文エラーがあります');
  }
});

test('Static-4: すべての外部リンク（target="_blank"）に rel="noopener noreferrer" が設定されている', () => {
  const blankLinks = [...html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/gi)].map((m) => m[0]);
  assert.ok(blankLinks.length > 0, '外部リンクが存在すること');
  for (const tag of blankLinks) {
    assert.match(tag, /rel="noopener noreferrer"/i, `rel="noopener noreferrer" が欠落しています: ${tag}`);
  }
});

test('Static-5: 機密情報（APIキーや秘密鍵パターン）がハードコードされていない', () => {
  const secretPatterns = [
    /AIza[0-9A-Za-z\-_]{35}/,
    /sk-[A-Za-z0-9]{20,}/,
    /ghp_[A-Za-z0-9]{20,}/,
    /-----BEGIN (RSA |EC |)PRIVATE KEY-----/
  ];
  for (const pattern of secretPatterns) {
    assert.doesNotMatch(html, pattern, `機密情報パターンが検出されました: ${pattern}`);
  }
});

test('Static-6: v02のスマホ向けCSS仕様（ヘッダー圧縮・横スクロール防止）が含まれている', () => {
  assert.match(html, /header\.is-compact/, 'header.is-compact ルールが存在すること');
  assert.match(html, /grid-template-columns:\s*minmax\(0,\s*1fr\)/, 'minmax(0, 1fr) による横はみ出し防止があること');
  assert.match(html, /overflow-x:\s*clip/, 'overflow-x: clip による横スクロール防止があること');
  assert.match(html, /id="headerToggleBtn"/, 'ヘッダー縮小ボタンが存在すること');
});

test('Static-7: 検索入力欄に過長入力防止の maxlength 属性が設定されている', () => {
  assert.match(html, /id="searchInput"[\s\S]*?maxlength="\d+"/i, 'searchInput に maxlength が設定されていること');
});
