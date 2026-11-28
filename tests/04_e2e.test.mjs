/**
 * 【第4層：E2E（エンドツーエンド）テスト】
 * 本物の Google Chrome（Headless）を立ち上げ、PC画面・スマホ画面の両方で
 * 利用者と同じ操作・描画・レイアウト（横スクロール・ヘッダー圧縮高さ）を検証します。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, '..');

function findBrowserExecutable() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const filePath = path.join(rootDir, reqPath === '/' ? 'index.html' : reqPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const mime = ext === '.html' ? 'text/html; charset=utf-8'
          : ext === '.csv' ? 'text/csv; charset=utf-8'
          : 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': mime });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/index.html` });
    });
  });
}

async function waitForCdpTarget(debugPort, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // 起動待ち
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Chrome DevTools Protocol の起動がタイムアウトしました');
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.exceptions = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.exceptions.push(msg.params.exceptionDetails.text);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJs(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Browser JS Error: ${res.exceptionDetails.text}`);
    }
    return res.result.value;
  }
  close() {
    this.ws.close();
  }
}

test('E2E: 本物のChromeでPC表示・検索操作・スマホヘッダー圧縮・横スクロールゼロを検証', async () => {
  const browserBin = findBrowserExecutable();
  assert.ok(browserBin, 'Chrome または Edge がインストールされていること');

  const { server, url } = await startStaticServer(appRoot);
  const debugPort = 9222 + Math.floor(Math.random() * 500);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'doya-e2e-'));

  const chrome = spawn(browserBin, [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    'about:blank'
  ], { stdio: 'ignore' });

  let cdp;
  try {
    const wsUrl = await waitForCdpTarget(debugPort);
    cdp = new CdpClient(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // --------------------------------------------------------
    // 1. PC画面（1280x800）でのE2E検証
    // --------------------------------------------------------
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 800, deviceScaleFactor: 1, mobile: false
    });
    await cdp.send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, 1200));

    const pcInitial = await cdp.evalJs(`(() => ({
      count: document.getElementById('resultCount').textContent,
      toggleDisplay: getComputedStyle(document.getElementById('headerToggleBtn')).display,
      firstTitle: document.getElementById('detailTitle').textContent
    }))()`);

    assert.equal(pcInitial.count, '36', 'PC初期表示で36件表示されること');
    assert.equal(pcInitial.toggleDisplay, 'none', 'PC画面ではスマホ用縮小ボタンが非表示であること');
    assert.ok(pcInitial.firstTitle.includes('一日一歩Antigravity01'), '第1回が自動選択されていること');

    // 検索操作（afterDelay）→ ヒットした記事をクリック → 詳細ペイン確認
    const searchResult = await cdp.evalJs(`(() => {
      const input = document.getElementById('searchInput');
      input.value = 'afterDelay';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const firstCard = document.querySelector('.article-item');
      firstCard.click();
      return {
        hitCount: Number(document.getElementById('resultCount').textContent),
        tipsText: document.getElementById('detailTips').textContent
      };
    })()`);

    assert.ok(searchResult.hitCount >= 1, 'afterDelay 検索でヒットすること');
    assert.match(searchResult.tipsText, /afterDelay/i, '詳細ペインのTipsに afterDelay が表示されること');

    // クリアボタンで全件復帰
    await cdp.evalJs(`document.getElementById('clearBtn').click();`);

    // --------------------------------------------------------
    // 2. スマホ画面（390x844）でのE2E検証（v02 目玉仕様）
    // --------------------------------------------------------
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true
    });
    await new Promise((r) => setTimeout(r, 400));

    const mobileBefore = await cdp.evalJs(`(() => {
      const header = document.getElementById('appHeader');
      const btn = document.getElementById('headerToggleBtn');
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        btnDisplay: getComputedStyle(btn).display,
        btnText: btn.textContent.trim(),
        headerHeight: Math.round(header.getBoundingClientRect().height),
        headerPos: getComputedStyle(header).position
      };
    })()`);

    assert.ok(
      mobileBefore.scrollWidth <= mobileBefore.innerWidth,
      `スマホ画面で横スクロールが発生しています: scrollWidth=${mobileBefore.scrollWidth}, innerWidth=${mobileBefore.innerWidth}`
    );
    assert.notEqual(mobileBefore.btnDisplay, 'none', 'スマホ画面では縮小ボタンが表示されること');
    assert.equal(mobileBefore.btnText, '▲ 縮小');
    assert.equal(mobileBefore.headerPos, 'sticky', 'ヘッダーが上部に固定されていること');

    // 「▲ 縮小」ボタンをタップ → ヘッダーが劇的に圧縮されることを実測確認
    const mobileAfterCompact = await cdp.evalJs(`(() => {
      const header = document.getElementById('appHeader');
      const btn = document.getElementById('headerToggleBtn');
      btn.click();
      return {
        isCompact: header.classList.contains('is-compact'),
        btnText: btn.textContent.trim(),
        headerHeight: Math.round(header.getBoundingClientRect().height),
        linksDisplay: getComputedStyle(document.querySelector('.header-links')).display,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      };
    })()`);

    assert.equal(mobileAfterCompact.isCompact, true, 'is-compact クラスが付与されること');
    assert.equal(mobileAfterCompact.btnText, '▼ 展開');
    assert.equal(mobileAfterCompact.linksDisplay, 'none', '外部リンクボタン群が隠れること');
    assert.ok(
      mobileAfterCompact.headerHeight < mobileBefore.headerHeight * 0.5,
      `ヘッダーが半分以下に圧縮されること（縮小前:${mobileBefore.headerHeight}px → 縮小後:${mobileAfterCompact.headerHeight}px）`
    );
    assert.ok(mobileAfterCompact.scrollWidth <= mobileAfterCompact.innerWidth, '縮小後も横スクロールゼロであること');

    // もう一度「▼ 展開」ボタンをタップ → 元の高さへ復帰
    const mobileAfterExpand = await cdp.evalJs(`(() => {
      const header = document.getElementById('appHeader');
      const btn = document.getElementById('headerToggleBtn');
      btn.click();
      return {
        isCompact: header.classList.contains('is-compact'),
        btnText: btn.textContent.trim(),
        headerHeight: Math.round(header.getBoundingClientRect().height)
      };
    })()`);

    assert.equal(mobileAfterExpand.isCompact, false);
    assert.equal(mobileAfterExpand.btnText, '▲ 縮小');
    assert.equal(mobileAfterExpand.headerHeight, mobileBefore.headerHeight, '展開後に元のヘッダー高さに戻ること');

    // ランタイムJSエラーが1件も出ていないこと
    assert.deepEqual(cdp.exceptions, [], `ブラウザ内でJSエラーが発生しました: ${cdp.exceptions.join(', ')}`);
  } finally {
    if (cdp) cdp.close();
    chrome.kill();
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }
});
