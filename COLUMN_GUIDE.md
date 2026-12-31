# コラム運用マニュアル（スタッフ田村の部屋 /tamura/）

このマニュアルは、**専門知識がなくても**コラムを追加・運用できるようにまとめたものです。
コラムは **「スタッフ田村の部屋」（`/tamura/`）** のコンテンツで、`https://a-webworks.jp/tamura/column/` に公開されます。
基本は「①Markdownで記事を書く → ②ビルドコマンドを実行 → ③GitHubに反映」の3ステップです。
（Claude Code にお願いする場合は、記事の内容を伝えれば①〜③まで代行できます。）

> ※ A@Web Works 本体（ルート `/` の事業サイト）とは分けて運用します。コラムは田村の部屋側のコンテンツです。

---

## 1. 新しいコラムを追加する

### ステップ1：記事ファイルを作る
`content/columns/` フォルダに、`わかりやすい英数字の名前.md` でファイルを作ります。
ファイル名がそのままURL（slug）になります。
例：`core-i5-generation.md` → `https://a-webworks.jp/tamura/column/core-i5-generation/`

### ステップ2：記事の中身を書く
ファイルの先頭に「設定（フロントマター）」、その下に「本文」を書きます。

```markdown
---
title: "記事のタイトル"
slug: core-i5-generation
description: "検索結果に出る説明文。100文字前後で記事の要点を。"
category: パソコンのお役立ち情報
tags:
  - CPU
  - パソコン選び
publishedAt: 2026-12-10
updatedAt: 2026-12-10
thumbnail: /images/room/study.webp
thumbnailAlt: サムネイルの画像説明
author: 田村
status: draft
relatedArticles:
  - memory-8gb-16gb
---

ここから本文です。

## 見出し（H2）

段落の文章。**強調**、`コード`、[リンク](https://example.com/) が使えます。

### 小見出し（H3）

- 箇条書き
- 箇条書き

| 項目 | 内容 |
| --- | --- |
| 表も | 使えます |

## まとめ

まとめの文章。
```

### 設定項目の意味
| 項目 | 内容 | 必須 |
| --- | --- | --- |
| title | 記事タイトル | ○ |
| slug | URL用の英数字（小文字・ハイフン） | ○ |
| description | 検索結果に出る説明文 | ○ |
| category | 下記5つから1つ | ○ |
| tags | 分類タグ（任意） | |
| publishedAt | 公開日（YYYY-MM-DD） | ○ |
| updatedAt | 更新日（更新したとき） | |
| thumbnail | サムネイル画像のパス | ○ |
| thumbnailAlt | 画像の説明文 | |
| author | 著者（通常「田村」） | |
| relatedArticles | 関連記事のslug（任意） | |
| status | `draft`（下書き）or `published`（公開） | ○ |

### カテゴリーは次の5つから選ぶ（名前はそのまま書く）
1. `パソコンのお役立ち情報`
2. `主婦・ママの副業と働き方`
3. `ホームページ制作・SNS活用`
4. `AI・便利ツール活用`
5. `田村の奮闘日記`

### ステップ3：ビルドして反映
記事を書いたら、下記コマンドを実行します（これで一覧・カテゴリー・田村の部屋トップの新着・サイトマップ・RSSが**自動更新**されます）。
```
node scripts/build-columns.js
```
ビルドで生成・更新されるもの：
- `tamura/column/`（一覧・カテゴリー・記事詳細・ページネーション）
- `tamura/rss.xml`（RSS）
- `tamura/sitemap.xml`（田村の部屋のサイトマップ）
- `tamura/index.html` の「新着コラム」（`<!-- COLUMN_LATEST:START/END -->` の間）

> ルートの `sitemap.xml` は**事業サイト用（手動管理）**なので、コラムビルドでは変更されません。

その後、GitHubに反映（下記「5. GitHubへの反映」）すれば公開されます。

---

## 2. 既存コラムを修正する
- `content/columns/<slug>.md` を編集 → `node scripts/build-columns.js` → GitHubへ反映。
- 内容を更新したら `updatedAt` を更新日に変えると、一覧・記事に「更新」が表示されます。

## 3. サムネイル画像のルール（必ず守る）
コラムのサムネイルは、**全記事で同じデザインテンプレート**に統一します。記事ごとに文字入りカードや別デザインの画像を新しく作らないでください（過去に1記事だけ別デザインになり、見た目がバラついた反省を踏まえたルールです）。

### 統一ルール
- サムネイルは **`images/room/*.webp` の既存キャラクターイラスト（田村のキャラクター）をそのまま使う**。
- 画像の中に**タイトル・キャッチコピー・カテゴリー名などの文字を入れない**（タイトルやカテゴリーは一覧ページ側のHTMLで自動的に表示されるため、画像側には不要）。
- 背景は白・透過ベースの既存イラストと同じトーンを維持する。
- 1記事につき1枚、**他の記事とは違うポーズ・表情**の画像を選ぶ（同じ画像の使い回しは避ける）。
- `thumbnail: /images/room/xxx.webp` のように**先頭に `/`** を付けて指定する。
- `thumbnailAlt` には、記事内容とキャラクターの様子が伝わる説明文を書く（例：「〜を考えるイメージ」「〜にやる気を出すイメージ」）。

