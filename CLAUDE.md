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

- アクセス解析：Google Analytics（G-PWDC3SLBV3）を全ページに設置。GA4イベント：`tool_start`・`tool_complete`・`service_click`・`consultation_click`・`form_confirm`・`generate_lead`（2026-12のGA4計測環境整備PRで導入）。
  - **注意（GA4イベントの読み方）**：お問い合わせフォームは1つの`<form>`でSTEP1「確認する」とSTEP2「送信する」の両方がネイティブなsubmitイベントを発生させるため、GA4拡張計測の `form_submit` は1件の問い合わせにつき**2回**カウントされる。**実際に成立した問い合わせ件数は、Apps Scriptからの成功応答を確認した場合のみ発火する `generate_lead` を基準にすること。** `form_submit` を問い合わせ件数として読まない・報告しない。
  - 個人情報・入力内容（氏名・金額・ペット情報・工事情報など）はGA4へ送信しない。送信して良いのは固定のID・ページパス・リンク先URLなど非個人情報のみ。
- 公開：`.github/workflows/deploy.yml` がリポジトリ全体を配信。

### 最重要方針：本体と「田村の部屋」を混ぜない
- A@Web Works本体（ルート）に、**田村個人のコラム・自作ツール・日記・「AIを試してみた」等の個人コンテンツを混ぜない。**
- 田村の部屋（`/tamura/`）では、**エムズ公式サービス**と**田村個人／A@Web Worksの活動**が混同されないよう、個人運営である旨を明示する（`tamura/index.html` の注意書き・免責を維持）。

## 絶対に壊さないもの
- `CNAME` / `.github/`（`deploy.yml`・`instagram.yml`）/ `robots.txt`
- **Instagram「最新4投稿」自動取得の仕組み一式**：`js/ig-feed.js`・`data/`・`scripts/fetch_instagram.py`・`.github/workflows/instagram.yml`・各ページの `data-ig-gallery`・取得失敗時の**固定fallback4枚**（`images/ms-01〜04`）。※Meta認証前は `js/ig-feed.js` の `IG_ENABLED=false` により `data/instagram.json` への fetch 自体を実行せず fallback 表示のままで正常（2027-01のPageSpeed Insights改善で、未実装起因の404エラー解消のため追加。有効化手順は本ファイル内「Instagram連携の有効化手順」節を参照）。
- **実績（K.seq・長縄工務店・エムズ）** の内容。架空の数字・成果・お客様の声を足さない。自主制作は「自主制作／想定課題のサンプル」表記を維持。
- **事業サイトの料金の数字・内容**（`pricing.html`・`index.html` 内の料金記載）。勝手に変更しない。
- 既存の問い合わせ機能（`contact.html` ほかのGoogleフォーム導線）。
- 復元原本 `index-aweb-works.html`（robotsで noindex・残置）、`main.css`、旧A@Web資産（`values.html`・`reasons.html`・`news*`・`freelance-portfolio/`・`website-practice/`）。
- 既存キャラクター画像（`images/room/*.webp`）とロゴ（`images/room/logo.webp`）。顔・デザインを変更しない。

## 事業サイトの共通ヘッダー・フッター管理（2026-12追加）
A@Web Works事業サイト（ルート直下の全ページ）は、以前は各HTMLファイルがヘッダー・フッターを個別にコピーして持っており、単一の管理の仕組みが存在しなかった。これが原因で、TOPページ（`index.html`）のナビゲーションだけが新しいブランド構成に更新され、他の全ページ（`about.html`・`pricing.html`等）は旧ナビゲーションのまま取り残されるという表記の不一致が起きていた（2026-12のヘッダー・フッター統一対応で修正）。

- **唯一の正（single source of truth）は `scripts/build-shared-parts.js`。** ヘッダー・フッターの項目・順番・デザインを変更したいときは、このファイル内の `HEADER_NAV_ITEMS` / `FOOTER_NAV_ITEMS` / `renderHeader()` / `renderFooter()` を編集し、**`node scripts/build-shared-parts.js` を実行してから commit する**こと。各HTMLファイルの `<!-- SHARED_HEADER:START -->`〜`<!-- SHARED_HEADER:END -->` および `<!-- SHARED_FOOTER:START -->`〜`<!-- SHARED_FOOTER:END -->` の間を**直接手で編集しない**（次回のビルドで上書きされる）。
- **新しい事業サイトのページを追加するとき**は、`scripts/build-shared-parts.js` の `TARGET_FILES` にそのファイルパスを追加してから同スクリプトを実行する。追加を忘れると、`node scripts/build-shared-parts.js --check` およびCI（`.github/workflows/check-shared-parts.yml`）が「要確認」として検知し、通常のpush/PRで気づける。
- **対象範囲**：`index.html` と、ルート直下・`news/*.html`・`services/*/index.html` の事業サイトページ。
- **対象外**（このスクリプトで触らない。それぞれ独立したデザイン・役割を持つため）：`tamura/`（田村の部屋・コラム・無料体験ツール）、自主制作サンプルサイト、`website-practice/`、`index-aweb-works.html`（復元原本）、`reasons.html`（旧資産）、`404.html`。
- **検証**：`node scripts/build-shared-parts.js --check` は、(1) 各対象ページのヘッダー・フッターが正規版と一致しているか、(2) `TARGET_FILES`にも除外リストにも無い新しいHTMLページが無いか、の両方を確認し、問題があれば exit code 1 で失敗する。このチェックは `.github/workflows/check-shared-parts.yml` としてCIにも組み込まれている（既存の `deploy.yml`・`instagram.yml` は変更していない）。

