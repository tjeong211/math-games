// Unit 1 (Area and Surface Area) question types, based on the Jeopardy games u1b, u1 and u1h.
// Categories: 0 Area on a Grid, 1 Area of a Parallelogram, 2 Area of Triangles,
// 3 Composite Shapes, 4 Polyhedra and Nets, 5 Surface Area.
//
// make() works from the textbook formula (with frac.js fractions when a number is not whole).
// check() works again from p another way: counting grid squares point by point, adding the
// area up piece by piece, counting the edges drawn in the picture, listing the faces of a box.
import { F, add, mul, eq, toDecimal, toMixed, fromDecimalString } from '../frac.js';
import { int, pick, poly, rectShape, para, tri, box } from './util.js';
import { columns, cornerBox, paraInBox, solid, pyramidNet, prismNet, boxNet, squarePyramidNet, wedgeNet } from './u1-pics.js';

// ---------- numbers and text ----------
const T = (k) => F(k, 10); // a number kept as whole tenths
const s = (k) => toDecimal(T(k), 1);
const UNITS = ['cm', 'in', 'm', 'ft'];
const unitOf = (r) => pick(r, UNITS);
const big = (n) => n.toLocaleString('en-US');
// "An" before 8, 11, 18, 80-89 ...
const an = (n) => (/^(8|1[18](?!\d))/.test(String(n)) ? 'An' : 'A');
const sum = (a) => a.reduce((x, y) => x + y, 0);
function nz(r, lo, hi) { // a whole number whose last digit is not 0
  for (;;) {
    const k = int(r, lo, hi);
    if (k % 10) return k;
  }
}

// ---------- answers ----------
function decText(v) {
  const t = toDecimal(v, 3);
  if (t === null) return toMixed(v);
  const [w, f] = t.split('.');
  return big(Number(w)) + (f ? `.${f}` : '');
}
const asF = (v) => (typeof v === 'number' ? F(Math.round(v * 1000), 1000) : v);
const num = (v, unit = '') => ({ show: decText(asF(v)) + (unit && ` ${unit}`), kind: 'num', v: asF(v) });
const mixedAns = (v, unit) => ({ show: `${toMixed(v)} ${unit}`, kind: 'num', v });
const sq = (v, u) => num(v, `${u}²`);

// ---------- leak guard ----------
// make() draws numbers again until the answer is not written in the text or a picture label.
const NUMBER = /\d+ \d+\/\d+|\d+\/\d+|\d+(?:,\d{3})*(?:\.\d+)?|\.\d+/g;
function value(n) {
  const m = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(n);
  return m ? F(Number(m[1] || 0) * Number(m[3]) + Number(m[2]), Number(m[3])) : fromDecimalString(n.replaceAll(',', ''));
}
function leaks({ text, pic, answer }) {
  // Also the plain digit runs, so the 3 in 1/3 counts.
  return [text, ...(pic?.l || []).map((l) => l[2])].some((w) => [...(w.match(NUMBER) || []), ...(w.match(/\d+(?:\.\d+)?/g) || [])].some((n) => {
    const v = value(n);
    return v && eq(v, answer.v);
  }));
}
function type(id, cat, gen, check) {
  const make = (r) => {
    for (let i = 0; i < 100; i++) {
      const q = gen(r);
      if (q && !leaks(q)) return q;
    }
    throw new Error(`${id}: no good numbers found`);
  };
  return { id, cat, make, check };
}
const Q = (text, answer, p, pic = null) => ({ text, pic, answer, p });

// ---------- the other ways used by check() ----------
// Shoelace formula.
function shoelace(pts) {
  let twice = 0;
  pts.forEach(([x, y], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    twice += x * y2 - x2 * y;
  });
  return Math.abs(twice) / 2;
}
function inside(pts, x, y) {
  let hit = false;
  pts.forEach(([x1, y1], i) => {
    const [x2, y2] = pts[(i + 1) % pts.length];
    if ((y1 > y) !== (y2 > y) && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) hit = !hit;
  });
  return hit;
}
// Count a grid shape by looking at the four quarters of every square.
function countSquares(pts) {
  const xs = pts.map((q) => q[0]);
  const ys = pts.map((q) => q[1]);
  let quarters = 0;
  for (let x = Math.min(...xs); x < Math.max(...xs); x++) {
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      for (const [dx, dy] of [[0.5, 0.17], [0.83, 0.52], [0.48, 0.83], [0.17, 0.47]]) if (inside(pts, x + dx, y + dy)) quarters++;
    }
  }
  return F(quarters, 4);
}
// Area of a picture's shapes (9 = hole).
const picArea = (pic) => sum(pic.s.map(([pts, fill]) => (fill === 9 ? -1 : 1) * shoelace(pts)));
// Every edge drawn in a solid: the sides of the faces plus the dashed lines, each once.
function drawnEdges(pic) {
  const seen = new Set();
  const addEdge = (a, b) => seen.add([String(a), String(b)].sort().join('|'));
  for (const [pts] of pic.s) pts.forEach((q, i) => addEdge(q, pts[(i + 1) % pts.length]));
  for (const [a, b] of pic.d || []) addEdge(a, b);
  return seen.size;
}
const drawnCorners = (pic) => new Set([...pic.s.flatMap((x) => x[0]), ...(pic.d || []).flat()].map(String)).size;
// The six faces of a box, one at a time.
const boxFaces = (l, w, h) => [[l, w], [l, w], [l, h], [l, h], [w, h], [w, h]].map(([a, b]) => a * b);

// ---------- solids ----------
const NAMES = { 3: 'triangular', 4: 'rectangular', 5: 'pentagonal', 6: 'hexagonal', 7: 'heptagonal', 8: 'octagonal', 9: 'nonagonal', 10: 'decagonal' };
const solidName = (kind, n) => `${NAMES[n === 4 && kind === 'pyramid' ? 0 : n] ?? 'square'} ${kind}`;
const faces = (kind, n) => (kind === 'prism' ? n + 2 : n + 1);
const edges = (kind, n) => (kind === 'prism' ? 3 * n : 2 * n);
const corners = (kind, n) => (kind === 'prism' ? 2 * n : n + 1);
const kindOf = (r) => pick(r, ['prism', 'pyramid']);
// Euler: corners - edges + faces = 2.
const eulerEdges = (kind, n) => corners(kind, n) + faces(kind, n) - 2;

