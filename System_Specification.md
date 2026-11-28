# 📘 『一日一歩Antigravity』記事インデックス検索ビューア システム仕様書（v02）

**アプリ名**：一日一歩Antigravity 記事インデックス検索ビューア  
**現行バージョン**：**`v02`**（凍結済み）  
**公開URL（GitHub Pages）**：https://kiriharahiro.github.io/Antigravity-Setting-User-Guide/  
**リポジトリ**：`https://github.com/kiriharahiro/Antigravity-Setting-User-Guide.git`  
**最終更新日**：2026年11月27日

---

## 1. 目的・概要

タカハシノリアキ氏の note 連載『一日一歩Antigravity』（全36回）および連動 Podcast『いつも隣におしごとラジオ』の内容を構造化データベース化し、**タイトルだけでは見つけられない設定値・実践Tips・落とし穴をキーワード一発で横断検索・高速ブラウジングできるシングルページWebアプリケーション（SPA）** です。

---

## 2. システム全体構成（［入力］［処理］［出力］）

| 区分 | 内容 |
| :--- | :--- |
| **［入力］** | ・内蔵データベース（`index.html` 内の `ARTICLES_DATA` 配列：全36記事）<br>・ユーザーの検索キーワード（スペース区切り AND 検索対応）<br>・カテゴリフィルター選択（全10カテゴリ）<br>・キーボード操作（`/`, `Esc`, `↑`, `↓`, `PageUp`, `PageDown`, `Home`, `End`）<br>・スマホ・タブレットのヘッダー縮小／展開ボタン（`#headerToggleBtn`） |
| **［処理］** | ・リアルタイムインクリメンタル検索（タイトル・要約・Tips・目次・キーワード・関連機能・対象読者を横断検索）<br>・該当キーワードの `<mark>` ハイライト描画<br>・キーボード長押し時のスロットル制御（`PageUp`/`PageDown`: 120ms、`↑`/`↓`: 40ms）および `smooth` / `auto` 自動切替<br>・レスポンシブ表示制御（PC 2ペイン固定 / スマホ・タブレット 1カラム＋ヘッダー圧縮トグル）<br>・クリップボードコピー処理（概要＋Tips 整形コピー） |
| **［出力］** | ・左ペイン：絞り込み件数・記事カード一覧<br>・右ペイン（スマホでは下部）：記事詳細（実践Tips・概要・目次・キーワードタグ・関連機能・対象読者・note／Spotify 外部リンク）<br>・CSV ダウンロード（`一日一歩Antigravity_記事インデックス.csv`）<br>・コピー完了トースト通知 |

---

## 3. 技術スタック・ファイル構成

- **構成**：HTML / CSS / JavaScript 完全1ファイル構成（外部ライブラリ・バックエンドサーバー不要）
- **使用フォント**：Google Fonts（`Noto Sans JP`, `Outfit`）
- **主要ファイル**：
  - `index.html`：検索ビューア本体（データ内蔵）
  - `一日一歩Antigravity_記事インデックス.csv`：全36記事の UTF-8 BOM 付き CSV
  - `一日一歩Antigravity_記事インデックス.md`：Markdown 版記事一覧
  - `README.md` / `System_Specification.md` / `操作手順書.md` / `SECURITY_AUDIT_LOG.md`

---

## 4. データ項目仕様（`ARTICLES_DATA` 1記事あたり）

| 項目キー | 内容 |
| :--- | :--- |
| `no` | 回数（`第1回` 〜 `第36回`） |
| `title` | 記事タイトル |
| `date` | 公開日（`YYYY-MM-DD`） |
| `category` | 学習カテゴリ（全10カテゴリ） |
| `url` | note 公式記事 URL |
| `summary` | 記事の概要・要約 |
| `tips` | タイトルではわからない実践Tips・重要ノウハウ |
| `headings` | 主な見出し構成（目次） |
| `keywords` | 検索用キーワード配列（クリックで即検索可能） |
| `related` | 関連機能・設定・用語 |
| `target` | 対象読者・おすすめ活用シーン |

---

## 5. UI・レスポンシブ仕様（v02 強化点）

### 5-1. PC ブラウザ（幅 1025px 以上）
- 画面高さ `100vh` 固定の **左右2ペイン構成**（左ペイン `440px`＋右ペイン可変）。
- ヘッダーは上部固定。縮小ボタンは非表示。
- キーボード長押し時は `performance.now()` による 120ms スロットル＋`e.repeat ? 'auto' : 'smooth'` 切替により、ブラウザのキーリピート衝突による画面の震えを解消。

### 5-2. スマホ・タブレット（幅 1024px 以下 / v02 改修）
- 1カラム構成（`grid-template-columns: minmax(0, 1fr)`）。
- `html, body`・`.list-pane`・`.detail-pane` に `overflow-x: clip; max-width: 100%;` を設定し、カテゴリチップ等による横スクロール発生を完全に防止。
- **ヘッダー縮小／展開機能**：
  - `header` は `position: sticky; top: 0;` で画面上部に常駐。
  - 右上の **`▲ 縮小` / `▼ 展開` ボタン（`#headerToggleBtn`）** で `header.is-compact` クラスをトグル。
  - 圧縮時はサブタイトル（`.header-sub`）と外部リンクボタン群（`.header-links`）を非表示にし、ロゴとタイトルを極薄1行バーへ縮小してデータ閲覧領域を最大化。
- 幅 640px 以下ではキーボード操作ガイド（`.scroll-guide-pill`）を非表示にして検索ステータス欄を簡潔化。

---

## 6. セキュリティ仕様
- 静的クライアントサイドアプリのため、APIキー・認証情報・データベース接続情報を一切保持しない。
- 外部リンクにはすべて `target="_blank" rel="noopener noreferrer"` を付与。
- 収録データはすべて公開済みの記事メタ情報・要約のみで構成し、個人情報は含まない。
