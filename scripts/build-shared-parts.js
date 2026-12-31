#!/usr/bin/env node
/*
 * A@Web Works 事業サイト（ルート直下）共通ヘッダー・フッター管理スクリプト
 *
 * 【これは何か】
 * 事業サイトは「ビルドなしの静的HTML」だが、各ページがヘッダー・フッターを個別に
 * コピーして持っているため、過去に手直しが一部ページにしか反映されず表記・項目が
 * 食い違う事態が起きた（TOPページのナビゲーションだけ更新され、他の全ページは
 * 旧ナビゲーションのまま残っていた）。
 *
 * これを防ぐため、このスクリプトを「唯一の正」とする。
 * ヘッダー・フッターを変更したいときは、このファイルの HEADER_NAV_ITEMS /
 * FOOTER_NAV_ITEMS / renderHeader() / renderFooter() を編集し、
 *   node scripts/build-shared-parts.js
 * を実行して全対象ページに反映してから commit すること。
 *
 * 【使い方】
 *   node scripts/build-shared-parts.js          … 全対象ページに反映して書き込む
 *   node scripts/build-shared-parts.js --check  … 反映せず、ズレがあれば一覧表示して
 *                                                  exit code 1（CIでの公開前チェック用）
 *
 * 【対象ページを追加するとき】
 *   TARGET_FILES に追加するだけでよい。マーカーコメントが無いページでも、
 *   既存の <header class="header" id="top">...</header> と
 *   <footer class="footer">...</footer> を自動検出してマーカーを挿入する
 *   （初回実行時に自動セットアップされる）。
 *
 * 【対象外】
 *   田村の部屋（/tamura/）、無料体験ツール、自主制作サンプル、website-practice配下は
 *   独立したデザイン・役割を持つため、このスクリプトの対象に含めないこと。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

const HEADER_START = '<!-- SHARED_HEADER:START（このブロックは scripts/build-shared-parts.js が生成します。手動編集しないでください） -->';
const HEADER_END = '<!-- SHARED_HEADER:END -->';
const FOOTER_START = '<!-- SHARED_FOOTER:START（このブロックは scripts/build-shared-parts.js が生成します。手動編集しないでください） -->';
const FOOTER_END = '<!-- SHARED_FOOTER:END -->';

// isTop:true の index.html だけ、ページ内アンカー（#services 等）を使う。
// それ以外の全ページは、対応する独立ページの絶対URLを使う。
// 「無料ツール」「特徴」は独立ページが無いため、全ページで "/#xxx" を使う
// （TOPページを読み込んでから該当セクションへスクロールする）。
const HEADER_NAV_ITEMS = [
  { en: 'SERVICE', ja: 'サービス', anchor: '#services', url: '/services.html' },
  { en: 'FREE', ja: '無料ツール', anchor: '#free-tools', url: '/#free-tools' },
  { en: 'PRICE', ja: '料金', anchor: '#pricing', url: '/pricing.html' },
  { en: 'WORKS', ja: '制作実績', anchor: '#works', url: '/works.html' },
  { en: 'ABOUT', ja: '私について', anchor: '#about', url: '/about.html' },
  { en: 'CONTACT', ja: '無料相談', anchor: '#contact', url: '/contact.html', cta: true },
];

const FOOTER_NAV_ITEMS = [
  { ja: '自己紹介', anchor: '#about', url: '/about.html' },
  { ja: 'こだわり', url: '/values.html' },
  { ja: '特徴', anchor: '#reasons', url: '/#reasons' },
  { ja: 'サービス', anchor: '#services', url: '/services.html' },
  { ja: '料金', anchor: '#pricing', url: '/pricing.html' },
  { ja: '制作実績', url: '/works.html' },
  { ja: 'お知らせ', url: '/news.html' },
  { ja: 'お問い合わせ', url: '/contact.html' },
  { ja: 'プライバシーポリシー', url: '/privacy.html' },
];

// 対象ページ一覧（事業サイトのみ。田村の部屋・体験ツール・サンプルサイトは対象外）
const TARGET_FILES = [
  { file: 'index.html', isTop: true },
  { file: 'about.html' },
  { file: 'values.html' },
  { file: 'services.html' },
  { file: 'services/tool-development/index.html' },
  { file: 'services/website-development/index.html' },
  { file: 'pricing.html' },
  { file: 'works.html' },
  { file: 'contact.html' },
  { file: 'news.html' },
  { file: 'privacy.html' },
  { file: 'news/concept-renewal.html' },
  { file: 'news/contact-form-renewal.html' },
  { file: 'news/crowdworks.html' },
  { file: 'news/free-tools.html' },
  { file: 'news/instagram.html' },
  { file: 'news/lancers.html' },
  { file: 'news/pricing-update-2026.html' },
  { file: 'news/renewal.html' },
  { file: 'news/renewal2.html' },
  { file: 'news/tool-development.html' },
  { file: 'news/x.html' },
];

// TARGET_FILES に含めないが、意図的に対象外としているページ（理由付き）。
// ここにも TARGET_FILES にも無い新規HTMLが見つかった場合は要確認として警告する。
const EXCLUDED_FILES = {
  'index-aweb-works.html': '復元原本（noindex・残置。変更禁止）',
  'reasons.html': '旧A@Web資産（CLAUDE.mdで保護対象）',
  '404.html': 'エラーページ（ヘッダー/フッター構造を持たない）',
};

function findCandidateFiles() {
  const candidates = [];
  for (const f of fs.readdirSync(ROOT)) {
    if (f.endsWith('.html')) candidates.push(f);
  }
  const newsDir = path.join(ROOT, 'news');
  if (fs.existsSync(newsDir)) {
    for (const f of fs.readdirSync(newsDir)) {
      if (f.endsWith('.html')) candidates.push(`news/${f}`);
    }
  }
  const servicesDir = path.join(ROOT, 'services');
  if (fs.existsSync(servicesDir)) {
    for (const d of fs.readdirSync(servicesDir)) {
      const p = path.join(servicesDir, d, 'index.html');
      if (fs.existsSync(p)) candidates.push(`services/${d}/index.html`);
    }
  }
  return candidates;
}

function findUnlistedPages() {
  const known = new Set(TARGET_FILES.map((e) => e.file));
  return findCandidateFiles().filter((f) => !known.has(f) && !EXCLUDED_FILES[f]);
}

function href(item, isTop) {
  return isTop && item.anchor ? item.anchor : item.url;
}

function renderHeader(isTop) {
  const desktop = HEADER_NAV_ITEMS.map((it) =>
    `      <a href="${href(it, isTop)}" class="nav__link${it.cta ? ' nav__link--cta' : ''}"><span class="nav__en">${it.en}</span><span class="nav__ja">${it.ja}</span></a>`
  ).join('\n');
  const mobile = HEADER_NAV_ITEMS.map((it) =>
    `    <a href="${href(it, isTop)}"><span class="nmenu__en">${it.en}</span><span class="nmenu__ja">${it.ja}</span></a>`
  ).join('\n');
  return `${HEADER_START}
<header class="header" id="top">
  <div class="container header__inner">
    <a href="/" class="logo">
      <svg class="logo__img" viewBox="0 0 90 100" aria-hidden="true"><use href="#logo-mark-shape"/></svg>
      <span class="logo__name">
        <span class="logo__text">A@Web Works</span>
        <span class="logo__sub">小さな「欲しい」を、気軽に形に。</span>
      </span>
    </a>
    <nav class="nav" id="nav" aria-label="メインナビゲーション">
${desktop}
    </nav>
    <button class="hamburger" id="hamburger" aria-label="メニューを開く" aria-expanded="false" aria-controls="nav-mobile">
      <span></span><span></span><span></span>
    </button>
  </div>
  <nav class="nav-mobile" id="nav-mobile" aria-label="モバイルナビゲーション">
    <a href="/"><span class="nmenu__en">TOP</span><span class="nmenu__ja">トップ</span></a>
${mobile}
  </nav>
</header>
${HEADER_END}`;
}

function renderFooter(isTop) {
  const nav = FOOTER_NAV_ITEMS.map((it) => `      <a href="${href(it, isTop)}">${it.ja}</a>`).join('\n');
  return `${FOOTER_START}
<footer class="footer">
  <div class="footer__grid" aria-hidden="true"></div>
  <div class="container footer__inner">
    <p class="footer__logo">
      <svg class="footer__logo-img" viewBox="0 0 90 100" width="22" height="24" aria-hidden="true"><use href="#logo-mark-shape"/></svg>
      A@Web Works
    </p>
    <nav class="footer__nav" aria-label="フッターナビゲーション">
${nav}
    </nav>
    <div class="footer__social">
      <a href="https://www.instagram.com/a.at.webworks/" target="_blank" rel="noopener noreferrer" class="footer__social-link" aria-label="Instagram">
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="4.2" stroke="currentColor" stroke-width="1.8"/><circle cx="17.4" cy="6.6" r="1.2" fill="currentColor"/></svg>
      </a>
      <a href="https://x.com/aweb0310" target="_blank" rel="noopener noreferrer" class="footer__social-link" aria-label="X (Twitter)">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.747l7.73-8.835L1.254 2.25H8.08l4.253 5.622 5.91-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
      </a>
    </div>
    <p class="footer__tamura"><a href="/tamura/">スタッフ田村の部屋｜制作者の普段の活動・PC/AIの勉強記録・コラム・体験ツールはこちら</a></p>
    <p class="footer__copy">© 2026 A@Web Works. All rights reserved.</p>
  </div>
</footer>
${FOOTER_END}`;
}

function replaceBetweenMarkers(html, startMarker, endMarker, rawTagRegex, newBlock) {
  const startIdx = html.indexOf(startMarker);
  const endIdx = html.indexOf(endMarker);
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = html.slice(0, startIdx);
    const after = html.slice(endIdx + endMarker.length);
    return { html: before + newBlock + after, installed: false };
  }
  // マーカー未設置：既存タグを検出して自動的にマーカー込みで置き換える（初回セットアップ）
  const m = html.match(rawTagRegex);
  if (!m) {
    throw new Error('header/footer のタグが見つかりませんでした（手動で確認してください）');
  }
  return { html: html.slice(0, m.index) + newBlock + html.slice(m.index + m[0].length), installed: true };
}

function processFile(entry, { check }) {
  const filePath = path.join(ROOT, entry.file);
  const original = fs.readFileSync(filePath, 'utf8');
  let html = original;
  let installedAny = false;

  const headerBlock = renderHeader(!!entry.isTop);
  const footerBlock = renderFooter(!!entry.isTop);

  let r = replaceBetweenMarkers(html, HEADER_START, HEADER_END, /<header class="header" id="top">[\s\S]*?<\/header>/, headerBlock);
  html = r.html;
  installedAny = installedAny || r.installed;

  r = replaceBetweenMarkers(html, FOOTER_START, FOOTER_END, /<footer class="footer">[\s\S]*?<\/footer>/, footerBlock);
  html = r.html;
  installedAny = installedAny || r.installed;

  const changed = html !== original;
  if (check) {
    return { file: entry.file, changed, installedAny };
  }
  if (changed) {
    fs.writeFileSync(filePath, html, 'utf8');
  }
  return { file: entry.file, changed, installedAny };
}

function main() {
  const check = process.argv.includes('--check');
  const unlisted = findUnlistedPages();
  if (unlisted.length) {
    console.error('【要確認】TARGET_FILES にも EXCLUDED_FILES にも無い新しいHTMLページが見つかりました：');
    unlisted.forEach((f) => console.error(`  - ${f}`));
    console.error('事業サイトの新規ページであれば scripts/build-shared-parts.js の TARGET_FILES に追加し、');
    console.error('対象外（田村の部屋・サンプル等）であれば EXCLUDED_FILES に理由を添えて追加してください。\n');
  }
  const results = TARGET_FILES.map((entry) => {
    try {
      return processFile(entry, { check });
    } catch (e) {
      return { file: entry.file, error: e.message };
    }
  });

  const errors = results.filter((r) => r.error);
  const drifted = results.filter((r) => !r.error && r.changed);

  if (errors.length) {
    console.error('【エラー】以下のページでヘッダー/フッターを特定できませんでした：');
    errors.forEach((r) => console.error(`  - ${r.file}: ${r.error}`));
  }

  if (check) {
    if (drifted.length) {
      console.error('【共通パーツチェック：不一致あり】以下のページのヘッダー/フッターが正規版と一致しません：');
      drifted.forEach((r) => console.error(`  - ${r.file}`));
      console.error('\n修正するには: node scripts/build-shared-parts.js を実行してから commit してください。');
    } else if (!errors.length && !unlisted.length) {
      console.log(`共通パーツチェック：OK（${results.length}件すべて正規版と一致）`);
    }
    process.exitCode = errors.length || drifted.length || unlisted.length ? 1 : 0;
    return;
  }

  results.forEach((r) => {
    if (r.error) return;
    const note = r.installedAny ? '（マーカーを新規設置）' : '';
    console.log(`${r.changed ? '更新' : '変更なし'}: ${r.file}${note}`);
  });
  process.exitCode = errors.length || unlisted.length ? 1 : 0;
}

main();
