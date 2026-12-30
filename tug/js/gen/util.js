// Random numbers and picture builders for the question generators.
// Builders return the specs that js/pic.js draws (same shapes as data/pictures.js).
// Sizes and values may be numbers or F fractions; labels are shown as given.
import { F, toDecimal, toMixed } from '../frac.js';

// mulberry32
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// lo and hi are both included.
export const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
export const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
// A decimal from lo to hi on steps of 10^-places (the last digit may be 0).
export const dec = (r, lo, hi, places) => {
  const k = 10 ** places;
  return F(int(r, Math.round(lo * k), Math.round(hi * k)), k);
};

export function money(f) {
  const s = toDecimal(f, 2);
  if (s === null) throw new RangeError(`not a whole number of cents: ${f.n}/${f.d}`);
  const [dollars, cents = ''] = s.replace('-', '').split('.');
  return `${s.startsWith('-') ? '-' : ''}$${dollars}.${cents.padEnd(2, '0')}`;
}

const num = (x) => (typeof x === 'number' ? x : x.n / x.d);
const round = (x) => Math.round(num(x) * 1000) / 1000 + 0; // + 0 turns -0 into 0
const points = (pts) => pts.map(([x, y]) => [round(x), round(y)]);
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

// shapes: [[points, fill]] (fill 1-3 colours, 9 = hole, 0 = outline only). lab: [x, y, text, 'b'|'t'|'l'|'r'|'c'].
// ra: right-angle marks [x, y, xDirection, yDirection]. check: the area the shapes must cover.
export function poly(shapes, { dash = [], closedDash = [], lab = [], ra = [], grid = false, check } = {}) {
  const s = { t: 'poly', s: shapes.map(([p, f]) => [points(p), f]) };
  const d = [...dash, ...closedDash.map((p) => [...p, p[0]])];
  if (d.length) s.d = d.map(points);
  if (lab.length) s.l = lab.map(([x, y, t, at]) => [round(x), round(y), String(t), at]);
  if (ra.length) s.r = ra.map(([x, y, a, b]) => [round(x), round(y), a, b]);
  if (grid) s.g = 1;
  if (check !== undefined) s.areaCheck = num(check);
  return s;
}

// Rectangle, optionally with a rectangle cut out: hole = { x, y, w, h, lw, lh }.
export function rectShape(w, h, { lw = '', lh = '', hole, grid = false } = {}) {
  [w, h] = [num(w), num(h)];
  const shapes = [[rect(0, 0, w, h), 1]];
  const lab = [];
  if (lw !== '') lab.push([w / 2, 0, lw, 'b']);
  if (lh !== '') lab.push([0, h / 2, lh, 'l']);
  let check = w * h;
  if (hole) {
    const [x, y, hw, hh] = [hole.x, hole.y, hole.w, hole.h].map(num);
    shapes.push([rect(x, y, hw, hh), 9]);
    if (hole.lw) lab.push([x + hw / 2, y, hole.lw, 'b']);
    if (hole.lh) lab.push([x + hw, y + hh / 2, hole.lh, 'r']);
    check -= hw * hh;
  }
  return poly(shapes, { lab, grid, check });
}

// Parallelogram with a dashed height. off = slant, ls = slanted-side label, diag = colour the two triangles.
export function para(b, h, lb, lh, { off, ls, areaLabel, diag = false } = {}) {
  [b, h] = [num(b), num(h)];
  off = off === undefined ? b * 0.3 : num(off);
  const pts = [[0, 0], [b, 0], [b + off, h], [off, h]];
  const lab = [[b / 2, 0, lb, 'b'], [off, h / 2, lh, 'r']];
  if (ls) lab.push([off / 2, h / 2, ls, 'l']);
  if (areaLabel) lab.push(diag ? [(b + off) / 2, h, areaLabel, 't'] : [(b + off) / 2 + b * 0.18, h * 0.62, areaLabel, 'c']);
  const shapes = diag ? [[[pts[0], pts[1], pts[2]], 2], [[pts[0], pts[2], pts[3]], 1]] : [[pts, 1]];
  return poly(shapes, { dash: [[[off, h], [off, 0]]], lab, ra: [[off, 0, 1, 1]], check: b * h });
}