## 事業サイトCSSの配信最適化（2027-01追加）
事業サイト（`main.css` を読み込む全22ページ）は、表示速度対策として **圧縮版 `main.min.css`** を配信用に読み込む。
- **編集用の正本は引き続き `main.css`。** 普段の編集はこれまで通り `main.css` を直接編集する。
- **`main.css` を編集したら必ず `node scripts/minify-css.js` を実行**して `main.min.css` を再生成してから commit すること（コメント・空白の除去のみを行う安全なミニファイで、外部npmパッケージは使用しない）。
- 各HTMLページの `<link rel="stylesheet" href="...main.min.css?v=NNN">` は `scripts/build-shared-parts.js` の管理対象外（ページ本体の `<head>` にあるため）。バージョン（`?v=`）を上げる際は対象22ページすべてで揃える。
- `main.min.css` を生成せずに `main.css` だけ更新すると、本番には古い `main.min.css` が配信され続けるため注意。

## Google Fonts自己ホスティングについて（2027-01追加）
事業サイト（`main.css` を読み込む全22ページ、`index-aweb-works.html`・`tamura/`配下は対象外）は、以前は `<link href="https://fonts.googleapis.com/css2?...">` で Google のCDNから直接フォント（Inter・Noto Sans JP・Playfair Display）を読み込んでいたが、これがレンダリングブロック要因の一つだったため、`/fonts.css` 経由の自己ホスティングに切り替えた（2027-01のPageSpeed Insights改善PRで対応。実施前にGoogle CDN版との実測比較を行い、改善を確認した上で採用）。

- **フォント本体**：`/fonts/*.woff2`（135ファイル、合計約5.9MB）。Google Fonts の css2 API がそのまま返す `unicode-range` 分割済みのサブセットを再ホストしたもので、独自の再サブセットは行っていない。ブラウザは実際に使う文字を含むチャンクだけを遅延取得するため、ページ単位の転送量はGoogle CDN利用時と同等。
- **CSS本体**：`/fonts.css`（各HTMLの`<head>`から絶対パスで読み込み）。`font-display: swap` を維持。ウェイトは既存どおり Inter(400/600)・Noto Sans JP(400/500)・Playfair Display(400/700) のみ。
- **ライセンス**：3書体とも SIL Open Font License 1.1（自己ホスティング・再配布可）。`fonts/LICENSE.txt` に詳細を記載。
- **今後フォントを追加・変更する場合**：`https://fonts.googleapis.com/css2?family=...&display=swap` にブラウザUAでアクセスして取得したCSSの `url(https://fonts.gstatic.com/...)` を `/fonts/` 配下にダウンロードし、CSS側のURLを `/fonts/<ファイル名>` に書き換えて `fonts.css` に反映する（Google側の`unicode-range`分割をそのまま使うことで、独自サブセットによる文字欠けを避ける）。
- **今後の新規コラム・ページで使う日本語文字**：Noto Sans JPは元のGoogle Fonts配信と同じ全`unicode-range`チャンクをそのまま自己ホストしているため、カバーされる文字範囲は変更していない。
- 注意：ローカルの簡易サーバー（`python -m http.server` 等、gzip/brotli圧縮なし）で検証すると `fonts.css`（非圧縮時約226KB）の転送が遅く見えるが、本番のGitHub Pages（Fastly CDN）はテキストアセットを自動でgzip/brotli圧縮するため、実際の本番環境はより高速になる。

## Instagram連携の有効化手順（2027-01追加）
Meta認証が完了していない間、`data/instagram.json` は存在しない。以前は `js/ig-feed.js` が無条件に `fetch('data/instagram.json')` を実行しており、毎回404エラーがコンソールに記録されていた（PageSpeed Insightsの「おすすめの方法」スコアに影響。2027-01のPageSpeed Insights改善PRで対応）。

- 現在 `js/ig-feed.js` 冒頭の **`IG_ENABLED = false`** により、fetch 自体を実行しない（404も発生しない）。固定4枚（`images/ms-01〜04`）がそのまま表示される。
- **Meta認証が完了し、GitHub Secretsに `IG_ACCESS_TOKEN` を登録して `.github/workflows/instagram.yml` による `data/instagram.json` の自動生成を開始する際は、`js/ig-feed.js` の `IG_ENABLED` を `true` に変更してから commit すること。** これ以外のファイル（`apply()`・`valid()`・workflow・`fetch_instagram.py`・`data/instagram.sample.json`）は変更不要で、既存の自動取得の仕組みがそのまま動く。
- `IG_ENABLED=true` にした後、TOP（`index.html`）・`works.html` の両方で実際に最新4投稿が反映されること、取得失敗時に固定4枚へ正しくフォールバックすることを確認する。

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

