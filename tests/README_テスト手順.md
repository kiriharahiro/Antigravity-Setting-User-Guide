# 🧪 4層テストスイート 実行ガイド

『一日一歩Antigravity』記事インデックス検索ビューア（`index.html`）の品質を守るための **4層テストプログラム** です（Node.js 標準機能のみで動作し、追加インストールは不要です）。

---

## 4つのテスト層

| 層 | ファイル名 | 確認内容 |
| :---: | :--- | :--- |
| **第1層：Static（静的解析）** | [01_static.test.mjs](./01_static.test.mjs) | HTML構造、重複IDなし、JS構文チェック、外部リンク `rel="noopener noreferrer"`、機密情報混入なし、v02 CSSルール、検索欄 `maxlength` 制限 |
| **第2層：Unit（ユニット）** | [02_unit.test.mjs](./02_unit.test.mjs) | 全36記事データ欠損チェック、`escapeHtml`、`escapeRegex`、`formatEpisode`、`highlightText`、`getFilteredArticles`、**長大入力（10万文字）・過負荷（500語）・ReDoS/特殊文字耐性** |
| **第3層：Integration（統合）** | [03_integration.test.mjs](./03_integration.test.mjs) | 初期表示連動、検索入力→絞り込み→クリア復帰、カテゴリチップ切替、スマホヘッダー縮小／展開トグルの属性連動 |
| **第4層：E2E（エンドツーエンド）** | [04_e2e.test.mjs](./04_e2e.test.mjs) | 本物の Google Chrome で PC幅（1280×800）とスマホ幅（390×844）を実描画し、検索〜詳細表示・横スクロールゼロ・ヘッダー圧縮高さの実測値を検証 |

---

## 実行方法

`Try_AntigravityIde` フォルダで以下のコマンドを実行します。

```powershell
node --test tests\01_static.test.mjs tests\02_unit.test.mjs tests\03_integration.test.mjs tests\04_e2e.test.mjs
```
