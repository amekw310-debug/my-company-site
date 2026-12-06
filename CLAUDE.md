# CLAUDE.md — 田村の部屋 プロジェクト運用ルール

このファイルは Claude Code が作業するときの指針です。既存の内容は維持し、変更は最小限・安全第一で行ってください。

## プロジェクト概要
- 「田村の部屋」(https://a-webworks.jp) …… パソコンショップエムズのスタッフ・田村の、便利ツール＆ホームページ制作サイト。
- 構成：**ビルドなしの静的HTML + `room.css`**。コラムのみ **依存ライブラリ0のNode製ジェネレータ**でHTMLを生成。
- 公開：GitHub Pages（`.github/workflows/deploy.yml` がリポジトリ全体を配信）。独自ドメイン `a-webworks.jp`（`CNAME`）。
- アクセス解析：Google Analytics（G-PWDC3SLBV3）設置済み。

## 絶対に壊さないもの
- `CNAME` / `.github/` / `robots.txt`
- 既存の問い合わせ機能（`contact.html` の Googleフォーム埋め込み）
- 料金ページの数字・内容（`pricing.html`）
- 旧A@Web資産（`index-aweb-works.html`・`main.css`・`news*`・`values.html`・`reasons.html`・`freelance-portfolio/`・`website-practice/`）は**原則さわらない**。
- 既存キャラクター画像（`images/room/*.webp`）とロゴ（`images/room/logo.webp`）。顔・デザインを変更しない。

## コラム（ブログ）の仕組み
- 記事ソース：`content/columns/<slug>.md`（Markdown + フロントマター）
- ビルド：`node scripts/build-columns.js`
  - 生成：`column/`（一覧・カテゴリー・記事詳細・ページネーション）、`rss.xml`、`sitemap.xml`、`index.html` の新着コラム（`<!-- COLUMN_LATEST:START/END -->` マーカー間）
  - `status: draft` は公開物・sitemap・RSSから除外
  - slug重複・必須項目・カテゴリー不正を検出してエラー停止
- **記事を追加・修正したら必ず `node scripts/build-columns.js` を実行**してから commit すること（生成HTMLもコミットする運用）。
- カテゴリー（固定5つ）とslug：
  - パソコンのお役立ち情報 → `pc`
  - 主婦・ママの副業と働き方 → `sidework`
  - ホームページ制作・SNS活用 → `web-sns`
  - AI・便利ツール活用 → `ai-tools`
  - 田村の奮闘日記 → `diary`

### フロントマター項目
```
title / slug / description / category / tags / publishedAt / updatedAt /
thumbnail / thumbnailAlt / author / relatedArticles / status / （本文は --- の下に記述）
```

## 記事制作の基本ルール（SEO）
- 1記事につき**主要な検索意図は1つ**に絞る。
- 想定読者とその悩みを明確にする。
- タイトルは読者の疑問・メリットを重視。キーワードは**自然な文章**に含める（詰め込み禁止）。
- 初心者にも分かる表現。専門用語は必要に応じて補足する。
- **公式情報・信頼できる資料で裏取り**し、確認できない情報は断定しない。
- **運営者（田村）の経験談・資格・実績を創作しない。** 架空のレビューや評価も書かない。
- PC関連では「実際の業務で分かること」と「公式資料に基づく一般論」を区別し、勤務先（エムズ）の公式見解と個人の発信を混同させない。
- 過去記事との**検索意図・内容の重複を確認**し、関連する既存記事へ**内部リンク**を貼る。
- 記事に合った問い合わせ導線を置く（過度な営業表現にしない）。
- 文字数は内容に応じて適切に。薄い記事の量産はしない。
- サムネイルは既存ブランド（生成り・セージ・ピンクベージュ）に合わせる。`images/room/*.webp` などを使用。
- 公開前に**事実関係・誤字脱字・リンク切れ**を確認。

## SEOで禁止
- キーワードの不自然な詰め込み／同一内容ページの量産／内容の薄い記事の量産
- 実在しない経験・実績の記載／検索順位を保証する表現／無意味なタグページの量産
- 既存note記事の無断取得・自動転載
- Google Search Central のガイドラインに準拠すること。

## デザイン方針
- 配色：セージグリーン／ピンクベージュ／アイボリー基調。親しみやすく・優しく・信頼感。
- 30代女性・ママ・PC初心者にも見やすく。**スマホ最優先のレスポンシブ**。
- 見出しは `Noto Sans JP`（太）。本文は読みやすい行間・余白。

## 公開フロー
- 開発ブランチ：`claude/a-web-works-pricing-notices-9zwsq3`。本番は `main`（push で自動デプロイ）。
- **本番公開（mainへのマージ）や大規模削除の前には、必ず運営者に確認を取る。**
- デプロイが一時失敗することがある。その場合は Actions の `deploy.yml` を `workflow_dispatch` で再実行する（`rerun` は成果物が重複し失敗するため避ける）。

詳しい運用手順は `COLUMN_GUIDE.md` を参照。
