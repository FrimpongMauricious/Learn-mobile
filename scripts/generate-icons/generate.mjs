// @ts-check
/**
 * Generates the app icon, the Android adaptive icon and the splash image into assets/.
 *
 *   npm run icons
 *
 * Everything is drawn in code (no emoji, no image editor): shapes are polygons filled with
 * 4×4 supersampled anti-aliasing, the "Learn" wordmark is read from the Space Grotesk Bold TTF
 * that ships with @expo-google-fonts/space-grotesk, and the PNGs are encoded with node:zlib.
 * No dependencies beyond Node itself.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSETS = join(ROOT, 'assets');
const FONT = join(ROOT, 'node_modules/@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf');

const SIZE = 1024;
const LIME = hex('#C8F169');
const INK = hex('#15161F');
const LIGHT_TEXT = hex('#F4F4F8');
const WHITE = hex('#FFFFFF');

/** @typedef {[number, number]} Pt */
/** @typedef {Pt[]} Contour */
/** @typedef {[number, number, number]} RGB */

/** @param {string} h @returns {RGB} */
function hex(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ---- canvas ------------------------------------------------------------------------------------

class Canvas {
  /** @param {number} w @param {number} h */
  constructor(w, h) {
    this.w = w;
    this.h = h;
    /** Straight (non-premultiplied) RGBA as floats 0..1. */
    this.px = new Float32Array(w * h * 4);
  }

  /** @param {RGB} rgb */
  clear(rgb) {
    for (let i = 0; i < this.w * this.h; i++) {
      this.px.set([rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, 1], i * 4);
    }
  }

  /**
   * Fills contours with the non-zero rule, 4×4 supersampled, composited "over".
   * @param {Contour[]} contours @param {RGB} rgb
   */
  fill(contours, rgb) {
    const SS = 4;
    const cover = new Float32Array(this.w * this.h);
    /** @type {{x0:number,y0:number,x1:number,y1:number,dir:number}[]} */
    const edges = [];
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of contours) {
      for (let i = 0; i < c.length; i++) {
        const [x0, y0] = c[i];
        const [x1, y1] = c[(i + 1) % c.length];
        if (y0 === y1) continue;
        edges.push(y0 < y1 ? { x0, y0, x1, y1, dir: 1 } : { x0: x1, y0: y1, x1: x0, y1: y0, dir: -1 });
        minY = Math.min(minY, y0, y1);
        maxY = Math.max(maxY, y0, y1);
      }
    }
    const rowStart = Math.max(0, Math.floor(minY * SS));
    const rowEnd = Math.min(this.h * SS, Math.ceil(maxY * SS));
    const weight = 1 / (SS * SS);
    for (let sy = rowStart; sy < rowEnd; sy++) {
      const y = (sy + 0.5) / SS;
      /** @type {{x:number,dir:number}[]} */
      const hits = [];
      for (const e of edges) {
        if (y >= e.y0 && y < e.y1) {
          hits.push({ x: e.x0 + ((y - e.y0) / (e.y1 - e.y0)) * (e.x1 - e.x0), dir: e.dir });
        }
      }
      hits.sort((a, b) => a.x - b.x);
      const py = Math.floor(y);
      let wind = 0;
      for (let i = 0; i < hits.length - 1; i++) {
        wind += hits[i].dir;
        if (wind === 0) continue;
        // Sample columns whose centres fall inside [a, b).
        const a = Math.max(0, Math.ceil(hits[i].x * SS - 0.5));
        const b = Math.min(this.w * SS, Math.ceil(hits[i + 1].x * SS - 0.5));
        for (let sx = a; sx < b; sx++) {
          cover[py * this.w + Math.floor(sx / SS)] += weight;
        }
      }
    }
    const [r, g, b] = rgb.map((v) => v / 255);
    for (let i = 0; i < cover.length; i++) {
      const a = Math.min(1, cover[i]);
      if (a <= 0) continue;
      const o = i * 4;
      const da = this.px[o + 3];
      const outA = a + da * (1 - a);
      this.px[o] = (r * a + this.px[o] * da * (1 - a)) / outA;
      this.px[o + 1] = (g * a + this.px[o + 1] * da * (1 - a)) / outA;
      this.px[o + 2] = (b * a + this.px[o + 2] * da * (1 - a)) / outA;
      this.px[o + 3] = outA;
    }
  }

  /** @returns {Buffer} */
  toPNG() {
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) {
      const row = y * (this.w * 4 + 1);
      raw[row] = 0; // filter: none
      for (let x = 0; x < this.w * 4; x++) {
        raw[row + 1 + x] = Math.round(Math.max(0, Math.min(1, this.px[y * this.w * 4 + x])) * 255);
      }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0);
    ihdr.writeUInt32BE(this.h, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

/** @param {Buffer} buf */
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** @param {string} type @param {Buffer} data */
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

// ---- shapes ------------------------------------------------------------------------------------

/** @param {number} x @param {number} y @param {number} w @param {number} h @param {number} r @returns {Contour} */
function roundedRect(x, y, w, h, r) {
  /** @type {Contour} */
  const pts = [];
  const corners = [
    [x + w - r, y + r, -90],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, 90],
    [x + r, y + r, 180],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= 16; i++) {
      const t = ((start + (i / 16) * 90) * Math.PI) / 180;
      pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
    }
  }
  return pts;
}

