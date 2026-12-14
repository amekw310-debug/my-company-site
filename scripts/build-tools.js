#!/usr/bin/env node
/*
 * build-tools.js
 * data/tools.json を正本として、以下の2箇所のツールカードを生成・差し込みする。
 *   1) index.html（A@Web Works本体のFREE TOOLS）  … マーカー <!-- TOOLS:FREE:START/END -->
 *   2) tamura/index.html（田村の部屋の体験ツール） … マーカー <!-- TOOLS:ROOM:START/END -->
 * これにより、片方だけ更新されてツールが抜ける事故を防ぐ。
 *
 * 使い方: ツールを追加・修正したら data/tools.json を編集し、
 *   node scripts/build-tools.js
 * を実行して commit すること（生成後HTMLもコミットする運用）。
 *
 * 依存なし（Node標準のみ）。
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DATA = path.join(ROOT, 'data', 'tools.json');

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
// ルート絶対パス("/x")を、相対パス("x")へ（index.html が相対参照のため）
function rel(p) { return String(p).replace(/^\//, ''); }

function load() {
  const json = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  const tools = (json.tools || []).filter(t => t.status === 'published');
  if (!tools.length) throw new Error('公開ツールが0件です（tools.json を確認してください）');
  return tools;
}

// A@Web Works本体 FREE TOOLS 用カード（相対パス）
function cardFree(t) {
  return [
    '        <article class="ftool">',
    `          <div class="ftool__ph"><img src="${esc(rel(t.thumbnail))}" alt="${esc(t.thumbAlt)}" loading="lazy"></div>`,
    '          <div class="ftool__b">',
    '            <span class="ftool__badge">自主制作ツール</span>',
    `            <h3>${esc(t.name)}</h3>`,
    `            <p class="ftool__solve">${esc(t.solve)}</p>`,
    `            <p>${esc(t.desc)}</p>`,
    `            <div class="ftool__acts"><a class="p" href="${esc(rel(t.url))}">無料で使ってみる</a><a class="g" href="#contact">自分用に相談</a></div>`,
    '          </div>',
    '        </article>'
  ].join('\n');
}

// 田村の部屋 体験ツール 用カード（ルート絶対パス）
function cardRoom(t) {
  return [
    '      <article class="work">',
    `        <div class="work-art"><img src="${esc(t.thumbnail)}" alt="${esc(t.thumbAlt)}" loading="lazy"></div>`,
    '        <div class="work-body">',
    `          <small>自主制作 / ${esc(t.badgeRoom)}</small>`,
    `          <h3>${esc(t.name)}</h3>`,
    `          <p>${esc(t.desc)}</p>`,
    `          <a class="more" href="${esc(t.url)}">さわってみる →</a>`,
    '        </div>',
    '      </article>'
  ].join('\n');
}

// ツール制作サービスページ 用カード（無料で試す導線・ルート絶対パス）
function cardService(t) {
  return [
    '        <a class="td-card td-card--try" href="' + esc(t.url) + '">',
    `          <h3>${esc(t.name)}</h3>`,
    `          <p>${esc(t.desc)}</p>`,
    '          <span class="td-try">無料で試す →</span>',
    '        </a>'
  ].join('\n');
}

function inject(file, startMark, endMark, inner) {
  const abs = path.join(ROOT, file);
  let html = fs.readFileSync(abs, 'utf8');
  const s = html.indexOf(startMark);
  const e = html.indexOf(endMark);
  if (s < 0 || e < 0 || e < s) {
    throw new Error(`マーカーが見つかりません: ${file} (${startMark} … ${endMark})`);
  }
  const before = html.slice(0, s + startMark.length);
  const after = html.slice(e);
  const next = before + '\n' + inner + '\n' + after;
  if (next !== html) {
    fs.writeFileSync(abs, next);
    return true;
  }
  return false;
}

function main() {
  const tools = load();
  const freeInner = tools.map(cardFree).join('\n');
  const roomInner = tools.map(cardRoom).join('\n');

  const svcInner = tools.map(cardService).join('\n');

  const c1 = inject('index.html', '<!-- TOOLS:FREE:START -->', '<!-- TOOLS:FREE:END -->', freeInner);
  const c2 = inject('tamura/index.html', '<!-- TOOLS:ROOM:START -->', '<!-- TOOLS:ROOM:END -->', roomInner);
  const c3 = inject('services/tool-development/index.html', '<!-- TOOLS:SERVICE:START -->', '<!-- TOOLS:SERVICE:END -->', svcInner);

  console.log(`ツール生成完了: 公開 ${tools.length}件`);
  console.log(`  index.html（FREE TOOLS）: ${c1 ? '更新' : '変更なし'}`);
  console.log(`  tamura/index.html（体験ツール）: ${c2 ? '更新' : '変更なし'}`);
  console.log(`  services/tool-development/（制作例）: ${c3 ? '更新' : '変更なし'}`);
}

main();
