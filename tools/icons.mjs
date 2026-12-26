// Bespoke procedural minimalist icon for SRT Studio (subtitle bars + timeline shift tick).
// Zero external artwork; 100% original.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}
function inRoundedRect(x, y, rx, ry, w, h, r) {
  const cx = Math.max(rx + r, Math.min(x, rx + w - r));
  const cy = Math.max(ry + r, Math.min(y, ry + h - r));
  const dx = x - cx, dy = y - cy;
  return (dx * dx + dy * dy) <= r * r;
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const bg = 0x2f5948;      // calm forest-teal
  const fg = 0xf6f4ee;      // warm alabaster paper
  const soft = 0xb8cdc2;    // muted sage secondary bar
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const px = (x + 0.5) / n;
      const py = (y + 0.5) / n;
      let col = bg;
      // Thin timeline rail across bottom third
      if (inRoundedRect(px, py, 0.16, 0.72, 0.68, 0.055, 0.025)) col = soft;
      // Playhead / sync marker notch
      if (inRoundedRect(px, py, 0.455, 0.655, 0.09, 0.185, 0.03)) col = fg;
      // Two balanced subtitle bars representing bilingual / cleaned cues
      if (inRoundedRect(px, py, 0.19, 0.30, 0.62, 0.105, 0.04)) col = fg;
      if (inRoundedRect(px, py, 0.27, 0.46, 0.46, 0.095, 0.038)) col = soft;
      data.writeUIntBE(col, y * (n * 3 + 1) + 1 + x * 3, 3);
    }
  }
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