/** Grows a convex polygon outwards from its centroid by `d` (good enough for the cap's diamond). */
function grow(/** @type {Contour} */ c, /** @type {number} */ d) {
  const cx = c.reduce((s, p) => s + p[0], 0) / c.length;
  const cy = c.reduce((s, p) => s + p[1], 0) / c.length;
  return c.map(([x, y]) => {
    const len = Math.hypot(x - cx, y - cy);
    return /** @type {Pt} */ ([x + ((x - cx) / len) * d, y + ((y - cy) / len) * d]);
  });
}

/**
 * The graduation cap, designed on a 1024 box centred at (512, 512) and placed with scale and
 * offset. `gap` is the colour drawn between the board and the crown (the background).
 * @param {Canvas} cv @param {number} scale @param {number} cx @param {number} cy
 * @param {RGB} ink @param {RGB | null} gap
 */
function drawCap(cv, scale, cx, cy, ink, gap) {
  /** @param {Contour} c @returns {Contour} */
  const place = (c) => c.map(([x, y]) => [cx + (x - 512) * scale, cy + (y - 512) * scale]);

  // Crown: straight sides, a gentle smile along the bottom.
  /** @type {Contour} */
  const crown = [[350, 470], [674, 470], [674, 640]];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const x = 674 - t * 324;
    crown.push([x, 640 + Math.sin(t * Math.PI) * 52]);
  }
  crown.push([350, 640]);

  // Board: a flat diamond seen in perspective.
  /** @type {Contour} */
  const board = [[512, 286], [836, 426], [512, 566], [188, 426]];

  // Tassel: a cord hanging from the board's right side down to a rounded end.
  /** @type {Contour} */
  const cord = [[748, 440], [772, 440], [772, 612], [748, 612]];
  const tassel = roundedRect(734, 596, 52, 92, 18);

  cv.fill([place(crown)], ink);
  if (gap) {
    cv.fill([place(grow(board, 22))], gap);
  }
  cv.fill([place(board)], ink);
  cv.fill([place(cord)], ink);
  cv.fill([place(tassel)], ink);
}

// ---- TrueType ----------------------------------------------------------------------------------

/** Just enough of a TTF reader for simple glyph outlines, advances and the cmap. */
class Font {
  /** @param {Buffer} buf */
  constructor(buf) {
    this.buf = buf;
    /** @type {Record<string, number>} */
    this.tables = {};
    const n = buf.readUInt16BE(4);
    for (let i = 0; i < n; i++) {
      const rec = 12 + i * 16;
      this.tables[buf.toString('ascii', rec, rec + 4)] = buf.readUInt32BE(rec + 8);
    }
    const head = this.tables.head;
    this.unitsPerEm = buf.readUInt16BE(head + 18);
    this.longLoca = buf.readInt16BE(head + 50) === 1;
    this.numHMetrics = buf.readUInt16BE(this.tables.hhea + 34);
    this.cmap = this.readCmap();
  }

