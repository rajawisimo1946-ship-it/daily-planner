// Draws the app icons (white check mark on royal blue with a gold dot) as PNG files.
// Run with:  node tools/make-icons.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BLUE = [29, 78, 216], WHITE = [255, 255, 255], GOLD = [255, 216, 77];

function distanceToLine(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

// x and y are between 0 and 1.
function colorAt(x, y) {
  if (Math.hypot(x - 0.73, y - 0.25) < 0.085) return GOLD;
  const d = Math.min(distanceToLine(x, y, 0.25, 0.54, 0.43, 0.71), distanceToLine(x, y, 0.43, 0.71, 0.76, 0.39));
  return d < 0.065 ? WHITE : BLUE;
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => (buf.reduce((c, b) => crcTable[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}

function png(size) {
  const S = 4; // samples per pixel side, for smooth edges
  const rows = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
        colorAt((x + (i + 0.5) / S) / size, (y + (j + 0.5) / S) / size).forEach((v, c) => { sum[c] += v; });
      }
      sum.forEach((v, c) => { rows[y * (size * 3 + 1) + 1 + x * 3 + c] = Math.round(v / (S * S)); });
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bits per colour
  header[9] = 2; // RGB, no transparency (iPhone turns transparency black)
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))
  ]);
}

const folder = path.join(__dirname, '..', 'icons');
[[180, 'apple-touch-icon.png'], [192, 'icon-192.png'], [512, 'icon-512.png']]
  .forEach(([size, name]) => fs.writeFileSync(path.join(folder, name), png(size)));
console.log('Icons written to', folder);