// ---------- grid shapes ----------
const CELL = 'Each grid square is 1 unit².';
// Columns of squares; `caps` of them get a half square on top.
function gridCols(r, { wide = [3, 6], tall = [1, 4], caps = [0, 0] }) {
  const n = int(r, ...wide);
  const k = Math.min(int(r, ...caps), n);
  const order = Array.from({ length: n }, (_, i) => [r(), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  return Array.from({ length: n }, (_, i) => [int(r, ...tall), order.indexOf(i) < k ? pick(r, ['L', 'R']) : '']);
}
const gridQ = (cols, text) => {
  const pic = columns(cols);
  return Q(`${CELL} ${text}`, sq(pic.areaCheck, 'units'), { pts: pic.s[0][0] }, pic);
};
const gridCheck = ({ pts }) => sq(countSquares(pts), 'units');

const oneCorner = (r, maxA, maxB) => [int(r, 1, maxA), int(r, 1, maxB)];
function surroundGen(r, W, H, maxLeg) {
  const c = [0, 1, 2, 3].map(() => oneCorner(r, Math.min(maxLeg, Math.floor((W - 1) / 2)), Math.min(maxLeg, Math.floor(H / 2))));
  const pic = cornerBox(W, H, c);
  return Q(`${CELL} Use the dashed box: surround and subtract. What is the area of the shape?`, sq(pic.areaCheck, 'units'), { pts: pic.s[0][0] }, pic);
}

// ---------- parallelogram and triangle pictures ----------
// Drawn sizes are kept in proportion but never very flat or very thin.
const shape = (b, h) => [b, Math.min(Math.max(h, b * 0.35), b * 1.5)];
// Picture of a parallelogram or triangle with the given labels; to scale when it can be.
function fig(draw, b, h, lb, lh, opts) {
  const [db, dh] = shape(b, h);
  const pic = draw(db, dh, lb, lh, opts);
  if (dh !== h) delete pic.areaCheck;
  return pic;
}
// Base added up h times (a parallelogram cut into strips of height 1, or 0.1).
const strips = (bTenths, h) => { let t = 0; for (let i = 0; i < h; i++) t += bTenths; return T(t); };
// Height found by adding the base until the area is reached.
function fit(area, side) {
  let k = 0;
  for (let t = 0; t < area; t += side) k++;
  return k;
}

// ---------- composite pictures ----------
function ell(w1, h1, w2, h2, u) {
  const H = h1 + h2;
  return poly([[[[0, 0], [w1, 0], [w1, h1], [w2, h1], [w2, H], [0, H]], 1]], {
    dash: [[[0, h1], [w2, h1]]], check: w1 * h1 + w2 * h2,
    lab: [[w1 / 2, 0, `${w1} ${u}`, 'b'], [w1, h1 / 2, `${h1} ${u}`, 'r'], [w2 / 2, H, `${w2} ${u}`, 't'], [w2, h1 + h2 / 2, `${h2} ${u}`, 'r']],
  });
}
function notch(W, H, a, b, u) {
  return poly([[[[0, 0], [W, 0], [W, H - b], [W - a, H - b], [W - a, H], [0, H]], 1]], {
    dash: [[[W - a, H], [W, H], [W, H - b]]], check: W * H - a * b,
    lab: [[W / 2, 0, `${W} ${u}`, 'b'], [0, H / 2, `${H} ${u}`, 'l'], [W - a / 2, H, `${a} ${u}`, 't'], [W, H - b / 2, `${b} ${u}`, 'r']],
  });
}
function house(w, h, t, u) {
  return poly([[[[0, 0], [w, 0], [w, h], [0, h]], 1], [[[0, h], [w, h], [w / 2, h + t]], 2]], {
    dash: [[[w / 2, h + t], [w / 2, h]]], ra: [[w / 2, h, 1, 1]], check: w * h + (w * t) / 2,
    lab: [[w / 2, 0, `${w} ${u}`, 'b'], [0, h / 2, `${h} ${u}`, 'l'], [w / 2, h + t * 0.3, `${t} ${u}`, 'r']],
  });
}
function trapezoid(B, top, h, u) {
  const e = (B - top) / 2;
  return poly([[[[0, 0], [B, 0], [B - e, h], [e, h]], 1]], {
    dash: [[[e, 0], [e, h]], [[B - e, 0], [B - e, h]]], ra: [[e, 0, 1, 1], [B - e, 0, -1, 1]], check: ((B + top) * h) / 2,
    lab: [[B / 2, 0, `${B} ${u}`, 'b'], [B / 2, h, `${top} ${u}`, 't'], [e, h / 2, `${h} ${u}`, 'r']],
  });
}
function stage(L, W, t, u) {
  return poly([[[[0, 0], [L, 0], [L + t, W / 2], [L, W], [0, W], [-t, W / 2]], 1]], {
    dash: [[[0, 0], [0, W]], [[L, 0], [L, W]], [[L, W / 2], [L + t, W / 2]]], check: L * W + W * t,
    lab: [[L / 2, 0, `${L} ${u}`, 'b'], [0, W / 2, `${W} ${u}`, 'r'], [L + t * 0.45, W / 2, `${t} ${u}`, 't']],
  });
}
function plus(e, u) { // e in tenths
  const a = e / 10;
  const [b, c] = [2 * a, 3 * a];
  const pts = [[a, 0], [b, 0], [b, a], [c, a], [c, b], [b, b], [b, c], [a, c], [a, b], [0, b], [0, a], [a, a]];
  return poly([[pts, 1]], {
    dash: [[[a, a], [b, a], [b, b], [a, b], [a, a]]], check: (5 * e * e) / 100,
    lab: [[a * 1.5, 0, `${s(e)} ${u}`, 'b'], [b, a / 2, `${s(e)} ${u}`, 'r']],
  });
}
function cutTri(W, H, b, t, u) {
  const x = (W - b) / 2;
  return poly([[[[0, 0], [W, 0], [W, H], [0, H]], 1], [[[x, 0], [x + b, 0], [W / 2, t]], 9]], {
    dash: [[[W / 2, 0], [W / 2, t]]], check: W * H - (b * t) / 2,
    lab: [[W / 2, 0, `${b} ${u}`, 'b'], [W / 2, t / 2, `${t} ${u}`, 'r'], [W / 2, H, `${W} ${u}`, 't'], [0, H / 2, `${H} ${u}`, 'l']],
  });
}
const cans = (n) => (n === 1 ? 'can' : 'cans');

// =====================================================================
// Beginner
// =====================================================================
const B = [
  // ---- 0 Area on a Grid ----
  type('b-grid-rect', 0, (r) => {
    const w = int(r, 2, 9);
    const h = int(r, 2, 6);
    return gridQ(Array.from({ length: w }, () => [h, '']), 'What is the area of this rectangle?');
  }, gridCheck),
  type('b-grid-rows', 0, (r) => {
    const rows = int(r, 2, 9);
    const k = int(r, 2, 12);
    return Q(`${CELL} A rectangle covers ${rows} rows of ${k} squares. What is its area?`, sq(F(rows * k), 'units'), { rows, k });
  }, ({ rows, k }) => sq(strips(10 * k, rows), 'units')),
  type('b-grid-steps', 0, (r) => gridQ(gridCols(r, { tall: [1, 5] }), 'What is the area of this shape?'), gridCheck),
  type('b-grid-halves-make', 0, (r) => {
    const h = 2 * int(r, 2, 30);
    return Q(`How many whole squares can you make with ${h} half squares?`, num(F(h / 2), 'squares'), { h });
  }, ({ h }) => num(F(fit(h, 2)), 'squares')),
  type('b-grid-halves-count', 0, (r) => {
    const w = int(r, 3, 30);
    const h = 2 * int(r, 1, 8);
    return Q(`A shape on a grid covers ${w} whole squares and ${h} half squares. What is its area?`, sq(F(w + h / 2), 'units'), { w, h });
  }, ({ w, h }) => sq(F(2 * w + h, 2), 'units')),
  type('b-grid-halves', 0, (r) => {
    const cols = gridCols(r, { tall: [1, 3], caps: [2, 4] });
    if (cols.filter((c) => c[1]).length % 2) return null; // whole answers only
    return gridQ(cols, 'Some squares are cut in half. What is the area of this shape?');
  }, gridCheck),

  // ---- 1 Area of a Parallelogram ----
  type('b-para', 1, (r) => {
    const u = unitOf(r);
    const b = int(r, 3, 12);
    const h = int(r, 2, 10);
    return Q('What is the area of this parallelogram?', sq(F(b * h), u), { b, h, u }, fig(para, b, h, `${b} ${u}`, `${h} ${u}`));
  }, ({ b, h, u }) => sq(strips(10 * b, h), u)),
  type('b-para-grid', 1, (r) => {
    const b = int(r, 2, 8);
    const h = int(r, 2, 5);
    const off = int(r, 1, 3);
    const pts = [[0, 0], [b, 0], [b + off, h], [off, h]];
    return Q(`${CELL} What is the area of this parallelogram?`, sq(F(b * h), 'units'), { pts },
      poly([[pts, 1]], { grid: true, check: b * h }));
  }, ({ pts }) => sq(shoelace(pts), 'units')),
  type('b-para-words', 1, (r) => {
    const u = unitOf(r);
    const b = int(r, 3, 20);
    const h = int(r, 2, 15);
    const thing = pick(r, ['garden bed', 'sticker', 'tile', 'window', 'flag']);
    return Q(`A ${thing} is shaped like a parallelogram. Its base is ${b} ${u} and its height is ${h} ${u}. What is its area?`, sq(F(b * h), u), { b, h, u });
  }, ({ b, h, u }) => sq(strips(10 * b, h), u)),
  type('b-para-height', 1, (r) => {
    const u = unitOf(r);
    const b = int(r, 3, 12);
    const h = int(r, 2, 10);
    return Q(`This parallelogram has an area of ${b * h} ${u}². What is its height?`, num(F(h), u), { a: b * h, b, u },
      fig(para, b, h, `${b} ${u}`, '?'));
  }, ({ a, b, u }) => num(F(fit(a, b)), u)),
  type('b-para-base', 1, (r) => {
    const u = unitOf(r);
    const b = int(r, 3, 12);
    const h = int(r, 2, 10);
    return Q(`This parallelogram has an area of ${b * h} ${u}². What is its base?`, num(F(b), u), { a: b * h, h, u },
      fig(para, b, h, '?', `${h} ${u}`));
  }, ({ a, h, u }) => num(F(fit(a, h)), u)),

  // ---- 2 Area of Triangles ----
  type('b-tri', 2, (r) => {
    const u = unitOf(r);
    const b = int(r, 2, 14);
    const h = int(r, 2, 10);
    if ((b * h) % 2) return null;
    return Q('What is the area of this triangle?', sq(F(b * h, 2), u), { b, h, u }, fig(tri, b, h, `${b} ${u}`, `${h} ${u}`));
  }, ({ b, h, u }) => sq(mul(strips(10 * b, h), F(1, 2)), u)),
  type('b-tri-right', 2, (r) => {
    const u = unitOf(r);
    const b = int(r, 2, 12);
    const h = int(r, 2, 10);
    if ((b * h) % 2) return null;
    return Q('What is the area of this right triangle?', sq(F(b * h, 2), u), { b, h, u },
      fig(tri, b, h, `${b} ${u}`, `${h} ${u}`, { right: true }));
  }, ({ b, h, u }) => sq(shoelace([[0, 0], [b, 0], [0, h]]), u)),
  type('b-tri-grid', 2, (r) => {
    const b = int(r, 3, 8);
    const h = int(r, 2, 6);
    const ax = int(r, 0, b);
    if ((b * h) % 2) return null;
    const pts = [[0, 0], [b, 0], [ax, h]];
    return Q(`${CELL} What is the area of this triangle?`, sq(F(b * h, 2), 'units'), { pts }, poly([[pts, 1]], { grid: true, check: (b * h) / 2 }));
  }, ({ pts }) => sq(shoelace(pts), 'units')),
  type('b-tri-half', 2, (r) => {
    const u = unitOf(r);
    const half = int(r, 3, 60);
    return Q(`A parallelogram has an area of ${2 * half} ${u}². What is the area of a triangle with the same base and height?`,
      sq(F(half), u), { a: 2 * half, u }, para(6, 4, '', '', { diag: true }));
  }, ({ a, u }) => sq(F(fit(a, 2)), u)),
  type('b-tri-double', 2, (r) => {
    const u = unitOf(r);
    const t = int(r, 3, 60);
    return Q(`Two matching triangles make a parallelogram. Each triangle has an area of ${t} ${u}². What is the area of the parallelogram?`,
      sq(F(2 * t), u), { t, u });
  }, ({ t, u }) => sq(F(t + t), u)),

  // ---- 3 Composite Shapes ----
  type('b-comp-parts', 3, (r) => {
    const u = pick(r, ['units', ...UNITS]);
    const a = int(r, 4, 40);
    const b = int(r, 3, 30);
    return Q(`A shape is split into two rectangles with areas ${a} ${u}² and ${b} ${u}². What is the area of the whole shape?`, sq(F(a + b), u), { a, b, u });
  }, ({ a, b, u }) => sq(F(b + a), u)),
  type('b-comp-ell', 3, (r) => {
    const u = unitOf(r);
    const w1 = int(r, 5, 9);
    const w2 = int(r, 2, w1 - 2);
    const h1 = int(r, 2, 4);
    const h2 = int(r, 2, 4);
    const pic = ell(w1, h1, w2, h2, u);
    return Q('What is the area of this shape?', sq(F(w1 * h1 + w2 * h2), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('b-comp-hole', 3, (r) => {
    const u = unitOf(r);
    const W = int(r, 5, 12);
    const H = int(r, 4, 9);
    const w = int(r, 1, Math.floor(W / 2));
    const h = int(r, 1, Math.floor(H / 2));
    const pic = rectShape(W, H, { lw: `${W} ${u}`, lh: `${H} ${u}`, hole: { x: (W - w) / 2, y: (H - h) / 2, w, h, lw: `${w} ${u}`, lh: `${h} ${u}` } });
    return Q('A rectangle has a hole cut out of it. What is the area that is left?', sq(F(W * H - w * h), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('b-comp-house', 3, (r) => {
    const u = unitOf(r);
    const w = 2 * int(r, 2, 6);
    const h = int(r, 3, 8);
    const t = int(r, 2, 6);
    const pic = house(w, h, t, u);
    return Q('This shape is a rectangle with a triangle on top. What is its area?', sq(F(w * h + (w * t) / 2), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('b-comp-poster', 3, (r) => {
    const W = int(r, 5, 12);
    const H = int(r, 4, 10);
    const w = int(r, 2, W - 2);
    const h = int(r, 1, H - 2);
    const thing = pick(r, ['poster', 'window', 'map', 'mirror']);
    const pic = rectShape(W, H, { lw: `${W} ft`, lh: `${H} ft`, hole: { x: (W - w) / 2, y: (H - h) / 2, w, h } });
    return Q(`A wall is ${W} ft wide and ${H} ft tall. ${an(thing)} ${thing} ${w} ft by ${h} ft hangs on it. How much of the wall is NOT covered?`,
      sq(F(W * H - w * h), 'ft'), { W, H, w, h }, pic);
  }, ({ W, H, w, h }) => sq(F((W - w) * H + w * (H - h)), 'ft')),

  // ---- 4 Polyhedra and Nets ----
  type('b-solid-faces', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 3, 10)];
    return Q('How many faces does this solid have? Count the hidden ones too.', num(F(faces(kind, n)), 'faces'), { kind, n }, solid(kind, n));
  }, ({ kind, n }) => num(F(eulerEdges(kind, n) - corners(kind, n) + 2), 'faces')),
  type('b-net-faces', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 3, 8)];
    const pic = kind === 'prism' ? prismNet(n, int(r, 0, n - 1), int(r, 0, n - 1)) : pyramidNet(n);
    return Q('This net folds into a solid. How many faces does the solid have?', num(F(faces(kind, n)), 'faces'), { pic }, pic);
  }, ({ pic }) => num(F(pic.s.length), 'faces')),
  type('b-named-faces', 4, (r) => {
    const [kind, n, k] = [kindOf(r), int(r, 3, 8), int(r, 2, 4)];
    const name = solidName(kind, n);
    return Q(`How many faces do ${k} ${name}s have in all?`, num(F(k * faces(kind, n)), 'faces'), { kind, n, k }, solid(kind, n));
  }, ({ kind, n, k }) => num(F(fit(k * (eulerEdges(kind, n) - corners(kind, n) + 2), 1)), 'faces')),
  type('b-solid-edges', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 3, 10)];
    const pic = solid(kind, n);
    return Q('How many edges does this solid have? Dashed edges are hidden ones.', num(F(edges(kind, n)), 'edges'), { pic }, pic);
  }, ({ pic }) => num(F(drawnEdges(pic)), 'edges')),
  type('b-base-sides', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 3, 20)];
    return Q(`A ${kind} has ${faces(kind, n)} faces. How many sides does its base have?`, num(F(n), 'sides'), { kind, f: faces(kind, n) });
  }, ({ kind, f }) => num(F(f - (kind === 'prism' ? 2 : 1)), 'sides')),

  // ---- 5 Surface Area ----
  type('b-cube-face', 5, (r) => {
    const u = unitOf(r);
    const e = int(r, 2, 12);
    const pic = box(3, 3, 3, `${e} ${u}`, `${e} ${u}`, `${e} ${u}`);
    return Q(`This cube has edges of ${e} ${u}. What is the area of ONE face?`, sq(F(e * e), u), { e, u }, pic);
  }, ({ e, u }) => sq(strips(10 * e, e), u)),
  type('b-cube-faces-area', 5, (r) => {
    const u = unitOf(r);
    const a = int(r, 2, 60);
    return Q(`One face of a cube has an area of ${a} ${u}². What is the surface area of the cube?`, sq(F(6 * a), u), { a, u },
      box(3, 3, 3));
  }, ({ a, u }) => sq(F(sum([a, a, a, a, a, a])), u)),
  type('b-cube-sa', 5, (r) => {
    const u = unitOf(r);
    const e = int(r, 2, 12);
    const pic = box(3, 3, 3, `${e} ${u}`, `${e} ${u}`, `${e} ${u}`);
    return Q('What is the surface area of this cube?', sq(F(6 * e * e), u), { e, u }, pic);
  }, ({ e, u }) => sq(F(sum(boxFaces(e, e, e))), u)),
  type('b-box-ends', 5, (r) => {
    const u = unitOf(r);
    const [l, w, h] = [int(r, 3, 10), int(r, 2, 6), int(r, 2, 6)];
    return Q('What is the total area of the top and bottom faces of this box?', sq(F(2 * l * w), u), { l, w, u },
      box(Math.max(l, 4), Math.max(w, 3), h, `${l} ${u}`, `${w} ${u}`, `${h} ${u}`));
  }, ({ l, w, u }) => sq(F(strips(10 * l, w).n * 2), u)),
  type('b-box-sa', 5, (r) => {
    const u = unitOf(r);
    const [l, w, h] = [int(r, 2, 6), int(r, 1, 4), int(r, 1, 4)];
    if (l === w && w === h) return null;
    return Q('What is the surface area of this box?', sq(F(2 * (l * w + l * h + w * h)), u), { l, w, h, u },
      box(l + 1, w + 1, h + 1, `${l} ${u}`, `${w} ${u}`, `${h} ${u}`));
  }, ({ l, w, h, u }) => sq(F(sum(boxFaces(l, w, h))), u)),
  type('b-net-sa', 5, (r) => {
    const u = unitOf(r);
    const [l, w, h] = [int(r, 2, 6), int(r, 2, 4), int(r, 2, 4)];
    const cube = r() < 0.2;
    const pic = cube ? boxNet(l, l, l, u, { cube }) : boxNet(l, w, h, u);
    return Q(cube ? 'This net of 6 squares folds into a cube. What is its surface area?' : 'This net folds into a box. What is the surface area of the box?',
      sq(F(pic.areaCheck), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
];

// =====================================================================
// Intermediate
// =====================================================================
const R = [
  // ---- 0 Area on a Grid ----
  type('r-grid-count', 0, (r) => {
    const w = int(r, 5, 40);
    const h = int(r, 2, 15);
    return Q(`A shape on a grid covers ${w} whole squares and ${h} half squares. What is its area?`, sq(F(2 * w + h, 2), 'units'), { w, h });
  }, ({ w, h }) => sq(add(F(w), mul(F(h), F(1, 2))), 'units')),
  type('r-grid-halves', 0, (r) =>
    gridQ(gridCols(r, { wide: [4, 8], tall: [1, 5], caps: [2, 6] }), 'What is the area of this shape?'), gridCheck),
  type('r-grid-ell', 0, (r) => {
    const w1 = int(r, 5, 9);
    const w2 = int(r, 2, w1 - 2);
    const h1 = int(r, 2, 3);
    const h2 = int(r, 2, 4);
    return gridQ(Array.from({ length: w1 }, (_, i) => [i < w2 ? h1 + h2 : h1, '']), 'Decompose and add: what is the area of this shape?');
  }, gridCheck),
  type('r-grid-surround', 0, (r) => surroundGen(r, int(r, 5, 8), int(r, 4, 6), 2), ({ pts }) => sq(shoelace(pts), 'units')),
  type('r-grid-corners', 0, (r) => {
    const W = int(r, 6, 10);
    const H = int(r, 5, 8);
    const a = int(r, 1, 4);
    const b = int(r, 1, 4);
    if (a === b) return null;
    return Q(`${an(W)} ${W} by ${H} box has 4 corner triangles cut off: two are ${a} ${a === 1 ? 'unit' : 'units'}² each and two are ${b} ${b === 1 ? 'unit' : 'units'}² each. What is the area of the shape?`,
      sq(F(W * H - 2 * a - 2 * b), 'units'), { W, H, a, b });
  }, ({ W, H, a, b }) => sq(F([a, a, b, b].reduce((left, c) => left - c, W * H)), 'units')),

  // ---- 1 Area of a Parallelogram ----
  type('r-para', 1, (r) => {
    const u = unitOf(r);
    const b = int(r, 5, 25);
    const h = int(r, 3, 20);
    return Q('What is the area of this parallelogram?', sq(F(b * h), u), { b, h, u }, fig(para, b, h, `${b} ${u}`, `${h} ${u}`));
  }, ({ b, h, u }) => sq(strips(10 * b, h), u)),
  type('r-para-slant', 1, (r) => {
    const u = unitOf(r);
    const b = int(r, 6, 20);
    const h = int(r, 3, 15);
    const slant = h + int(r, 1, 4);
    return Q('What is the area of this parallelogram?', sq(F(b * h), u), { b, h, u },
      fig(para, b, h, `${b} ${u}`, `${h} ${u}`, { ls: `${slant} ${u}` }));
  }, ({ b, h, u }) => sq(strips(10 * b, h), u)),
  type('r-para-height', 1, (r) => {
    const u = unitOf(r);
    const b = int(r, 4, 15);
    const h = int(r, 3, 15);
    return Q(`A parallelogram has an area of ${b * h} ${u}² and a base of ${b} ${u}. What is its height?`, num(F(h), u), { a: b * h, b, u },
      fig(para, b, h, `${b} ${u}`, '?'));
  }, ({ a, b, u }) => num(F(fit(a, b)), u)),
  type('r-para-base', 1, (r) => {
    const u = unitOf(r);
    const b = int(r, 4, 20);
    const h = int(r, 3, 12);
    return Q(`A parallelogram has an area of ${b * h} ${u}² and a height of ${h} ${u}. What is its base?`, num(F(b), u), { a: b * h, h, u },
      fig(para, b, h, '?', `${h} ${u}`));
  }, ({ a, h, u }) => num(F(fit(a, h)), u)),
  type('r-para-spaces', 1, (r) => {
    const [one, many] = pick(r, [['parking space', 'spaces'], ['garden plot', 'plots'], ['floor tile', 'tiles'], ['glass panel', 'panels']]);
    const b = int(r, 3, 12);
    const h = int(r, 4, 18);
    const k = int(r, 3, 8);
    return Q(`One ${one} is a parallelogram with a base of ${b} ft and a height of ${h} ft. What is the area of ${k} ${many}?`,
      sq(F(b * h * k), 'ft'), { b, h, k }, fig(para, b, h, `${b} ft`, `${h} ft`));
  }, ({ b, h, k }) => sq(strips(10 * b * k, h), 'ft')),

  // ---- 2 Area of Triangles ----
  type('r-tri', 2, (r) => {
    const u = unitOf(r);
    const b = int(r, 3, 20);
    const h = int(r, 3, 16);
    return Q('What is the area of this triangle?', sq(F(b * h, 2), u), { b, h, u }, fig(tri, b, h, `${b} ${u}`, `${h} ${u}`));
  }, ({ b, h, u }) => sq(mul(strips(10 * b, h), F(1, 2)), u)),
  type('r-tri-right', 2, (r) => {
    const u = unitOf(r);
    const [x, y, z] = pick(r, [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]]);
    const k = int(r, 1, x === 3 ? 6 : 2);
    const [b, h] = r() < 0.5 ? [x * k, y * k] : [y * k, x * k];
    return Q('What is the area of this right triangle?', sq(F(b * h, 2), u), { b, h, u },
      fig(tri, b, h, `${b} ${u}`, `${h} ${u}`, { right: true, lhyp: `${z * k} ${u}` }));
  }, ({ b, h, u }) => sq(shoelace([[0, 0], [b, 0], [0, h]]), u)),
  type('r-tri-height', 2, (r) => {
    const u = unitOf(r);
    const b = int(r, 4, 20);
    const h = int(r, 3, 15);
    if ((b * h) % 2) return null;
    return Q(`A triangle has an area of ${(b * h) / 2} ${u}² and a base of ${b} ${u}. What is its height?`, num(F(h), u), { a: (b * h) / 2, b, u },
      fig(tri, b, h, `${b} ${u}`, '?'));
  }, ({ a, b, u }) => num(F(fit(2 * a, b)), u)),
  type('r-tri-base', 2, (r) => {
    const u = unitOf(r);
    const b = int(r, 4, 20);
    const h = int(r, 3, 15);
    if ((b * h) % 2) return null;
    return Q(`A triangle has an area of ${(b * h) / 2} ${u}² and a height of ${h} ${u}. What is its base?`, num(F(b), u), { a: (b * h) / 2, h, u },
      fig(tri, b, h, '?', `${h} ${u}`));
  }, ({ a, h, u }) => num(F(fit(2 * a, h)), u)),
  type('r-tri-flags', 2, (r) => {
    const thing = pick(r, ['flags', 'banners', 'sails', 'signs']);
    const u = pick(r, ['in', 'cm']);
    const b = int(r, 4, 14);
    const h = int(r, 4, 18);
    const k = int(r, 3, 12);
    if ((b * h) % 2) return null;
    return Q(`You make ${k} triangle ${thing}. Each has a base of ${b} ${u} and a height of ${h} ${u}. How much cloth do you need in all?`,
      sq(F((b * h * k) / 2), u), { b, h, k, u });
  }, ({ b, h, k, u }) => sq(F(fit((b * h) / 2 * k, 1)), u)),

  // ---- 3 Composite Shapes ----
  type('r-comp-ell', 3, (r) => {
    const u = unitOf(r);
    const w1 = int(r, 8, 16);
    const w2 = int(r, 3, w1 - 3);
    const h1 = int(r, 3, 8);
    const h2 = int(r, 3, 8);
    const pic = ell(w1, h1, w2, h2, u);
    return Q('What is the area of this shape?', sq(F(w1 * h1 + w2 * h2), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('r-comp-notch', 3, (r) => {
    const u = unitOf(r);
    const W = int(r, 7, 15);
    const H = int(r, 6, 12);
    const a = int(r, 2, Math.floor(W / 2));
    const b = int(r, 2, Math.floor(H / 2));
    const pic = notch(W, H, a, b, u);
    return Q('A corner is cut out of this rectangle. What is the area of the shape that is left?', sq(F(W * H - a * b), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('r-comp-house', 3, (r) => {
    const u = unitOf(r);
    const w = int(r, 5, 14);
    const h = int(r, 4, 10);
    const t = int(r, 3, 8);
    const pic = house(w, h, t, u);
    return Q('A wall is a rectangle with a triangle on top. What is the area of the wall?', sq(F(2 * w * h + w * t, 2), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('r-comp-trap', 3, (r) => {
    const u = unitOf(r);
    const mid = int(r, 4, 10);
    const side = int(r, 2, 4);
    const h = int(r, 3, 8);
    const pic = trapezoid(mid + 2 * side, mid, h, u);
    return Q('Split this trapezoid into a rectangle and two matching triangles. What is its area?', sq(F((mid + side) * h), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('r-comp-cans', 3, (r) => {
    const W = int(r, 10, 30);
    const H = int(r, 8, 14);
    const w = int(r, 2, 5);
    const h = int(r, 3, 6);
    const c = pick(r, [25, 30, 40, 50]);
    const left = W * H - w * h;
    if (left % c === 0) return null;
    const n = Math.ceil(left / c);
    const pic = rectShape(W, H, { lw: `${W} ft`, lh: `${H} ft`, hole: { x: (W - w) * 0.7, y: (H - h) / 2, w, h, lw: `${w} ft`, lh: `${h} ft` } });
    return Q(`A wall has a window in it. One can of paint covers ${c} ft². How many cans do you need to paint the wall?`, num(F(n), cans(n)), { W, H, w, h, c }, pic);
  }, ({ W, H, w, h, c }) => { const n = fit(W * H - w * h, c); return num(F(n), cans(n)); }),

  // ---- 4 Polyhedra and Nets ----
  type('r-edges-named', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 3, 10)];
    return Q(`How many edges does ${n === 8 ? 'an' : 'a'} ${solidName(kind, n)} have?`, num(F(edges(kind, n)), 'edges'), { kind, n });
  }, ({ kind, n }) => num(F(drawnEdges(solid(kind, n))), 'edges')),
  type('r-vertices', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 3, 10)];
    const pic = solid(kind, n);
    return Q('How many vertices (corners) does this solid have?', num(F(corners(kind, n)), 'vertices'), { pic }, pic);
  }, ({ pic }) => num(F(drawnCorners(pic)), 'vertices')),
  type('r-net-edges', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 3, 8)];
    const pic = kind === 'prism' ? prismNet(n, int(r, 0, n - 1), int(r, 0, n - 1)) : pyramidNet(n);
    return Q('This net folds into a solid. How many edges does the solid have?', num(F(edges(kind, n)), 'edges'), { kind, n }, pic);
  }, ({ kind, n }) => num(F(drawnEdges(solid(kind, n))), 'edges')),
  type('r-net-count', 4, (r) => {
    const [kind, n] = [kindOf(r), pick(r, [3, 5, 6, 7, 8, 9, 10])];
    const k = int(r, 2, 6);
    const [what, each] = kind === 'prism' ? ['rectangles', n] : ['triangles', n === 3 ? 4 : n];
    return Q(`You cut out the nets for ${k} ${solidName(kind, n)}s. How many ${what} do you cut out?`, num(F(k * each), what), { kind, n, k });
  }, ({ kind, n, k }) => {
    const net = kind === 'prism' ? prismNet(n, 0, 0) : pyramidNet(n);
    const sides = kind === 'prism' ? 4 : 3;
    const count = net.s.filter(([pts], i) => pts.length === sides && !(kind === 'prism' ? i >= n : i === 0 && n !== 3)).length;
    return num(F(count * k), kind === 'prism' ? 'rectangles' : 'triangles');
  }),
  type('r-pyr-faces', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 5, 25)];
    return Q(`The base of a ${kind} has ${n} sides. How many faces does the ${kind} have?`, num(F(faces(kind, n)), 'faces'), { kind, n });
  }, ({ kind, n }) => num(F(eulerEdges(kind, n) - corners(kind, n) + 2), 'faces')),

  // ---- 5 Surface Area ----
  type('r-cube-sa', 5, (r) => {
    const u = unitOf(r);
    const e = int(r, 3, 20);
    return Q(`A cube has edges of ${e} ${u}. What is its surface area?`, sq(F(6 * e * e), u), { e, u }, box(3, 3, 3, `${e} ${u}`));
  }, ({ e, u }) => sq(F(sum(boxFaces(e, e, e))), u)),
  type('r-box-sa', 5, (r) => {
    const u = unitOf(r);
    const [l, w, h] = [int(r, 4, 12), int(r, 2, 8), int(r, 2, 8)];
    return Q('What is the surface area of this box?', sq(F(2 * (l * w + l * h + w * h)), u), { l, w, h, u },
      box(l, Math.max(w, l / 3), Math.max(h, l / 3), `${l} ${u}`, `${w} ${u}`, `${h} ${u}`));
  }, ({ l, w, h, u }) => sq(F(sum(boxFaces(l, w, h))), u)),
  type('r-net-sa', 5, (r) => {
    const u = unitOf(r);
    const [l, w, h] = [int(r, 3, 9), int(r, 2, 6), int(r, 2, 6)];
    const pic = boxNet(l, w, h, u);
    return Q('This net folds into a box. What is the surface area of the box?', sq(F(pic.areaCheck), u), { l, w, h, u }, pic);
  }, ({ l, w, h, u }) => sq(F(sum(boxFaces(l, w, h))), u)),
  type('r-pyr-sa', 5, (r) => {
    const u = unitOf(r);
    const a = int(r, 3, 10);
    const t = int(r, Math.ceil(a * 0.7), Math.floor(a * 1.5));
    const pic = squarePyramidNet(a, t, u);
    return Q('This net folds into a square pyramid. What is its surface area?', sq(F(a * a + 2 * a * t), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('r-wrap', 5, (r) => {
    const u = pick(r, ['in', 'cm']);
    const thing = pick(r, ['gift box', 'shoe box', 'tissue box', 'cereal box']);
    const [l, w, h] = [int(r, 5, 15), int(r, 3, 10), int(r, 2, 8)];
    return Q(`A ${thing} is ${l} ${u} by ${w} ${u} by ${h} ${u}. How much paper covers it exactly?`, sq(F(2 * (l * w + l * h + w * h)), u), { l, w, h, u });
  }, ({ l, w, h, u }) => sq(F(sum(boxFaces(l, w, h))), u)),
];

// =====================================================================
// Expert
// =====================================================================
const H = [
  // ---- 0 Area on a Grid ----
  type('h-grid-missing-halves', 0, (r) => {
    const w = int(r, 6, 40);
    const rest = int(r, 2, 12);
    return Q(`A shape has an area of ${w + rest} units². It covers ${w} whole squares, and the rest are half squares. How many half squares does it cover?`,
      num(F(2 * rest), 'half squares'), { area: w + rest, w });
  }, ({ area, w }) => num(F(fit(10 * (area - w), 5)), 'half squares')),
  type('h-grid-scale', 0, (r) => {
    const e = int(r, 2, 5);
    const u = unitOf(r);
    const cols = gridCols(r, { wide: [3, 6], tall: [1, 4] });
    const pic = columns(cols);
    const squares = pic.areaCheck; // counted in grid squares; the answer is in real units
    return Q(`Each grid square is ${e} ${u} by ${e} ${u}. What is the area of this shape?`, sq(F(squares * e * e), u), { pts: pic.s[0][0], e, u }, pic);
  }, ({ pts, e, u }) => sq(countSquares(pts.map(([x, y]) => [x * e, y * e])), u)),
  type('h-grid-decimal', 0, (r) => {
    const w = 10 * int(r, 2, 7) + 5; // tenths
    const h = int(r, 2, 6);
    return Q(`A rectangle on a 1 cm grid is ${s(w)} cm by ${h} cm. What is its area?`, sq(T(w * h), 'cm'), { w, h },
      poly([[[[0, 0], [w / 10, 0], [w / 10, h], [0, h]], 1]], { grid: true, check: (w * h) / 10 }));
  }, ({ w, h }) => sq(strips(w, h), 'cm')),
  type('h-grid-surround', 0, (r) => surroundGen(r, int(r, 7, 10), int(r, 5, 7), 3), ({ pts }) => sq(shoelace(pts), 'units')),
  type('h-grid-para-box', 0, (r) => {
    const W = int(r, 5, 10);
    const Hh = int(r, 3, 6);
    const off = int(r, 1, 3);
    const pic = paraInBox(W, Hh, off);
    return Q(`${CELL} What is the area of the parallelogram inside the dashed box?`, sq(F((W - off) * Hh), 'units'), { pts: pic.s[0][0] }, pic);
  }, ({ pts }) => sq(shoelace(pts), 'units')),
  type('h-grid-ell-box', 0, (r) => {
    const W = int(r, 7, 15);
    const Hh = int(r, 6, 12);
    const a = int(r, 2, W - 3);
    const b = int(r, 2, Hh - 3);
    return Q(`An L-shape fits in ${an(W).toLowerCase()} ${W} by ${Hh} box. The missing corner is ${a} by ${b}. What is the area of the L-shape?`,
      sq(F(W * Hh - a * b), 'units'), { W, Hh, a, b });
  }, ({ W, Hh, a, b }) => sq(F(W * (Hh - b) + (W - a) * b), 'units')),

  // ---- 1 Area of a Parallelogram ----
  type('h-para-decimal', 1, (r) => {
    const u = unitOf(r);
    const b = nz(r, 25, 155);
    const h = int(r, 3, 12);
    return Q('What is the area of this parallelogram?', sq(T(b * h), u), { b, h, u }, fig(para, b / 10, h, `${s(b)} ${u}`, `${h} ${u}`));
  }, ({ b, h, u }) => sq(strips(b, h), u)),
  type('h-para-mixed', 1, (r) => {
    const u = unitOf(r);
    const [n, d] = pick(r, [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4]]);
    const whole = int(r, 2, 9);
    const b = F(whole * d + n, d);
    const h = d * int(r, 1, 4) + (r() < 0.5 ? int(r, 0, d - 1) : 0);
    const area = mul(b, F(h));
    return Q(`A parallelogram has a base of ${toMixed(b)} ${u} and a height of ${h} ${u}. What is its area?`, mixedAns(area, `${u}²`), { n: b.n, d: b.d, h, u },
      fig(para, b.n / b.d, h, `${toMixed(b)} ${u}`, `${h} ${u}`));
  }, ({ n, d, h, u }) => mixedAns(F(fit(n * h, 1), d), `${u}²`)),
  type('h-para-missing', 1, (r) => {
    const u = unitOf(r);
    const k = 5 * nz(r, 5, 31); // tenths, ends in .5
    const other = 2 * int(r, 2, 7);
    const area = (k * other) / 10;
    const askBase = r() < 0.5;
    const [given, ask] = askBase ? ['height', 'base'] : ['base', 'height'];
    return Q(`A parallelogram has an area of ${area} ${u}² and a ${given} of ${other} ${u}. What is its ${ask}?`, num(T(k), u), { area, other, u },
      fig(para, askBase ? k / 10 : other, askBase ? other : k / 10, askBase ? '?' : `${other} ${u}`, askBase ? `${other} ${u}` : '?'));
  }, ({ area, other, u }) => num(T(fit(10 * area, other)), u)),
  type('h-para-other-height', 1, (r) => {
    const u = unitOf(r);
    const slant = pick(r, [5, 8, 10, 12, 15]);
    const h = int(r, 4, slant - 1);
    const b = int(r, slant + 1, 30);
    if ((b * h) % slant) return null;
    return Q(`This parallelogram has a base of ${b} ${u} and a height of ${h} ${u}. Its slanted side is ${slant} ${u}. If the slanted side is used as the base, what is the matching height?`,
      num(F((b * h) / slant), u), { b, h, slant, u }, fig(para, b, h, `${b} ${u}`, `${h} ${u}`, { ls: `${slant} ${u}` }));
  }, ({ b, h, slant, u }) => num(F(fit(b * h, slant)), u)),
  type('h-para-taller', 1, (r) => {
    const u = unitOf(r);
    const b1 = int(r, 6, 20);
    const b2 = int(r, 3, b1 - 1);
    const area = (b1 * b2) / gcd(b1, b2) * int(r, 1, 3);
    if (area > 300) return null;
    return Q(`Two parallelograms both have an area of ${area} ${u}². One has a base of ${b1} ${u}, the other a base of ${b2} ${u}. How much taller is the second one?`,
      num(F(area / b2 - area / b1), u), { area, b1, b2, u });
  }, ({ area, b1, b2, u }) => num(F(fit(area, b2) - fit(area, b1)), u)),
  type('h-para-scale', 1, (r) => {
    const u = unitOf(r);
    const a = int(r, 6, 40);
    const [x, y] = [int(r, 2, 5), int(r, 1, 4)];
    const height = y === 1 ? 'the height stays the same' : `the height is multiplied by ${y}`;
    return Q(`A parallelogram has an area of ${a} ${u}². Its base is multiplied by ${x} and ${height}. What is the new area?`, sq(F(a * x * y), u), { a, x, y, u });
  }, ({ a, x, y, u }) => sq(strips(10 * fit(a * x, 1), y), u)),

  // ---- 2 Area of Triangles ----
  type('h-tri-decimal', 2, (r) => {
    const u = unitOf(r);
    const b = nz(r, 25, 155);
    const h = 2 * int(r, 2, 8);
    return Q('What is the area of this triangle?', sq(T((b * h) / 2), u), { b, h, u }, fig(tri, b / 10, h, `${s(b)} ${u}`, `${h} ${u}`));
  }, ({ b, h, u }) => sq(mul(strips(b, h), F(1, 2)), u)),
  type('h-tri-mixed', 2, (r) => {
    const u = unitOf(r);
    const mixed = () => {
      const d = pick(r, [2, 3, 4]);
      return F(int(r, 1, 6) * d + int(r, 1, d - 1), d);
    };
    const b = mixed();
    const h = mixed();
    const area = mul(mul(b, h), F(1, 2));
    return Q(`A triangle has a base of ${toMixed(b)} ${u} and a height of ${toMixed(h)} ${u}. What is its area? Answer as a fraction or mixed number.`,
      mixedAns(area, `${u}²`), { b: [b.n, b.d], h: [h.n, h.d], u }, fig(tri, b.n / b.d, h.n / h.d, `${toMixed(b)} ${u}`, `${toMixed(h)} ${u}`));
  }, ({ b, h, u }) => mixedAns(F(b[0] * h[0], b[1] * h[1] * 2), `${u}²`)),
  type('h-tri-times', 2, (r) => {
    const u = unitOf(r);
    const b = int(r, 2, 12);
    const k = int(r, 2, 5);
    const area = (b * b * k) / 2;
    if (!Number.isInteger(area)) return null;
    const [askText, v] = r() < 0.5 ? ['What is its base?', b] : ['What is its height?', b * k];
    return Q(`A triangle has an area of ${area} ${u}². Its height is ${k} times its base. ${askText}`, num(F(v), u), { area, k, h: askText.includes('height'), u });
  }, ({ area, k, h, u }) => {
    let b = 1;
    while (b * (b * k) !== 2 * area) b++; // try each base until it fits
    return num(F(h ? b * k : b), u);
  }),
  type('h-tri-shared', 2, (r) => {
    const u = unitOf(r);
    const b = 2 * int(r, 6, 10);
    const h1 = int(r, 4, 9);
    const h2 = int(r, 5, 10);
    if (h1 === h2) return null;
    const pic = poly([[[[0, 0], [b, 0], [b * 0.4, h1]], 1], [[[0, 0], [b, 0], [b * 0.6, -h2]], 2]], {
      dash: [[[b * 0.4, h1], [b * 0.4, 0]], [[b * 0.6, -h2], [b * 0.6, 0]]], check: (b * (h1 + h2)) / 2,
      lab: [[b * 0.2, 0, `${b} ${u}`, 't'], [b * 0.4, h1 / 2, `${h1} ${u}`, 'r'], [b * 0.6, -h2 / 2, `${h2} ${u}`, 'r']],
    });
    return Q('Two triangles share a base. What is their total area?', sq(F((b * (h1 + h2)) / 2), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('h-tri-long-side', 2, (r) => {
    const u = unitOf(r);
    const k = int(r, 2, 20);
    const [a, b, c] = [3 * k, 4 * k, 5 * k];
    const foot = (a * a) / c;
    const height = (a * b) / c;
    const pic = poly([[[[0, 0], [c, 0], [foot, height]], 1]], {
      dash: [[[foot, height], [foot, 0]]], ra: [[foot, 0, 1, 1]],
      lab: [[c / 2, 0, `${c} ${u}`, 'b'], [foot / 2, height / 2, `${a} ${u}`, 'l'], [(foot + c) / 2, height / 2, `${b} ${u}`, 'r'], [foot, height * 0.4, '?', 'r']],
    });
    return Q(`This is a right triangle with sides ${a} ${u}, ${b} ${u} and ${c} ${u}. What is the height to the ${c} ${u} side?`, num(F(12 * k, 5), u), { a, b, c, u }, pic);
  }, ({ a, b, c, u }) => num(T(fit(10 * a * b, c)), u)),

  // ---- 3 Composite Shapes ----
  type('h-comp-tri-cut', 3, (r) => {
    const u = unitOf(r);
    const W = int(r, 8, 16);
    const Hh = int(r, 5, 10);
    const b = int(r, 3, W - 3);
    const t = int(r, 3, Hh - 1);
    const pic = cutTri(W, Hh, b, t, u);
    return Q('A triangle is cut out of this rectangle. What area is left?', sq(F(2 * W * Hh - b * t, 2), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('h-comp-path', 3, (r) => {
    const thing = pick(r, ['garden', 'pool', 'lawn', 'playground']);
    const W = int(r, 10, 30);
    const Hh = int(r, Math.ceil(W * 0.5), W - 2);
    const p = int(r, 1, 2);
    const pic = poly([[[[0, 0], [W, 0], [W, Hh], [0, Hh]], 2], [[[p, p], [W - p, p], [W - p, Hh - p], [p, Hh - p]], 9]], {
      lab: [[W / 2, 0, `${W} m`, 'b'], [0, Hh / 2, `${Hh} m`, 'l'], [W / 2, Hh / 2, `path is ${p} m wide`, 'c']], check: W * Hh - (W - 2 * p) * (Hh - 2 * p),
    });
    return Q(`A ${thing} is ${W} m by ${Hh} m. A path ${p} m wide runs along the inside of all 4 edges. What is the area of the path?`,
      sq(F(W * Hh - (W - 2 * p) * (Hh - 2 * p)), 'm'), { W, Hh, p }, pic);
  }, ({ W, Hh, p }) => sq(F(2 * W * p + 2 * (Hh - 2 * p) * p), 'm')),
  type('h-comp-plus', 3, (r) => {
    const u = unitOf(r);
    const e = 5 * int(r, 3, 24); // tenths
    return Q(`A plus sign is made of 5 matching squares. Each side of a square is ${s(e)} ${u}. What is its area?`, num(F(5 * e * e, 100), `${u}²`), { e, u }, plus(e, u));
  }, ({ e, u }) => num(add(add(mul(T(e), T(e)), mul(T(e), T(e))), mul(F(3), mul(T(e), T(e)))), `${u}²`)),
  type('h-comp-trap', 3, (r) => {
    const u = unitOf(r);
    const top = int(r, 4, 12);
    const bottom = top + int(r, 3, 9);
    const h = int(r, 3, 10);
    const pic = trapezoid(bottom, top, h, u);
    return Q('This trapezoid has two parallel sides. What is its area?', sq(F((top + bottom) * h, 2), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('h-comp-stage', 3, (r) => {
    const u = unitOf(r);
    const L = int(r, 8, 16);
    const W = int(r, 4, 9);
    const t = int(r, 3, 6);
    const pic = stage(L, W, t, u);
    return Q('A stage is a rectangle with a matching triangle on each short end. What is its area?', sq(F(L * W + W * t), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('h-comp-back', 3, (r) => {
    const u = unitOf(r);
    const w = int(r, 5, 15);
    const h = int(r, 4, 12);
    const t = int(r, 2, 10);
    if ((w * t) % 2) return null;
    const area = w * h + (w * t) / 2;
    return Q(`A house shape is a rectangle ${w} ${u} wide with a triangle roof of the same width. The rectangle is ${h} ${u} tall. The total area is ${area} ${u}². How tall is the roof?`,
      num(F(t), u), { w, h, area, u });
  }, ({ w, h, area, u }) => num(F(fit(2 * (area - w * h), w)), u)),

  // ---- 4 Polyhedra and Nets ----
  type('h-pair', 4, (r) => {
    const n = int(r, 4, 25);
    const prism = r() < 0.5;
    const [has, asks] = prism ? ['prism', 'pyramid'] : ['pyramid', 'prism'];
    return Q(`A prism and a pyramid have the same base. The ${has} has ${faces(has, n)} faces. How many faces does the ${asks} have?`,
      num(F(faces(asks, n)), 'faces'), { f: faces(has, n), prism });
  }, ({ f, prism }) => num(F(prism ? f - 1 : f + 1), 'faces')),
  type('h-edges-to-faces', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 5, 25)];
    return Q(`A ${kind} has ${edges(kind, n)} edges. How many faces does it have?`, num(F(faces(kind, n)), 'faces'), { kind, e: edges(kind, n) });
  }, ({ kind, e }) => { const n = fit(e, kind === 'prism' ? 3 : 2); return num(F(kind === 'prism' ? n + 2 : n + 1), 'faces'); }),
  type('h-vertices-to-edges', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 5, 25)];
    return Q(`A ${kind} has ${corners(kind, n)} vertices. How many edges does it have?`, num(F(edges(kind, n)), 'edges'), { kind, v: corners(kind, n) });
  }, ({ kind, v }) => { const n = kind === 'prism' ? fit(v, 2) : v - 1; return num(F(kind === 'prism' ? n + n + n : n + n), 'edges'); }),
  type('h-total-parts', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 3, 10)];
    return Q('Add the number of faces, edges and vertices of this solid. What is the total?', num(F(faces(kind, n) + edges(kind, n) + corners(kind, n))),
      { kind, n }, solid(kind, n));
  }, ({ kind, n }) => {
    const pic = solid(kind, n);
    const [e, v] = [drawnEdges(pic), drawnCorners(pic)];
    return num(F(e + v + (e - v + 2)));
  }),
  type('h-straws', 4, (r) => {
    const [kind, n] = [kindOf(r), int(r, 3, 8)];
    const k = int(r, 2, 5);
    const len = int(r, 3, 12);
    return Q(`You build ${k} ${solidName(kind, n)}s with straws. Every edge is a ${len} cm straw. How many centimeters of straw do you use in all?`,
      num(F(k * len * edges(kind, n)), 'cm'), { kind, n, k, len }, solid(kind, n));
  }, ({ kind, n, k, len }) => num(F(fit(drawnEdges(solid(kind, n)) * k * len, 1)), 'cm')),

  // ---- 5 Surface Area ----
  type('h-cube-edge', 5, (r) => {
    const u = unitOf(r);
    const e = int(r, 2, 20);
    return Q(`A cube has a surface area of ${big(6 * e * e)} ${u}². How long is each edge?`, num(F(e), u), { a: 6 * e * e, u }, box(3, 3, 3, '?'));
  }, ({ a, u }) => {
    let e = 1;
    while (sum(boxFaces(e, e, e)) !== a) e++;
    return num(F(e), u);
  }),
  type('h-box-decimal', 5, (r) => {
    const u = unitOf(r);
    const l = 2 * int(r, 3, 9);
    const w = int(r, 2, 8);
    const h = 10 * int(r, 1, 6) + 5; // tenths
    return Q('What is the surface area of this box?', sq(F(2 * (10 * l * w + l * h + w * h), 10), u), { l, w, h, u },
      box(l, Math.max(w, l / 3), Math.max(h / 10, l / 3), `${l} ${u}`, `${w} ${u}`, `${s(h)} ${u}`));
  }, ({ l, w, h, u }) => sq(F(sum(boxFaces(10 * l, 10 * w, h)), 100), u)),
  type('h-no-lid', 5, (r) => {
    const u = pick(r, ['in', 'cm']);
    const [l, w, h] = [int(r, 5, 15), int(r, 3, 10), int(r, 2, 8)];
    return Q(`A box with NO lid is ${l} ${u} long, ${w} ${u} wide and ${h} ${u} tall. What is its surface area?`, sq(F(l * w + 2 * l * h + 2 * w * h), u), { l, w, h, u },
      box(l, Math.max(w, l / 3), Math.max(h, l / 3), `${l} ${u}`, `${w} ${u}`, `${h} ${u}`));
  }, ({ l, w, h, u }) => sq(F(sum(boxFaces(l, w, h).slice(1))), u)),
  type('h-wedge', 5, (r) => {
    const u = unitOf(r);
    const [a, b, c] = pick(r, [[3, 4, 5], [4, 3, 5], [6, 8, 10], [8, 6, 10], [5, 12, 13]]);
    const len = int(r, 5, 9);
    const pic = wedgeNet(a, b, c, len, u);
    return Q('This net folds into a triangular prism. What is its surface area?', sq(F(a * b + (a + b + c) * len), u), { pic, u }, pic);
  }, ({ pic, u }) => sq(picArea(pic), u)),
  type('h-paint-cube', 5, (r) => {
    const e = int(r, 3, 12);
    const c = pick(r, [20, 30, 40, 50, 75]);
    const area = 5 * e * e;
    if (area % c === 0 || area < c) return null; // at least 2 cans
    const n = Math.ceil(area / c);
    return Q(`You paint ${an(e).toLowerCase()} ${e} ft cube on every face except the bottom. One can covers ${c} ft². How many cans do you need?`, num(F(n), cans(n)), { e, c }, box(3, 3, 3, `${e} ft`));
  }, ({ e, c }) => { const n = fit(sum(boxFaces(e, e, e).slice(1)), c); return num(F(n), cans(n)); }),
  type('h-paper-left', 5, (r) => {
    const [l, w, h] = [int(r, 6, 12), int(r, 4, 9), int(r, 2, 6)];
    const sa = 2 * (l * w + l * h + w * h);
    const pw = int(r, 15, 30);
    const ph = Math.ceil(sa / pw) + int(r, 1, 8);
    return Q(`A gift box is ${l} in by ${w} in by ${h} in. Your wrapping paper is ${pw} in by ${ph} in. How much paper is left after covering the box exactly?`,
      sq(F(pw * ph - sa), 'in'), { l, w, h, pw, ph });
  }, ({ l, w, h, pw, ph }) => sq(F(boxFaces(l, w, h).reduce((left, a) => left - a, pw * ph)), 'in')),
];

function gcd(a, b) { return b ? gcd(b, a % b) : a; }

export const TYPES = { b: B, r: R, h: H };
