// PNG/JPEG/WebPのヘッダーから幅・高さ・MIMEタイプを読み取る軽量ユーティリティ。
// 外部npmパッケージは使わない（このリポジトリの「ビルドなし・依存なし」運用に合わせる）。
'use strict';
const fs = require('fs');

function readPng(buf) {
  // シグネチャ8バイトの直後：chunk length(4) + "IHDR"(4) + width(4) + height(4)
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, type: 'image/png' };
}

function readJpeg(buf) {
  let offset = 2; // SOIマーカーの後
  while (offset < buf.length) {
    if (buf[offset] !== 0xff) { offset++; continue; }
    const marker = buf[offset + 1];
    const isSOF = (marker >= 0xc0 && marker <= 0xcf) && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    const segLength = buf.readUInt16BE(offset + 2);
    if (isSOF) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height, type: 'image/jpeg' };
    }
    offset += 2 + segLength;
  }
  throw new Error('JPEGのSOFセグメントが見つかりません');
}

function readWebp(buf) {
  const format = buf.toString('ascii', 12, 16);
  if (format === 'VP8X') {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { width, height, type: 'image/webp' };
  }
  if (format === 'VP8 ') {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return { width, height, type: 'image/webp' };
  }
  if (format === 'VP8L') {
    const b = buf.readUInt32LE(21);
    const width = (b & 0x3fff) + 1;
    const height = ((b >> 14) & 0x3fff) + 1;
    return { width, height, type: 'image/webp' };
  }
  throw new Error('未対応のWebP形式です');
}

function getImageSize(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a') return readPng(buf);
  if (buf[0] === 0xff && buf[1] === 0xd8) return readJpeg(buf);
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return readWebp(buf);
  throw new Error('未対応の画像形式です: ' + filePath);
}

module.exports = { getImageSize };