// Triangle. right = legs b and h (lhyp labels the long side); else apex at ax with a dashed height.
export function tri(b, h, lb, lh, { ax, areaLabel, right = false, lhyp } = {}) {
  [b, h] = [num(b), num(h)];
  const check = (b * h) / 2;
  if (right) {
    const lab = [[b / 2, 0, lb, 'b'], [0, h / 2, lh, 'l']];
    if (lhyp) lab.push([b / 2, h / 2, lhyp, 'r']);
    return poly([[[[0, 0], [b, 0], [0, h]], 1]], { lab, ra: [[0, 0, 1, 1]], check });
  }
  ax = ax === undefined ? b * 0.35 : num(ax);
  const lab = [[b / 2, 0, lb, 'b'], [ax, h * 0.45, lh, 'r']];
  if (areaLabel) lab.push([b * 0.62, h * 0.28, areaLabel, 'c']);
  return poly([[[[0, 0], [b, 0], [ax, h]], 1]], { dash: [[[ax, h], [ax, 0]]], lab, ra: [[ax, 0, 1, 1]], check });
}

// 3D box (length, width = depth, height) drawn flat.
export function box(l, w, h, ll = '', lw = '', lh = '') {
  [l, w, h] = [num(l), num(w), num(h)];
  const [dx, dy] = [w * 0.55, w * 0.38];
  const A = [0, 0], B = [l, 0], C = [l, h], D = [0, h];
  const A2 = [dx, dy], B2 = [l + dx, dy], C2 = [l + dx, h + dy], D2 = [dx, h + dy];
  const lab = [];
  if (ll !== '') lab.push([l / 2, 0, ll, 'b']);
  if (lh !== '') lab.push([0, h / 2, lh, 'l']);
  if (lw !== '') lab.push([l + dx / 2, dy / 2, lw, 'r']);
  return poly([[[A, B, C, D], 1], [[D, C, C2, D2], 2], [[B, B2, C2, C], 3]], { dash: [[A, A2], [A2, B2], [A2, D2]], lab });
}

// Area model: one height, several widths side by side. Sizes are stretched so every label has room,
// so the drawing is not to scale (and has no areaCheck).
export function amodel(h, ws, lh, lws) {
  const total = (a) => a.reduce((x, y) => x + y, 0);
  const min = total(ws.map(num)) * 0.3;
  const widths = ws.map((w) => Math.max(num(w), min));
  const T = total(widths);
  h = Math.min(Math.max(num(h), T * 0.35), T * 0.6);
  const lab = [[0, h / 2, lh, 'l']];
  let x = 0;
  const shapes = widths.map((w, k) => {
    const shape = [rect(x, 0, w, h), 1 + (k % 2)];
    lab.push([x + w / 2, h, lws[k], 't']);
    x += w;
    return shape;
  });
  return poly(shapes, { lab });
}

// rows: [label, value, text on the bar]
export const bars = (rows) => ({ t: 'bars', r: rows.map(([label, v, text]) => [label, num(v), text]) });
// rows: [label, emoji, count, emoji?, count?]
export const objs = (rows) => ({ t: 'objs', r: rows.map((row) => [...row]) });
// rows: [header (or ''), cell, cell, ...]; '?' marks the unknown
export const table = (rows) => ({ t: 'table', r: rows.map((row) => [...row]) });

// rows: [label, boxes, texts in boxes?, text after?]
export function tape(rows, { tot, note } = {}) {
  const s = { t: 'tape', r: rows.map((row) => [...row]) };
  if (tot !== undefined) s.tot = String(tot);
  if (note) s.note = note;
  return s;
}

// Double number line with line names a and b. pts: [value, label on a, label on b]; m = value at the right end.
export function dnl(a, b, pts, m) {
  const p = pts.map(([v, x, y]) => [num(v), String(x), String(y)]);
  return { t: 'dnl', st: 1, a, b, m: m === undefined ? Math.max(...p.map((q) => q[0])) : num(m), p };
}

// 100 / 3 -> "33 1/3", 12.5 -> "12.5": never a long float.
function percentText(v) {
  let f = v;
  if (typeof v === 'number') {
    let d = 1;
    while (d < 1000 && Math.abs(v * d - Math.round(v * d)) > 1e-9) d++;
    f = F(Math.round(v * d), d);
  }
  return toDecimal(f, 3) ?? toMixed(f);
}

// Percent line. pts: [percent, label or null for "v%", value on the other line].
export const pct = (pts, { m, b = 'number' } = {}) =>
  dnl('percent', b, pts.map(([v, a, c]) => [v, a === null ? `${percentText(v)}%` : a, c]), m);

// w wholes cut into p parts each; s = how many parts to colour in each run; l = label underneath.
export function fbar(w, p, s = [], l) {
  if (s.reduce((x, y) => x + y, 0) > w * p) throw new RangeError('more parts shaded than the bar has');
  const spec = { t: 'fbar', w, p, s: [...s] };
  if (l) spec.l = l;
  return spec;
}

export const hgrid = (n) => ({ t: 'hgrid', n });
