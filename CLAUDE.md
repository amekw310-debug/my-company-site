# CLAUDE.md — A@Web Works / 田村の部屋 プロジェクト運用ルール

このファイルは Claude Code が作業するときの指針です。既存の内容は維持し、変更は最小限・安全第一で行ってください。

## プロジェクト概要（2つのサイトを明確に分離）
このリポジトリは **a-webworks.jp**（GitHub Pages・独自ドメイン `CNAME`）で、役割の違う **2つのサイト** を同居させています。

1. **A@Web Works 本体（事業サイト）＝ ルート `/`**
   - 役割：ホームページ制作・SNS運用・社外Web担当などを**相談・依頼するための事業サイト**。
   - 対象：`/`(index.html)・`about.html`・`values.html`・`services.html`・`pricing.html`・`works.html`・`contact.html`・`news*`・`privacy.html`。
   - デザイン：**`main.css`**（事業ブランド）。ビルドなしの静的HTML。

2. **スタッフ田村の部屋（個人ページ）＝ `/tamura/`**
   - 役割：パソコンショップエムズのスタッフ田村が、普段どんなことをしている人かを知ってもらう**個人の入口**。
   - 対象：`tamura/index.html`、`tamura/tools/`（体験ツール）、`tamura/column/`（コラム・生成物）。
   - デザイン：**`room.css` + `column.css`**（セージ／ピンクベージュ／アイボリーの親しみブランド）。

- アクセス解析：Google Analytics（G-PWDC3SLBV3）を全ページに設置。
- 公開：`.github/workflows/deploy.yml` がリポジトリ全体を配信。

### 最重要方針：本体と「田村の部屋」を混ぜない
- A@Web Works本体（ルート）に、**田村個人のコラム・自作ツール・日記・「AIを試してみた」等の個人コンテンツを混ぜない。**
- 田村の部屋（`/tamura/`）では、**エムズ公式サービス**と**田村個人／A@Web Worksの活動**が混同されないよう、個人運営である旨を明示する（`tamura/index.html` の注意書き・免責を維持）。

## 絶対に壊さないもの
- `CNAME` / `.github/`（`deploy.yml`・`instagram.yml`）/ `robots.txt`
- **Instagram「最新4投稿」自動取得の仕組み一式**：`js/ig-feed.js`・`data/`・`scripts/fetch_instagram.py`・`.github/workflows/instagram.yml`・各ページの `data-ig-gallery`・取得失敗時の**固定fallback4枚**（`images/ms-01〜04`）。※Meta認証前は fallback 表示のままで正常。
- **実績（K.seq・長縄工務店・エムズ）** の内容。架空の数字・成果・お客様の声を足さない。自主制作は「自主制作／想定課題のサンプル」表記を維持。
- **事業サイトの料金の数字・内容**（`pricing.html`・`index.html` 内の料金記載）。勝手に変更しない。
- 既存の問い合わせ機能（`contact.html` ほかのGoogleフォーム導線）。
- 復元原本 `index-aweb-works.html`（robotsで noindex・残置）、`main.css`、旧A@Web資産（`values.html`・`reasons.html`・`news*`・`freelance-portfolio/`・`website-practice/`）。
- 既存キャラクター画像（`images/room/*.webp`）とロゴ（`images/room/logo.webp`）。顔・デザインを変更しない。

## コラム（ブログ）の仕組み ＝ `/tamura/column/`
- 記事ソース：`content/columns/<slug>.md`（Markdown + フロントマター）
- ビルド：`node scripts/build-columns.js`
  - 生成：`tamura/column/`（一覧・カテゴリー・記事詳細・ページネーション）、`tamura/rss.xml`、`tamura/sitemap.xml`、`tamura/index.html` の新着コラム（`<!-- COLUMN_LATEST:START/END -->` マーカー間）
  - 記事URL：`https://a-webworks.jp/tamura/column/<slug>/`
  - `status: draft` は公開物・sitemap・RSSから除外
  - slug重複・必須項目・カテゴリー不正を検出してエラー停止
- **記事を追加・修正したら必ず `node scripts/build-columns.js` を実行**してから commit すること（生成HTMLもコミットする運用）。
- **ルートの `sitemap.xml` は事業サイト用（手動管理）**、`tamura/sitemap.xml` はコラム含む田村用（ジェネレータが生成）。`robots.txt` に両方を記載。
- 旧URL `/column/`・`/tools/` は `/tamura/` へのリダイレクトHTMLを設置済み（削除しない）。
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
- **A@Web Works本体の既存SEO（URL・title・description）を壊さない。**