  /** @returns {Map<number, number>} */
  readCmap() {
    const b = this.buf;
    const base = this.tables.cmap;
    const n = b.readUInt16BE(base + 2);
    for (let i = 0; i < n; i++) {
      const platform = b.readUInt16BE(base + 4 + i * 8);
      const encoding = b.readUInt16BE(base + 6 + i * 8);
      const sub = base + b.readUInt32BE(base + 8 + i * 8);
      if (b.readUInt16BE(sub) === 4 && (platform === 3 || platform === 0) && encoding <= 1 + (platform === 0 ? 3 : 0)) {
        const map = new Map();
        const segX2 = b.readUInt16BE(sub + 6);
        const ends = sub + 14;
        const starts = ends + segX2 + 2;
        const deltas = starts + segX2;
        const offsets = deltas + segX2;
        for (let s = 0; s < segX2 / 2; s++) {
          const end = b.readUInt16BE(ends + s * 2);
          const start = b.readUInt16BE(starts + s * 2);
          const delta = b.readInt16BE(deltas + s * 2);
          const ro = b.readUInt16BE(offsets + s * 2);
          for (let c = start; c <= end && c !== 0xffff; c++) {
            let g;
            if (ro === 0) {
              g = (c + delta) & 0xffff;
            } else {
              const at = offsets + s * 2 + ro + (c - start) * 2;
              g = b.readUInt16BE(at);
              if (g !== 0) g = (g + delta) & 0xffff;
            }
            map.set(c, g);
          }
        }
        return map;
      }
    }
    throw new Error('No format 4 cmap');
  }

  /** @param {number} g */
  advance(g) {
    const i = Math.min(g, this.numHMetrics - 1);
    return this.buf.readUInt16BE(this.tables.hmtx + i * 4);
  }

  /** Outline of a simple glyph as closed contours in font units (y up). @param {number} g @returns {Contour[]} */
  outline(g) {
    const b = this.buf;
    const loca = this.tables.loca;
    const off = this.longLoca ? b.readUInt32BE(loca + g * 4) : b.readUInt16BE(loca + g * 2) * 2;
    const next = this.longLoca ? b.readUInt32BE(loca + g * 4 + 4) : b.readUInt16BE(loca + g * 2 + 2) * 2;
    if (next === off) return [];
    let p = this.tables.glyf + off;
    const nContours = b.readInt16BE(p);
    if (nContours < 0) throw new Error(`Composite glyph ${g} is not supported`);
    p += 10;
    const endPts = [];
    for (let i = 0; i < nContours; i++) endPts.push(b.readUInt16BE(p + i * 2));
    p += nContours * 2;
    p += 2 + b.readUInt16BE(p); // instructions
    const nPts = endPts[endPts.length - 1] + 1;
    /** @type {number[]} */
    const flags = [];
    while (flags.length < nPts) {
      const f = b[p++];
      flags.push(f);
      if (f & 8) {
        let r = b[p++];
        while (r-- > 0) flags.push(f);
      }
    }
    /** @param {number} short @param {number} same */
    const coords = (short, same) => {
      const out = [];
      let v = 0;
      for (const f of flags) {
        if (f & short) {
          const d = b[p++];
          v += f & same ? d : -d;
        } else if (!(f & same)) {
          v += b.readInt16BE(p);
          p += 2;
        }
        out.push(v);
      }
      return out;
    };
    const xs = coords(2, 16);
    const ys = coords(4, 32);

    /** @type {Contour[]} */
    const contours = [];
    let start = 0;
    for (const end of endPts) {
      const pts = [];
      for (let i = start; i <= end; i++) pts.push({ x: xs[i], y: ys[i], on: (flags[i] & 1) === 1 });
      start = end + 1;
      contours.push(flattenQuadratic(pts));
    }
    return contours;
  }
}

