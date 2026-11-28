/**
 * 【第3層：Integration（統合）テスト】
 * DOMイベント・検索・一覧描画・詳細表示・ヘッダー縮小トグルの部品間連携を検証します。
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

// 部品間連携を検証するための軽量DOMエミュレータ
class MiniElement {
  constructor(id = '', dataset = {}) {
    this.id = id;
    this.value = '';
    this.textContent = '';
    this.innerHTML = '';
    this.href = '';
    this.style = {};
    this.dataset = dataset;
    this.attributes = {};
    this.listeners = {};
    this._classes = new Set();
    this.classList = {
      add: (...cls) => cls.forEach((c) => this._classes.add(c)),
      remove: (...cls) => cls.forEach((c) => this._classes.delete(c)),
      contains: (c) => this._classes.has(c),
      toggle: (c) => {
        if (this._classes.has(c)) {
          this._classes.delete(c);
          return false;
        }
        this._classes.add(c);
        return true;
      }
    };
  }
  addEventListener(type, fn) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(fn);
  }
  dispatch(type, eventObj = {}) {
    (this.listeners[type] || []).forEach((fn) => fn(eventObj));
  }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k]; }
  querySelectorAll() { return []; }
  matches() { return false; }
  focus() {}
  select() {}
  scrollTo() {}
  scrollBy() {}
  scrollIntoView() {}
}

function bootAppInMiniDom() {
  const byId = new Map();
  const getEl = (id) => {
    if (!byId.has(id)) byId.set(id, new MiniElement(id));
    return byId.get(id);
  };

  // カテゴリチップを用意
  const chipAll = new MiniElement('chip-all', { category: 'all' });
  chipAll.classList.add('chip', 'active');
  chipAll.setAttribute('data-category', 'all');
  const chipSummary = new MiniElement('chip-summary', { category: '総集編' });
  chipSummary.classList.add('chip');
  chipSummary.setAttribute('data-category', '総集編');
  chipSummary.textContent = '総集編';
  chipSummary.closest = (sel) => (sel === '.chip' ? chipSummary : null);
  const filterChips = getEl('filterChips');
  filterChips.querySelectorAll = () => [chipAll, chipSummary];

  const context = {
    document: {
      getElementById: getEl,
      querySelectorAll: () => [],
      addEventListener() {},
      activeElement: null
    },
    window: { scrollBy() {}, addEventListener() {}, innerWidth: 390 },
    navigator: { clipboard: { writeText: async () => {} } },
    performance: { now: () => 1000 },
    setTimeout: () => 1,
    clearTimeout: () => {},
    console
  };

  vm.createContext(context);
  vm.runInContext(scriptCode, context);
  return { getEl, chipAll, chipSummary, filterChips };
}

test('Integration-1: 初期起動時に全36件が描画され、第1回が詳細ペインに自動表示される', () => {
  const { getEl } = bootAppInMiniDom();
  assert.equal(getEl('resultCount').textContent, 36);
  assert.equal(getEl('detailEp').textContent, '第1回');
  assert.equal(getEl('placeholderView').style.display, 'none');
  assert.equal(getEl('detailContent').style.display, 'flex');
});

test('Integration-2: 検索入力 → 絞り込み＆クリアボタン表示 → クリアボタン押下で全36件復帰', () => {
  const { getEl } = bootAppInMiniDom();
  const searchInput = getEl('searchInput');
  const clearBtn = getEl('clearBtn');
  const resultCount = getEl('resultCount');

  // 検索入力
  searchInput.value = 'afterDelay';
  searchInput.dispatch('input');
  assert.ok(Number(resultCount.textContent) >= 1 && Number(resultCount.textContent) < 36, '検索件数が絞り込まれること');
  assert.equal(clearBtn.style.display, 'block', 'クリアボタンが表示されること');

  // クリアボタン押下
  clearBtn.dispatch('click');
  assert.equal(searchInput.value, '', '入力欄が空になること');
  assert.equal(resultCount.textContent, 36, '全36件に戻ること');
  assert.equal(clearBtn.style.display, 'none', 'クリアボタンが非表示に戻ること');
});

test('Integration-3: カテゴリチップクリックで active 切替と件数絞り込みが連動する', () => {
  const { getEl, chipAll, chipSummary, filterChips } = bootAppInMiniDom();

  filterChips.dispatch('click', { target: chipSummary });

  assert.equal(chipAll.classList.contains('active'), false);
  assert.equal(chipSummary.classList.contains('active'), true);
  assert.equal(getEl('resultCount').textContent, 2, '総集編の2件に絞り込まれること');
});

test('Integration-4: スマホ用ヘッダー縮小ボタンで is-compact・文言・aria-expanded が連動する', () => {
  const { getEl } = bootAppInMiniDom();
  const header = getEl('appHeader');
  const toggleBtn = getEl('headerToggleBtn');

  // 縮小クリック
  toggleBtn.dispatch('click');
  assert.equal(header.classList.contains('is-compact'), true, 'is-compact が付与されること');
  assert.equal(toggleBtn.textContent, '▼ 展開', 'ボタン文言が「▼ 展開」に変わること');
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'false', 'aria-expanded が false になること');

  // 展開クリック
  toggleBtn.dispatch('click');
  assert.equal(header.classList.contains('is-compact'), false, 'is-compact が解除されること');
  assert.equal(toggleBtn.textContent, '▲ 縮小', 'ボタン文言が「▲ 縮小」に戻ること');
  assert.equal(toggleBtn.getAttribute('aria-expanded'), 'true', 'aria-expanded が true に戻ること');
});
