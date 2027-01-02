#!/usr/bin/env node
/*
 * 田村の部屋 コラム ビルドスクリプト（依存ライブラリなし / Node標準のみ）
 * ---------------------------------------------------------------
 * content/columns/*.md（Markdown＋フロントマター）を読み込み、
 *   - /tamura/column/index.html            コラム一覧（新着順・ページネーション）
 *   - /tamura/column/<category>/index.html カテゴリー別一覧（公開記事がある場合のみ）
 *   - /tamura/column/<slug>/index.html     記事詳細ページ
 *   - /rss.xml                      RSSフィード
 *   - /sitemap.xml                  サイトマップ（静的ページ＋公開コラム）
 *   - index.html の「新着コラム」セクション（マーカー間）を自動更新
 * を生成する。status: draft の記事は公開物・sitemap・RSSに含めない。
 *
 * 使い方:  node scripts/build-columns.js
 */
'use strict';
const fs = require('fs');
const path = require('path');

const { getImageSize } = require('./lib/image-size.js');

const ROOT = path.resolve(__dirname, '..');
const CONTENT_DIR = path.join(ROOT, 'content', 'columns');
const COLUMN_DIR = path.join(ROOT, 'tamura', 'column');
const SITE = 'https://a-webworks.jp';
const SITE_NAME = '田村の部屋';
const PER_PAGE = 9;
const OG_DEFAULT = '/images/room/logo.webp';

const AUTHOR = {
  name: '田村',
  url: '/tamura/',
  image: '/images/room/point.webp',
  jobTitle: 'パソコンショップエムズ スタッフ',
  description:
    'パソコンショップで働く30代ママ。日々の接客やパソコン業務で学んだことを、初心者にも分かりやすく発信しています。ホームページ制作やSNS活用、AIを活用した便利ツール制作にも取り組んでいます。',
};

const CATEGORIES = [
  { slug: 'pc', name: 'パソコンのお役立ち情報' },
  { slug: 'sidework', name: '主婦・ママの副業と働き方' },
  { slug: 'web-sns', name: 'ホームページ制作・SNS活用' },
  { slug: 'ai-tools', name: 'AI・便利ツール活用' },
  { slug: 'diary', name: '田村の奮闘日記' },
];
const catByName = (n) => CATEGORIES.find((c) => c.name === n);

// 田村の部屋（/tamura/）のサイトマップ定義。A@Web Works本体は root の sitemap.xml 側で管理
const STATIC_PAGES = [
  { loc: '/tamura/', changefreq: 'weekly', priority: '0.9' },
  { loc: '/tamura/column/', changefreq: 'weekly', priority: '0.8' },
  { loc: '/tamura/tools/kyuyo-fukuro.html', changefreq: 'monthly', priority: '0.7' },
  { loc: '/tamura/tools/shift-maker.html', changefreq: 'monthly', priority: '0.7' },
  { loc: '/tamura/tools/wanko-techo.html', changefreq: 'monthly', priority: '0.7' },
  { loc: '/tamura/tools/koji-kanri/', changefreq: 'monthly', priority: '0.7' },
];