/** @param {{x:number,y:number,on:boolean}[]} pts @returns {Contour} */
function flattenQuadratic(pts) {
  // Insert the implied on-curve midpoints between consecutive off-curve points.
  const full = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    full.push(a);
    if (!a.on && !b.on) full.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true });
  }
  const first = full.findIndex((q) => q.on);
  const ring = [...full.slice(first), ...full.slice(0, first)];
  /** @type {Contour} */
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    if (!a.on) continue;
    const b = ring[(i + 1) % ring.length];
    if (b.on) {
      out.push([a.x, a.y]);
    } else {
      const c = ring[(i + 2) % ring.length];
      for (let s = 0; s < 12; s++) {
        const t = s / 12;
        const u = 1 - t;
        out.push([u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y]);
      }
    }
  }
  return out;
}

/**
 * Draws `text` with its baseline at `baselineY`, horizontally centred on `cx`.
 * @param {Canvas} cv @param {Font} font @param {string} text @param {number} px
 * @param {number} cx @param {number} baselineY @param {RGB} rgb
 */
function drawText(cv, font, text, px, cx, baselineY, rgb) {
  const scale = px / font.unitsPerEm;
  const glyphs = [...text].map((ch) => {
    const g = font.cmap.get(ch.codePointAt(0) ?? 0);
    if (g === undefined) throw new Error(`No glyph for ${ch}`);
    return g;
  });
  const width = glyphs.reduce((s, g) => s + font.advance(g), 0) * scale;
  let x = cx - width / 2;
  /** @type {Contour[]} */
  const all = [];
  for (const g of glyphs) {
    for (const c of font.outline(g)) {
      all.push(c.map(([gx, gy]) => [x + gx * scale, baselineY - gy * scale]));
    }
    x += font.advance(g) * scale;
  }
  cv.fill(all, rgb);
}

// ---- outputs -----------------------------------------------------------------------------------

/** @param {string} name @param {Canvas} cv */
function save(name, cv) {
  const path = join(ASSETS, name);
  writeFileSync(path, cv.toPNG());
  console.log(`wrote ${path}`);
}

/** The lime rounded square with the cap: the app's mark. */
function drawMark(/** @type {Canvas} */ cv, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ size) {
  cv.fill([roundedRect(x, y, size, size, size * 0.22)], LIME);
  drawCap(cv, (size / SIZE) * 1.0, x + size / 2, y + size / 2 + size * 0.01, INK, LIME);
}

// icon.png: the lime rounded square (radius 22%) filling the canvas, with the cap.
{
  const cv = new Canvas(SIZE, SIZE);
  drawMark(cv, 0, 0, SIZE);
  save('icon.png', cv);
}

// favicon.png: the same mark at 48×48 for the web build.
{
  const cv = new Canvas(48, 48);
  drawMark(cv, 0, 0, 48);
  save('favicon.png', cv);
}

// adaptive-icon.png: the cap alone, inside the 66% safe-zone circle (its bounding box diagonal is ~610 of 676 px) (the launcher supplies the lime
// background from android.adaptiveIcon.backgroundColor and crops to its own shape).
{
  const cv = new Canvas(SIZE, SIZE);
  drawCap(cv, 0.78, SIZE / 2, SIZE / 2 + 8, INK, LIME);
  save('adaptive-icon.png', cv);
}

// adaptive-icon-monochrome.png: the same silhouette for Android 13 themed icons (alpha only).
{
  const cv = new Canvas(SIZE, SIZE);
  drawCap(cv, 0.78, SIZE / 2, SIZE / 2 + 8, WHITE, null);
  save('adaptive-icon-monochrome.png', cv);
}

// splash-icon.png / splash-icon-dark.png: the mark over the "Learn" wordmark, transparent.
{
  const font = new Font(readFileSync(FONT));
  for (const [name, textColor] of /** @type {[string, RGB][]} */ ([
    ['splash-icon.png', INK],
    ['splash-icon-dark.png', LIGHT_TEXT],
  ])) {
    const cv = new Canvas(SIZE, SIZE);
    const mark = 560;
    drawMark(cv, (SIZE - mark) / 2, 90, mark);
    drawText(cv, font, 'Learn', 230, SIZE / 2, 900, textColor);
    save(name, cv);
  }
}