## デザイン方針
- **本体（ルート）**：`main.css` の現行ブランドを維持。
- **田村の部屋（`/tamura/`）**：セージグリーン／ピンクベージュ／アイボリー基調。親しみやすく・優しく・信頼感。
- 30代女性・ママ・PC初心者にも見やすく。**スマホ最優先のレスポンシブ**。
- 見出しは `Noto Sans JP`（太）。本文は読みやすい行間・余白。
- レスポンシブは 320/375/390/430/1280/1440px で確認。`overflow-x:hidden` で見切れを隠す対処は禁止（根本修正する）。

## 公開フロー
- 開発ブランチ：`claude/a-web-works-pricing-notices-9zwsq3`。本番は `main`（push で自動デプロイ）。
- **本番公開（mainへのマージ）や大規模削除の前には、必ず運営者に確認を取る。**
- 大きな変更の前には**バックアップブランチ**を作成する（例：`backup/<topic>-<date>`）。Git履歴は破壊しない（単純な過去コミットへの reset 禁止）。
- デプロイが一時失敗することがある（特に最終 `deploy-pages` ステップのAPI一時エラー）。その場合は Actions の `deploy.yml` を `workflow_dispatch` で再実行する（`rerun` は成果物が重複し失敗するため避ける）。

詳しいコラム運用手順は `COLUMN_GUIDE.md` を参照。

## コンテンツ制作時のSEO・GEO・AEO・LLMO・E-E-A-T・CRO運用ルール（2026-12追加）
新しいコラム・サービスページ・お知らせを追加/更新する際は、従来のSEOに加えて以下を確認する。既存のヘッダー・フッター共通管理ルールや、上記の他のルールを削除・上書きしない。

- **検索意図を1つに絞る**：1記事・1ページで狙う主要な検索意図は1つにする。
- **結論ファースト**：読者・AIが答えを探している場合、結論を先に示してから条件・補足を書く。
- **独自情報・実体験を優先する**：一般論の繰り返しではなく、実際の経験・具体例・計算例を優先する。
- **事実と推測を区別する**：確認できない数値・効果・期間は「目安」「場合があります」等、断定しない表現にする。推測で断定しない。
- **公式情報の引用**：技術的な主張（仕様・効果）をする場合は、可能な範囲で一次情報（公式ドキュメント）を参照する。
- **架空の実績・成果を掲載しない**：存在しない制作実績、口コミ、評価、資格、顧客数、成果数値を追加しない。
- **事業情報と料金の整合性を維持する**：新規ページ公開前に、`pricing.html`・`services.html`の現行内容と必ず照合する。
- **構造化データは画面表示と一致させる**：JSON-LDに、画面に存在しない情報を書かない。共通の事業者識別子（`https://a-webworks.jp/#organization`・`https://a-webworks.jp/#person-tamura`）を可能な範囲で再利用する。
- **関連サービスへの内部リンクを設置する**：記事ごとに、関連するサービスページ・体験ツール・お問い合わせへ最低1つは内部リンクを設置する。
- **新規ページはSEO設定とサイトマップを確認する**：title・meta description・canonical・OGPを設定し、`sitemap.xml`（事業サイト・手動管理）または`tamura/sitemap.xml`（田村の部屋・自動生成）に反映されているか確認する。
- **既存記事との重複確認**：新規記事公開前に、既存コラム一覧・既存ページと検索意図が重複していないか確認する。
- **キーワードの不自然な詰め込み禁止**：メイン・関連キーワードは文章の自然な流れの中でのみ使用する。
- **サムネイルの統一テンプレートを維持する**：`COLUMN_GUIDE.md`のサムネイルルール（既存キャラクター画像のみ使用・文字を入れない）に従う。
- **公開日・更新日を捏造しない**：Gitの履歴等で確認できない場合は、実際の作業日を公開日とする。
- **提供していないサービスを掲載しない**：料金・サービス内容は必ず最新の`pricing.html`・`services.html`と照合する。
- **生成AIへの掲載・引用を保証する表現をしない**：GEO施策を実施しても、ChatGPT等への掲載・引用は保証できない旨を認識する。構造化データの追加が検索・AI引用を保証するという説明もしない。
- **AI学習クローラーと引用クローラーを区別する**：`robots.txt`を変更する際は、学習目的（GPTBot/ClaudeBot等）と引用・応答目的（OAI-SearchBot/Claude-SearchBot/PerplexityBot等）のクローラーを混同しない。Google-Extendedなど学習以外の用途（Geminiアプリでの参照等）にも関わる設定は、拒否する前に影響を運営者に確認する。
- **ヘッダー・フッターの共通管理を維持する**：既存の全ページ共通ヘッダー・フッター構造を変更しない。
