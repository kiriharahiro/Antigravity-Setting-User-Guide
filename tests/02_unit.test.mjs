/**
 * 【第2層：Unit（ユニット）テスト】
 * index.html 内の関数・データを1つずつ取り出し、モック環境で単体動作を検証します。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.resolve(__dirname, '..', 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const scriptCode = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/i)[1];

// ユニットテスト用：DOM初期化直前までのデータ＆純粋関数だけを安全にロードするモック
function loadUnitContext() {
  const mockSearchInput = { value: '', addEventListener() {}, focus() {}, select() {} };
  const mockEl = () => ({
    value: '',
    textContent: '',
    innerHTML: '',
    style: {},
    classList: { toggle() { return false; }, add() {}, remove() {}, contains() { return false; } },
    addEventListener() {},
    setAttribute() {},
    querySelectorAll() { return []; },
    matches() { return false; },
    scrollTo() {},
    scrollBy() {}
  });

  const elements = { searchInput: mockSearchInput };
  const context = {
    document: {
      getElementById(id) {
        if (!elements[id]) elements[id] = mockEl();
        return elements[id];
      },
      querySelectorAll() { return []; },
      addEventListener() {},
      activeElement: null
    },
    window: { scrollBy() {}, addEventListener() {}, innerWidth: 1280 },
    navigator: { clipboard: { writeText: async () => {} } },
    performance: { now: () => 1000 },
    console
  };

  vm.createContext(context);
  vm.runInContext(
    `${scriptCode}\nthis.__exports = { ARTICLES_DATA, escapeHtml, escapeRegex, formatEpisode, highlightText, getFilteredArticles, setCategory: (c) => { currentCategory = c; }, setQuery: (q) => { searchInput.value = q; } };`,
    context
  );
  return context.__exports;
}

const u = loadUnitContext();

test('Unit-1: ARTICLES_DATA は全36件で、必須11項目がすべて入力されている', () => {
  assert.equal(u.ARTICLES_DATA.length, 36, '全36記事が収録されていること');
  const requiredKeys = ['no', 'title', 'date', 'category', 'url', 'summary', 'headings', 'keywords', 'tips', 'related', 'target'];

  u.ARTICLES_DATA.forEach((art, idx) => {
    for (const key of requiredKeys) {
      assert.ok(typeof art[key] === 'string' && art[key].trim().length > 0, `記事[${idx + 1}] の ${key} が空です`);
    }
    assert.match(art.url, /^https:\/\/note\.com\//, `記事[${idx + 1}] のURL形式が不正です: ${art.url}`);
    assert.match(art.date, /^\d{4}-\d{2}-\d{2}$/, `記事[${idx + 1}] の日付形式が不正です: ${art.date}`);
  });
});

test('Unit-2: escapeHtml が XSS 危険文字を正しくエスケープする', () => {
  assert.equal(
    u.escapeHtml('<script>alert("x" & \'y\')</script>'),
    '&lt;script&gt;alert(&quot;x&quot; &amp; &#039;y&#039;)&lt;/script&gt;'
  );
});

test('Unit-3: escapeRegex が正規表現の特殊文字を安全にエスケープする', () => {
  const escaped = u.escapeRegex('a.b+c*?(d)[e]{f}^$\\|');
  assert.doesNotThrow(() => new RegExp(escaped));
  assert.ok(new RegExp(escaped).test('a.b+c*?(d)[e]{f}^$\\|'));
});

test('Unit-4: formatEpisode が1桁の前ゼロを除去する', () => {
  assert.equal(u.formatEpisode('第01回'), '第1回');
  assert.equal(u.formatEpisode('第09回'), '第9回');
  assert.equal(u.formatEpisode('第10回'), '第10回');
  assert.equal(u.formatEpisode('第36回'), '第36回');
  assert.equal(u.formatEpisode(''), '');
});

test('Unit-5: highlightText が複数キーワードを <mark> タグでハイライトする', () => {
  const out = u.highlightText('GEMINI.md と afterDelay の設定', 'afterDelay GEMINI.md');
  assert.match(out, /<mark>GEMINI\.md<\/mark>/);
  assert.match(out, /<mark>afterDelay<\/mark>/);
});

test('Unit-6: getFilteredArticles がタイトルにないTips内キーワード（afterDelay）で横断検索できる', () => {
  u.setCategory('all');
  u.setQuery('afterDelay');
  const results = u.getFilteredArticles();
  assert.ok(results.length >= 1, 'afterDelay で1件以上ヒットすること');
  assert.ok(
    results.some((a) => a.tips.toLowerCase().includes('afterdelay')),
    '実践Tipsに afterDelay を含む記事がヒットすること'
  );
});

test('Unit-7: getFilteredArticles がスペース区切りAND検索とカテゴリ絞り込みを正しく処理する', () => {
  u.setCategory('all');
  u.setQuery('GEMINI.md ルール');
  const andResults = u.getFilteredArticles();
  assert.ok(andResults.length >= 1 && andResults.length < 36, 'AND検索で適切に絞り込まれること');

  u.setQuery('');
  u.setCategory('総集編');
  const catResults = u.getFilteredArticles();
  assert.equal(catResults.length, 2, '総集編カテゴリは第35回・第36回の2件であること');

  // 状態リセット
  u.setCategory('all');
  u.setQuery('');
});

test('Unit-8: 超長文（10万文字）を入力してもクラッシュせず 500ms 以内に応答する（長大入力耐性）', () => {
  const hugeQuery = 'あ'.repeat(100000);
  const start = performance.now();
  u.setCategory('all');
  u.setQuery(hugeQuery);
  const results = u.getFilteredArticles();
  const elapsed = performance.now() - start;

  assert.equal(results.length, 0, '存在しない10万文字クエリは0件で安全に返ること');
  assert.ok(elapsed < 500, `処理時間が長すぎます: ${elapsed.toFixed(1)}ms`);

  u.setQuery('');
});

test('Unit-9: 大量のスペース区切りワード（500語AND検索）でもフリーズせず 500ms 以内に完了する（過負荷耐性）', () => {
  const manyWords = Array.from({ length: 500 }, (_, i) => `word${i}`).join(' ');
  const start = performance.now();
  u.setCategory('all');
  u.setQuery(manyWords);
  const results = u.getFilteredArticles();
  const highlighted = u.highlightText('Antigravity IDE の設定テスト', manyWords);
  const elapsed = performance.now() - start;

  assert.equal(results.length, 0);
  assert.equal(typeof highlighted, 'string');
  assert.ok(elapsed < 500, `500語処理に時間がかかりすぎています: ${elapsed.toFixed(1)}ms`);

  u.setQuery('');
});

test('Unit-10: ReDoS誘発記号・NULL文字・絵文字連続を渡しても例外やフリーズが起きない', () => {
  const evilInputs = [
    '((((((((((a+)+)+)+)+)+)+)+)+)+$',
    '\\[*+?^${}()|[]\\',
    'test\0null\u0000byte',
    '🚀'.repeat(2000)
  ];

  const start = performance.now();
  for (const input of evilInputs) {
    u.setCategory('all');
    u.setQuery(input);
    assert.doesNotThrow(() => u.getFilteredArticles(), `getFilteredArticles で例外: ${input.slice(0, 20)}`);
    assert.doesNotThrow(() => u.highlightText('aaaaaaaaaaaaaaaaaaaaaaaaaaaa!', input), `highlightText で例外: ${input.slice(0, 20)}`);
  }
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 500, `異常入力テストで遅延が発生しました: ${elapsed.toFixed(1)}ms`);

  u.setQuery('');
});