### 画像の使用状況（新しい記事を書くときは「未使用」から選ぶ）
| ファイル | 使用記事 |
| --- | --- |
| study.webp | memory-8gb-16gb |
| works.webp | homepage-small-business |
| idea.webp | kakeibo-tsuzukanai |
| think.webp | business-efficiency-tool |
| point.webp | custom-tool-app（著者プロフィール画像としても使用） |
| hero.webp | inventory-management-tool |
| cheer.webp | handmade-sales-management |
| joy.webp | website-partial-update |
| hello.webp | 田村の部屋TOPの「はじめまして」で使用（コラムのサムネイルには未使用） |
| heart.webp | 未使用 |

未使用のキャラクター画像がなくなった場合は、新しいポーズ・表情のイラストを**同じキャラクターデザイン・同じ画風**で用意する必要があります。AI画像生成ツールを使える環境であれば生成を依頼し、できない場合は運営者（ユーザー）に画像の用意を依頼してください。文字入りの画像やイラスト以外のデザイン（グラフ・アイコンだけのカードなど）で代用しないでください。

## 4. 下書き ⇄ 公開の切り替え
- `status: draft` …… 下書き。サイト・サイトマップ・RSSのどこにも出ません。
- `status: published` …… 公開。
- 切り替えたら必ず `node scripts/build-columns.js` を実行。

## 5. カテゴリーを追加したいとき
- `scripts/build-columns.js` の `CATEGORIES` に `{ slug: '英字', name: '表示名' }` を追加します。
- 不安なときは Claude Code に依頼してください（1行追加で対応できます）。

---

## 6. ローカルでの確認方法
PCにNodeが入っていれば、次のコマンドで簡易サーバーを立てて確認できます。
```
node scripts/build-columns.js       # まず生成
python3 -m http.server 8000         # 簡易サーバー（別の方法でも可）
```
ブラウザで `http://localhost:8000/tamura/column/` を開くと一覧が見られます。
（Claude Code に「コラムの見た目を確認して」と頼めば、スクリーンショットで確認できます。）

## 7. ビルド方法（まとめ）
```
node scripts/build-columns.js
```
- エラーが出たら、**記事を追加・公開せずに**内容を直してから再実行してください。
- よくあるエラー：必須項目の記入漏れ／slugの重複／カテゴリー名のミス。メッセージに原因が出ます。

## 8. GitHubへの反映
変更したファイルをコミットして、開発ブランチ（`claude/a-web-works-pricing-notices-9zwsq3`）に push します。
```
git add -A
git commit -m "コラム追加: タイトル"
git push
```
（Claude Code に頼めば、この操作も代行します。）

## 9. 本番環境への公開
- 開発ブランチの内容を `main` にマージすると、GitHub Pages が自動でデプロイし、本番（a-webworks.jp）に反映されます（数分）。
- **本番公開の前には、必ず内容を確認してください。**
- デプロイが一時的に失敗することがあります（特に最終の「deploy-pages」ステップ）。その場合は GitHub の「Actions」→「Deploy to GitHub Pages」を **Run workflow（workflow_dispatch）** で再実行してください（`rerun` は避ける）。

---

## 10. Google Search Console での確認（※未設定のため、まず導入が必要）
Search Console は「Googleがサイトをどう見ているか」を確認する無料ツールです。導入手順は `SEARCH_CONSOLE_SETUP.md` を参照してください。設定後にできること：
- サイトマップの送信：事業サイトは `https://a-webworks.jp/sitemap.xml`、田村の部屋は `https://a-webworks.jp/tamura/sitemap.xml`（両方送信推奨。`robots.txt` にも両方記載済み）
- インデックス（Googleへの登録）状況の確認
- 検索での表示回数・クリック数・検索キーワード・平均掲載順位
- コラムごとのアクセス状況の把握

アクセス状況（どのページがよく見られているか等）は、設置済みの **Googleアナリティクス** でも確認できます。

## 11. 困ったときは（トラブル対処）
| 症状 | 対処 |
| --- | --- |
| ビルドでエラーが出る | メッセージの指示どおり、記事の必須項目・slug重複・カテゴリー名を直す |
| 記事が一覧に出ない | `status: published` になっているか、ビルドを実行したか確認 |
| 画像が表示されない | `thumbnail` のパス（先頭の `/`）とファイルの場所を確認 |
| 田村の部屋トップの新着が更新されない | `tamura/index.html` に `<!-- COLUMN_LATEST:START/END -->` があるか確認し、ビルド再実行 |
| 本番デプロイが失敗 | Actions の `deploy.yml` を workflow_dispatch で再実行 |
| 下書きが公開されてしまう | `status: draft` に戻してビルド→反映 |

迷ったら Claude Code に「コラムを追加して」「この記事を修正して」と内容を伝えれば、ビルド・確認・反映まで代行します。
