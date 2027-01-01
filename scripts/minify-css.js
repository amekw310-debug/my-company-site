#!/usr/bin/env node
// main.css（編集用の正本）から main.min.css（配信用の圧縮版）を生成する。
// 外部npmパッケージは使わない（このリポジトリは package.json を持たない運用のため）。
// main.css を直接編集 → 本スクリプトを実行 → main.min.css をコミット、という運用。
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'main.css');
const OUT = path.join(ROOT, 'main.min.css');

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '') // コメント除去
    .replace(/\s+/g, ' ') // 連続する空白・改行をひとつに
    .replace(/\s*([{}:;,>])\s*/g, '$1') // 記号の前後の余分な空白を除去
    .replace(/;}/g, '}') // 閉じ括弧直前の不要なセミコロン
    .trim();
}

function main() {
  const src = fs.readFileSync(SRC, 'utf8');
  const min = minifyCss(src);
  fs.writeFileSync(OUT, min, 'utf8');
  const before = Buffer.byteLength(src, 'utf8');
  const after = Buffer.byteLength(min, 'utf8');
  console.log(`main.css (${before} bytes) -> main.min.css (${after} bytes), ${Math.round((1 - after / before) * 100)}% 削減`);
}

main();