## Claudeアーティファクトを無料体験ツールへ移植する際のルール（2027-01追加）
`tamura/tools/` の無料体験ツールは、Claudeのアーティファクトとして作られたものを一般公開用に移植しているものがある。アーティファクト環境専用のAPI（`window.claude.use(...)` など）はClaude外の一般的なブラウザには存在しないため、これに依存した機能は一般公開後に静かに失敗し（エラーは出ず、catchでフォールバック処理に流れてしまうため気づきにくい）、利用者がファイル保存等の主要機能を使えない状態で放置される恐れがある（2027-01のシフト自動作成ツール実ファイル保存対応で発覚・修正）。

- 既存のアーティファクトを `tamura/tools/` 配下の一般公開ページへ移植・改修する際は、**`window.claude`（`window.claude.use('downloads')`・`('db')`・`('user')` など）に依存している機能が残っていないか必ずコードを確認する。** 依存が残っている場合は、`Blob`+`URL.createObjectURL`+`<a download>` など一般的なブラウザAPIへの置き換えを検討する。
- コードレビューだけで「動く」と判断せず、**本番相当の環境（Claudeのアーティファクトサンドボックス外）で実際に動作検証する。** `window.claude` が存在しない状態（`typeof window.claude==='undefined'`）で主要機能が意図通り動くかを確認すること。
- ファイル保存機能を移植する場合は、実際にファイルが生成されること（ZIP構造・XML構文・独立した読み込みツールでの妥当性確認など、内容に応じた検証）を確認し、**実機（iPhone Safari・Android Chromeなど）で確認できていない項目は「未検証」と明記**し、確認できていないことを「確認済み」「保存完了」などと断定的に報告・表示しない。

## 公開フロー
- 開発ブランチ：`claude/a-web-works-pricing-notices-9zwsq3`。本番は `main`（push で自動デプロイ）。
- **本番公開（mainへのマージ）や大規模削除の前には、必ず運営者に確認を取る。**
- 大きな変更の前には**バックアップブランチ**を作成する（例：`backup/<topic>-<date>`）。Git履歴は破壊しない（単純な過去コミットへの reset 禁止）。
- デプロイが一時失敗することがある（特に最終 `deploy-pages` ステップのAPI一時エラー）。その場合は Actions の `deploy.yml` を `workflow_dispatch` で再実行する（`rerun` は成果物が重複し失敗するため避ける）。
- **今後の改善方針（2026-12追加）**：SEO・GEO・AEO・LLMO・E-E-A-T・CROの基盤整備は2026-12時点でいったん完了とし、現状を維持する。今後の追加改善は、根拠のない推測や大幅なデザイン変更の繰り返しではなく、**GA4・Search Consoleの実データ（計測イベント・検索パフォーマンス等）に基づいて**必要な範囲で行う。新しいコラム・サービスページを追加する際は、上記で整備済みのSEO/GEO/AEO/LLMO/E-E-A-T/CRO運用ルール（本ファイル内の各節）を必ず適用する。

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
- **ヘッダー・フッターの共通管理を維持する**：事業サイトのヘッダー・フッターは `scripts/build-shared-parts.js` で一元管理する（詳細は上記「事業サイトの共通ヘッダー・フッター管理」節を参照）。既存の全ページ共通ヘッダー・フッター構造を変更しない。

## コラムの構成バリエーションに関するルール（2026-12追加）
既存コラム（特に「AI・便利ツール活用」カテゴリー）は構成が似通いがちなため、新規コラムでは検索意図に応じて以下のような構成パターンから適切なものを選び、**同じ見出し構成・確認の型を全記事で繰り返さない**こと。

- 悩み解決型（困りごと→原因→解決策）
- 具体的な操作手順型（手順を順番に解説）
- 比較型（複数の選択肢・方法を比較）
- 実際の制作事例型（実際に作ったもの・対応した内容を紹介）
- 無料ツールの使い方紹介型
- 計算例・シミュレーション型（具体的な数値例で解説）
- 質問回答型（Q&A形式）
- 失敗例と改善方法型
- チェックリスト型

あわせて、記事制作時は次の点を重視する：検索意図への回答を結論から先に書く／具体的で役立つ内容にする／実際の制作・実務経験に基づく内容を優先する／独自の無料ツールを適切に紹介する／具体的な計算例を示す／選択肢をわかりやすく比較する／該当する場合は公式情報を引用する／自然な内部リンクを設置する／お問い合わせへのCTAを置く。

この節は、既存の「コンテンツ制作時のSEO・GEO・AEO・LLMO・E-E-A-T・CRO運用ルール」「サムネイルの統一テンプレート」「ヘッダー・フッターの共通管理」ルールを削除・上書きするものではなく、追加のルールである。