/* ------------------------- ユーティリティ ------------------------- */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function attr(s) {
  return esc(s).replace(/'/g, '&#39;');
}
function fmtDate(iso) {
  // iso: YYYY-MM-DD
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return String(iso || '');
  return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`;
}
function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}
function writeFile(p, content) {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, content);
}
function rmDirExcept() {
  // column/ を一度まっさらにしてから再生成（手書きHTMLは置かない前提）
  if (fs.existsSync(COLUMN_DIR)) fs.rmSync(COLUMN_DIR, { recursive: true, force: true });
}

/* ------------------------- フロントマター解析 ------------------------- */
function parseFrontmatter(raw, file) {
  if (!raw.startsWith('---')) throw new Error(`${file}: 先頭に --- のフロントマターがありません`);
  const end = raw.indexOf('\n---', 3);
  if (end === -1) throw new Error(`${file}: フロントマターの閉じ --- がありません`);
  const fmText = raw.slice(3, end).replace(/^\n/, '');
  let body = raw.slice(end + 4).replace(/^\r?\n/, '');
  const data = {};
  const lines = fmText.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    let line = lines[i];
    if (!line.trim() || /^\s*#/.test(line)) { i++; continue; }
    const m = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (!m) { i++; continue; }
    const key = m[1];
    let val = m[2].trim();
    if (val === '' && i + 1 < lines.length && /^\s*-\s+/.test(lines[i + 1])) {
      // ブロック配列
      const arr = [];
      i++;
      while (i < lines.length && /^\s*-\s+/.test(lines[i])) {
        arr.push(stripQuotes(lines[i].replace(/^\s*-\s+/, '').trim()));
        i++;
      }
      data[key] = arr;
      continue;
    }
    if (/^\[.*\]$/.test(val)) {
      // インライン配列
      data[key] = val
        .slice(1, -1)
        .split(',')
        .map((s) => stripQuotes(s.trim()))
        .filter((s) => s !== '');
    } else {
      data[key] = stripQuotes(val);
    }
    i++;
  }
  return { data, body };
}
function stripQuotes(s) {
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

/* ------------------------- Markdown → HTML ------------------------- */
// サポート: 見出し(##〜####)/段落/箇条書き/番号リスト/引用/表/区切り線/
//           コードブロック/インライン(**強調** `コード` [link](url) ![alt](src))
function slugifyHeading(text, used) {
  let base = text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\w぀-ヿ一-龯-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  if (!base) base = 'section';
  let s = base, n = 2;
  while (used.has(s)) { s = `${base}-${n++}`; }
  used.add(s);
  return s;
}
function inline(text) {
  let t = esc(text);
  // 画像 ![alt](src)
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, src) =>
    `<img src="${attr(src)}" alt="${attr(alt)}" loading="lazy">`);
  // リンク [text](url)
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, url) => {
    const ext = /^https?:\/\//.test(url) && !url.includes('a-webworks.jp');
    const rel = ext ? ' target="_blank" rel="noopener noreferrer"' : '';
    const mark = ext ? ' <span class="ext-mark" aria-hidden="true">↗</span>' : '';
    return `<a href="${attr(url)}"${rel}>${txt}${mark}</a>`;
  });
  // 強調 **text**
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // インラインコード `code`
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  return t;
}
function mdToHtml(md, headings) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  const usedIds = new Set();
  let i = 0;
  while (i < lines.length) {
    let line = lines[i];
    // 空行
    if (!line.trim()) { i++; continue; }
    // コードブロック
    if (/^```/.test(line)) {
      const buf = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) { buf.push(esc(lines[i])); i++; }
      i++;
      out.push(`<pre><code>${buf.join('\n')}</code></pre>`);
      continue;
    }
    // 区切り線
    if (/^(\s*[-*_]){3,}\s*$/.test(line)) { out.push('<hr>'); i++; continue; }
    // 見出し
    const h = /^(#{2,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const txt = h[2].trim();
      const id = slugifyHeading(txt, usedIds);
      if (level === 2 || level === 3) headings.push({ level, text: txt, id });
      out.push(`<h${level} id="${attr(id)}">${inline(txt)}</h${level}>`);
      i++;
      continue;
    }
    // 引用
    if (/^>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { buf.push(lines[i].replace(/^>\s?/, '')); i++; }
      out.push(`<blockquote>${inline(buf.join(' '))}</blockquote>`);
      continue;
    }
    // 表
    if (/^\|(.+)\|\s*$/.test(line) && i + 1 < lines.length && /^\|?[\s:|-]+\|?\s*$/.test(lines[i + 1])) {
      const header = splitRow(line);
      i += 2; // ヘッダ行と区切り行
      const rows = [];
      while (i < lines.length && /^\|(.+)\|\s*$/.test(lines[i])) { rows.push(splitRow(lines[i])); i++; }
      let tb = '<div class="tbl-wrap"><table><thead><tr>' +
        header.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>';
      for (const r of rows) tb += '<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>';
      tb += '</tbody></table></div>';
      out.push(tb);
      continue;
    }
    // 番号リスト
    if (/^\d+\.\s+/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) { buf.push(lines[i].replace(/^\d+\.\s+/, '')); i++; }
      out.push('<ol>' + buf.map((b) => `<li>${inline(b)}</li>`).join('') + '</ol>');
      continue;
    }
    // 箇条書き
    if (/^[-*]\s+/.test(line)) {
      const buf = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) { buf.push(lines[i].replace(/^[-*]\s+/, '')); i++; }
      out.push('<ul>' + buf.map((b) => `<li>${inline(b)}</li>`).join('') + '</ul>');
      continue;
    }
    // 段落（連続する非空行をまとめる）
    const para = [];
    while (i < lines.length && lines[i].trim() &&
      !/^(#{2,4}\s|>\s?|[-*]\s+|\d+\.\s+|```|\|)/.test(lines[i]) &&
      !/^(\s*[-*_]){3,}\s*$/.test(lines[i])) {
      para.push(lines[i]); i++;
    }
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return out.join('\n');
}
function splitRow(line) {
  return line.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map((s) => s.trim());
}

