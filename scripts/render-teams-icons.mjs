import { crc32, deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = join(dirname(fileURLToPath(import.meta.url)), "..", "teams-app");

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0);
  return Buffer.concat([length, typeBuf, data, checksum]);
}

function png(width, height, pixel) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = pixel(x, y);
      const index = row + 1 + x * 4;
      raw[index] = r;
      raw[index + 1] = g;
      raw[index + 2] = b;
      raw[index + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function inCircle(x, y, cx, cy, radius) {
  const dx = x + 0.5 - cx;
  const dy = y + 0.5 - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function colorPixel(x, y) {
  const bubble = inCircle(x, y, 96, 86, 62);
  const tail = inCircle(x, y, 58, 142, 18);
  if (bubble || tail) return [255, 255, 255, 255];
  return [255, 79, 139, 255];
}

function outlinePixel(x, y) {
  const outer = inCircle(x, y, 16, 13, 10) || inCircle(x, y, 8, 22, 3.2);
  const inner = inCircle(x, y, 16, 13, 7.2);
  if (outer && !inner) return [255, 255, 255, 255];
  return [0, 0, 0, 0];
}

writeFileSync(join(appDir, "color.png"), png(192, 192, colorPixel));
writeFileSync(join(appDir, "outline.png"), png(32, 32, outlinePixel));