/* ------------------------- 共通レイアウト ------------------------- */
function head({ title, description, canonical, ogImage, ogImageAlt, ogType, jsonld }) {
  const img = ogImage ? (ogImage.startsWith('http') ? ogImage : SITE + ogImage) : SITE + OG_DEFAULT;
  const imgLocalPath = ogImage
    ? path.join(ROOT, ogImage.startsWith('http') ? '' : ogImage.replace(/^\//, ''))
    : path.join(ROOT, OG_DEFAULT.replace(/^\//, ''));
  let imgMeta = { width: 420, height: 207, type: 'image/webp' };
  if (!ogImage || !ogImage.startsWith('http')) {
    try { imgMeta = getImageSize(imgLocalPath); } catch (e) { /* 画像が読めない場合は既定値のまま */ }
  }
  const imgAlt = ogImageAlt || title;
  const ld = (jsonld || []).map((o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n');
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${attr(description)}">
<link rel="canonical" href="${attr(canonical)}">
<meta property="og:title" content="${attr(title)}">
<meta property="og:description" content="${attr(description)}">
<meta property="og:type" content="${ogType || 'website'}">
<meta property="og:url" content="${attr(canonical)}">
<meta property="og:image" content="${attr(img)}">
<meta property="og:image:width" content="${imgMeta.width}">
<meta property="og:image:height" content="${imgMeta.height}">
<meta property="og:image:type" content="${imgMeta.type}">
<meta property="og:image:alt" content="${attr(imgAlt)}">
<meta property="og:site_name" content="${esc(SITE_NAME)}">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${attr(title)}">
<meta name="twitter:description" content="${attr(description)}">
<meta name="twitter:image" content="${attr(img)}">
<meta name="twitter:image:alt" content="${attr(imgAlt)}">
<link rel="stylesheet" href="/room.css">
<link rel="stylesheet" href="/column.css">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;900&display=swap">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-PWDC3SLBV3"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-PWDC3SLBV3');</script>
${ld}
</head><body class="col">
<a class="skip" href="#main">本文へ</a>
<header class="header"><div class="wrap nav">
  <a href="/tamura/" class="brand"><img src="/images/room/logo.webp" alt="スタッフ田村の部屋"></a>
  <button class="nav-toggle" type="button" aria-label="メニューを開く" aria-expanded="false" aria-controls="site-nav"><span></span><span></span><span></span></button>
  <nav id="site-nav" aria-label="メインメニュー">
    <a href="/tamura/#hello">はじめまして</a>
    <a href="/tamura/#doing">やっていること</a>
    <a href="/tamura/column/" aria-current="page">コラム</a>
    <a href="/tamura/#tools">ツール</a>
    <a href="/">A@Web Works</a>
  </nav>
</div></header>
<main id="main">`;
}
function foot() {
  return `</main>
<footer><div class="wrap footer">
  <img src="/images/room/logo.webp" alt="田村の部屋" loading="lazy">
  <div>
    <p>運営：A@Web Works（パソコンショップエムズ スタッフ 田村）</p>
    <div class="links">
      <a href="https://x.com/aweb0310" target="_blank" rel="noopener noreferrer">X ↗</a>
      <a href="https://www.instagram.com/a.at.webworks/" target="_blank" rel="noopener noreferrer">Instagram ↗</a>
      <a href="https://note.com/limber_pipit4642" target="_blank" rel="noopener noreferrer">note ↗</a>
      <a href="/privacy.html">プライバシーポリシー</a>
    </div>
    <small>© 2026 A@Web Works</small>
  </div>
</div></footer>
<script>
(function(){var t=document.querySelector('.nav-toggle');if(!t)return;var n=document.getElementById('site-nav');if(!n)return;
t.addEventListener('click',function(){var o=t.getAttribute('aria-expanded')==='true';t.setAttribute('aria-expanded',String(!o));t.setAttribute('aria-label',o?'メニューを開く':'メニューを閉じる');n.classList.toggle('open',!o);});
n.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){t.setAttribute('aria-expanded','false');t.setAttribute('aria-label','メニューを開く');n.classList.remove('open');});});
})();
(function(){
  if(typeof gtag!=='function')return;
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;
    var href=a.getAttribute('href')||'';
    if(/^(https:\\/\\/a-webworks\\.jp)?\\/services\\//.test(href)){gtag('event','service_click',{source_page:location.pathname,link_url:href});}
    else if(/^(https:\\/\\/a-webworks\\.jp)?\\/contact\\.html/.test(href)){gtag('event','consultation_click',{source_page:location.pathname,link_url:href});}
  });
})();
</script>
</body></html>`;
}
function breadcrumb(items) {
  // items: [{name, url?}]
  const li = items.map((it, idx) => {
    const last = idx === items.length - 1;
    return last
      ? `<li aria-current="page">${esc(it.name)}</li>`
      : `<li><a href="${attr(it.url)}">${esc(it.name)}</a></li>`;
  }).join('<span class="sep" aria-hidden="true">›</span>');
  return `<nav class="crumbs" aria-label="パンくずリスト"><ol>${li}</ol></nav>`;
}
function breadcrumbLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, idx) => ({
      '@type': 'ListItem', position: idx + 1, name: it.name,
      ...(it.url ? { item: SITE + it.url } : {}),
    })),
  };
}
const websiteLd = {
  '@context': 'https://schema.org', '@type': 'WebSite',
  name: SITE_NAME, url: SITE + '/tamura/',
};
const personLd = {
  '@context': 'https://schema.org', '@type': 'Person',
  name: AUTHOR.name, url: SITE + AUTHOR.url, image: SITE + AUTHOR.image,
  jobTitle: AUTHOR.jobTitle, description: AUTHOR.description,
  worksFor: { '@type': 'Organization', name: 'A@Web Works' },
};

/* ------------------------- 記事カード ------------------------- */
function card(a) {
  const cat = catByName(a.category);
  const updated = a.updatedAt && a.updatedAt !== a.publishedAt
    ? `<span class="c-upd">更新 ${esc(fmtDate(a.updatedAt))}</span>` : '';
  return `<article class="c-card">
  <a class="c-thumb" href="${attr(a.url)}"><img src="${attr(a.thumbnail)}" alt="${attr(a.thumbnailAlt || a.title)}" loading="lazy"></a>
  <div class="c-body">
    <a class="c-cat" href="/tamura/column/${cat ? cat.slug : ''}/">${esc(a.category)}</a>
    <h3 class="c-ttl"><a href="${attr(a.url)}">${esc(a.title)}</a></h3>
    <p class="c-desc">${esc(a.description)}</p>
    <div class="c-meta"><time datetime="${attr(a.publishedAt)}">${esc(fmtDate(a.publishedAt))}</time>${updated}</div>
  </div>
</article>`;
}

/* ------------------------- 記事詳細 ------------------------- */
function articlePage(a, all) {
  const cat = catByName(a.category);
  const headings = [];
  const bodyHtml = mdToHtml(a.body, headings);
  const toc = headings.length
    ? `<nav class="toc" aria-label="目次"><p class="toc-ttl">目次</p><ol>${headings
        .map((h) => `<li class="lv${h.level}"><a href="#${attr(h.id)}">${esc(h.text)}</a></li>`)
        .join('')}</ol></nav>`
    : '';
  const crumbs = [
    { name: 'ホーム', url: '/tamura/' },
    { name: 'コラム', url: '/tamura/column/' },
    { name: a.category, url: `/tamura/column/${cat ? cat.slug : ''}/` },
    { name: a.title },
  ];
  const updated = a.updatedAt && a.updatedAt !== a.publishedAt
    ? `<span class="a-upd">更新：<time datetime="${attr(a.updatedAt)}">${esc(fmtDate(a.updatedAt))}</time></span>` : '';
  // 関連記事（指定slug → なければ同カテゴリの新着）
  let related = (a.relatedArticles || [])
    .map((s) => all.find((x) => x.slug === s)).filter(Boolean);
  if (related.length < 2) {
    for (const x of all) {
      if (related.length >= 3) break;
      if (x.slug !== a.slug && x.category === a.category && !related.includes(x)) related.push(x);
    }
  }
  related = related.slice(0, 3);
  const relHtml = related.length
    ? `<section class="a-related"><h2>関連記事</h2><div class="c-cards">${related.map(card).join('')}</div></section>`
    : '';

  const ld = [
    websiteLd,
    breadcrumbLd(crumbs),
    {
      '@context': 'https://schema.org', '@type': 'BlogPosting',
      headline: a.title, description: a.description,
      image: SITE + (a.thumbnail || OG_DEFAULT),
      datePublished: a.publishedAt, dateModified: a.updatedAt || a.publishedAt,
      author: { '@type': 'Person', name: AUTHOR.name, url: SITE + AUTHOR.url },
      publisher: { '@type': 'Organization', name: 'A@Web Works', logo: { '@type': 'ImageObject', url: SITE + OG_DEFAULT } },
      mainEntityOfPage: { '@type': 'WebPage', '@id': a.canonical },
      inLanguage: 'ja',
    },
  ];

  return head({
    title: `${a.seoTitle || a.title}｜${SITE_NAME} コラム`,
    description: a.description,
    canonical: a.canonical,
    ogImage: a.thumbnail,
    ogImageAlt: a.thumbnailAlt || a.title,
    ogType: 'article',
    jsonld: ld,
  }) + `
<article class="a-wrap"><div class="wrap a-col">
  ${breadcrumb(crumbs)}
  <a class="a-cat" href="/tamura/column/${cat ? cat.slug : ''}/">${esc(a.category)}</a>
  <h1 class="a-ttl">${esc(a.title)}</h1>
  <div class="a-meta">
    <span class="a-pub">公開：<time datetime="${attr(a.publishedAt)}">${esc(fmtDate(a.publishedAt))}</time></span>
    ${updated}
    <span class="a-author">著者：${esc(a.author || AUTHOR.name)}</span>
  </div>
  <figure class="a-hero"><img src="${attr(a.thumbnail)}" alt="${attr(a.thumbnailAlt || a.title)}"></figure>
  ${a.description ? `<p class="a-lead">${esc(a.description)}</p>` : ''}
  ${toc}
  <div class="a-body">
${bodyHtml}
  </div>

  <aside class="a-cta">
    <p class="a-cta-lead">「こんなのあったら便利」を、カタチにします。</p>
    <p>暮らしや仕事の小さな困りごと、ホームページや便利ツールのご相談は、お気軽にどうぞ。初回相談・お見積りは無料です。</p>
    <a class="hp-btn" href="/contact.html">相談してみる <span>→</span></a>
  </aside>

  <section class="a-profile">
    <img src="${attr(AUTHOR.image)}" alt="田村のプロフィール画像" loading="lazy">
    <div>
      <p class="a-profile-name">著者：${esc(AUTHOR.name)}</p>
      <p class="a-profile-desc">${esc(AUTHOR.description)}</p>
      <a class="more" href="/tamura/">プロフィールを見る →</a>
    </div>
  </section>

  ${relHtml}

  <p class="a-back"><a href="/tamura/column/">← コラム一覧に戻る</a></p>
</div></article>
` + foot();
}

/* ------------------------- 一覧・カテゴリー ------------------------- */
function listPage({ articles, pageNo, totalPages, basePath, title, description, canonical, heading, intro, catChips }) {
  const cards = articles.length
    ? `<div class="c-cards">${articles.map(card).join('')}</div>`
    : `<p class="c-empty">記事は準備中です。もうしばらくお待ちください。</p>`;
  let pager = '';
  if (totalPages > 1) {
    const links = [];
    for (let p = 1; p <= totalPages; p++) {
      const url = p === 1 ? basePath : `${basePath}page/${p}/`;
      links.push(p === pageNo
        ? `<span class="pg cur" aria-current="page">${p}</span>`
        : `<a class="pg" href="${attr(url)}">${p}</a>`);
    }
    pager = `<nav class="pager" aria-label="ページ送り">${links.join('')}</nav>`;
  }
  const crumbs = basePath === '/tamura/column/'
    ? [{ name: 'ホーム', url: '/tamura/' }, { name: 'コラム' }]
    : [{ name: 'ホーム', url: '/tamura/' }, { name: 'コラム', url: '/tamura/column/' }, { name: heading }];
  const ld = [websiteLd, breadcrumbLd(crumbs)];
  return head({ title, description, canonical, jsonld: ld }) + `
<section class="c-hero"><div class="wrap">
  ${breadcrumb(crumbs)}
  <p class="eyebrow">COLUMN</p>
  <h1 class="c-h1">${esc(heading)}</h1>
  ${intro ? `<p class="c-intro">${esc(intro)}</p>` : ''}
  ${catChips || ''}
</div></section>
<section class="section"><div class="wrap">
  ${cards}
  ${pager}
</div></section>
` + foot();
}

function categoryChips(activeSlug, counts) {
  const items = [`<a class="chip ${!activeSlug ? 'on' : ''}" href="/tamura/column/">すべて</a>`];
  for (const c of CATEGORIES) {
    if (!counts[c.slug]) continue; // 公開記事が無いカテゴリーは出さない
    items.push(`<a class="chip ${activeSlug === c.slug ? 'on' : ''}" href="/tamura/column/${c.slug}/">${esc(c.name)}</a>`);
  }
  return `<div class="chips">${items.join('')}</div>`;
}

/* ------------------------- RSS / sitemap ------------------------- */
function buildRss(published) {
  const items = published.slice(0, 20).map((a) => `  <item>
    <title>${esc(a.title)}</title>
    <link>${esc(a.canonical)}</link>
    <guid isPermaLink="true">${esc(a.canonical)}</guid>
    <description>${esc(a.description)}</description>
    <category>${esc(a.category)}</category>
    <pubDate>${new Date((a.publishedAt || '') + 'T00:00:00+09:00').toUTCString()}</pubDate>
  </item>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>${esc(SITE_NAME)} コラム</title>
  <link>${SITE}/tamura/column/</link>
  <description>パソコン・副業・ホームページ制作・AI活用など、暮らしと仕事に役立つ情報をお届けします。</description>
  <language>ja</language>
  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
</channel></rss>`;
}
function buildSitemap(published) {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [];
  for (const p of STATIC_PAGES) {
    urls.push(`  <url><loc>${SITE}${p.loc}</loc><lastmod>${today}</lastmod><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`);
  }
  // カテゴリー（公開記事があるもののみ）
  const counts = countByCat(published);
  for (const c of CATEGORIES) {
    if (!counts[c.slug]) continue;
    urls.push(`  <url><loc>${SITE}/tamura/column/${c.slug}/</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>`);
  }
  // 記事
  for (const a of published) {
    urls.push(`  <url><loc>${a.canonical}</loc><lastmod>${a.updatedAt || a.publishedAt}</lastmod><changefreq>monthly</changefreq><priority>0.8</priority></url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;
}
function countByCat(published) {
  const counts = {};
  for (const a of published) {
    const c = catByName(a.category);
    if (c) counts[c.slug] = (counts[c.slug] || 0) + 1;
  }
  return counts;
}

/* ------------------------- トップの新着コラム差し込み ------------------------- */
function injectHome(published) {
  const idx = path.join(ROOT, 'tamura', 'index.html');
  if (!fs.existsSync(idx)) return;
  let html = fs.readFileSync(idx, 'utf8');
  const START = '<!-- COLUMN_LATEST:START -->';
  const END = '<!-- COLUMN_LATEST:END -->';
  if (!html.includes(START) || !html.includes(END)) {
    console.warn('  （index.html に新着コラムのマーカーが無いためスキップ）');
    return;
  }
  const latest = published.slice(0, 3);
  const inner = latest.length
    ? `<div class="c-cards">${latest.map(card).join('')}</div>`
    : `<p class="c-empty">コラムは準備中です。もうしばらくお待ちください。</p>`;
  html = html.replace(
    new RegExp(START + '[\\s\\S]*?' + END),
    `${START}\n      ${inner}\n      ${END}`
  );
  fs.writeFileSync(idx, html);
}

/* ------------------------- メイン ------------------------- */
function main() {
  if (!fs.existsSync(CONTENT_DIR)) {
    console.error('content/columns がありません。');
    process.exit(1);
  }
  const files = fs.readdirSync(CONTENT_DIR).filter((f) => f.endsWith('.md'));
  const articles = [];
  const slugSeen = new Map();
  const errors = [];

  for (const f of files) {
    const raw = fs.readFileSync(path.join(CONTENT_DIR, f), 'utf8');
    let parsed;
    try { parsed = parseFrontmatter(raw, f); } catch (e) { errors.push(e.message); continue; }
    const d = parsed.data;
    const req = ['title', 'slug', 'description', 'category', 'publishedAt', 'thumbnail', 'status'];
    for (const k of req) if (!d[k]) errors.push(`${f}: 必須項目 "${k}" がありません`);
    if (d.slug && !/^[a-z0-9-]+$/.test(d.slug)) errors.push(`${f}: slug は英小文字・数字・ハイフンのみ（現在: ${d.slug}）`);
    if (d.category && !catByName(d.category)) errors.push(`${f}: カテゴリー "${d.category}" は定義外です`);
    if (d.slug) {
      if (slugSeen.has(d.slug)) errors.push(`slug の重複: "${d.slug}"（${slugSeen.get(d.slug)} と ${f}）`);
      else slugSeen.set(d.slug, f);
    }
    articles.push({
      ...d,
      tags: d.tags || [],
      relatedArticles: d.relatedArticles || [],
      author: d.author || AUTHOR.name,
      body: parsed.body,
      file: f,
      canonical: `${SITE}/tamura/column/${d.slug}/`,
      url: `/tamura/column/${d.slug}/`,
    });
  }

  if (errors.length) {
    console.error('ビルド中断。以下を修正してください:');
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }

  // 公開記事のみ・新着順
  const published = articles
    .filter((a) => a.status === 'published')
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));

  // 出力ディレクトリを再生成
  rmDirExcept();
  ensureDir(COLUMN_DIR);

  // 記事詳細
  for (const a of published) {
    writeFile(path.join(COLUMN_DIR, a.slug, 'index.html'), articlePage(a, published));
  }

  const counts = countByCat(published);
  const chips = categoryChips(null, counts);

  // コラム一覧（ページネーション）
  const totalPages = Math.max(1, Math.ceil(published.length / PER_PAGE));
  for (let p = 1; p <= totalPages; p++) {
    const slice = published.slice((p - 1) * PER_PAGE, p * PER_PAGE);
    const canonical = p === 1 ? `${SITE}/tamura/column/` : `${SITE}/tamura/column/page/${p}/`;
    const out = p === 1
      ? path.join(COLUMN_DIR, 'index.html')
      : path.join(COLUMN_DIR, 'page', String(p), 'index.html');
    writeFile(out, listPage({
      articles: slice, pageNo: p, totalPages, basePath: '/tamura/column/',
      title: p === 1 ? `${SITE_NAME} コラム` : `${SITE_NAME} コラム（${p}ページ目）`,
      description: 'パソコンショップで働く30代ママが、パソコンの知識や副業・働き方、ホームページ制作、AI活用について、初心者にも分かりやすく発信します。',
      canonical,
      heading: '田村の部屋 コラム',
      intro: 'パソコンショップで働く30代ママが、日々の仕事で学んだパソコンの知識や、副業・働き方、ホームページ制作、AI活用について発信します。難しいことも、初心者の方に分かりやすく。暮らしや仕事に役立つ情報をお届けします。',
      catChips: chips,
    }));
  }

  // カテゴリー別（公開記事があるもののみ）
  for (const c of CATEGORIES) {
    const arts = published.filter((a) => a.category === c.name);
    if (!arts.length) continue;
    const tp = Math.max(1, Math.ceil(arts.length / PER_PAGE));
    for (let p = 1; p <= tp; p++) {
      const slice = arts.slice((p - 1) * PER_PAGE, p * PER_PAGE);
      const base = `/tamura/column/${c.slug}/`;
      const canonical = p === 1 ? `${SITE}${base}` : `${SITE}${base}page/${p}/`;
      const out = p === 1
        ? path.join(COLUMN_DIR, c.slug, 'index.html')
        : path.join(COLUMN_DIR, c.slug, 'page', String(p), 'index.html');
      writeFile(out, listPage({
        articles: slice, pageNo: p, totalPages: tp, basePath: base,
        title: `${c.name}｜${SITE_NAME} コラム`,
        description: `「${c.name}」に関するコラム一覧です。${SITE_NAME}が初心者にも分かりやすくお届けします。`,
        canonical,
        heading: c.name,
        intro: '',
        catChips: categoryChips(c.slug, counts),
      }));
    }
  }

  // RSS・sitemap・トップ差し込み
  writeFile(path.join(ROOT, 'tamura', 'rss.xml'), buildRss(published));
  writeFile(path.join(ROOT, 'tamura', 'sitemap.xml'), buildSitemap(published));
  injectHome(published);

  console.log(`ビルド完了: 公開記事 ${published.length}件 / 下書き ${articles.length - published.length}件`);
  console.log(`  カテゴリー: ${Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' / ') || '（公開なし）'}`);
}

main();
