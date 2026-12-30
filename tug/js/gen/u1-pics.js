// Pictures only Unit 1 needs: shapes on a grid, solids and nets. Built with util.js poly().
import { poly } from './util.js';

const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const TURN = 2 * Math.PI;

// Columns of whole squares on a grid; some have a half square on top.
// cols: [height, cap] with cap '' (none), 'R' (rises to the right) or 'L' (rises to the left).
export function columns(cols) {
  const pts = [[0, 0], [cols.length, 0]];
  for (let i = cols.length - 1; i >= 0; i--) {
    const [h, cap] = cols[i];
    for (const q of [[i + 1, h + (cap === 'R' ? 1 : 0)], [i, h + (cap === 'L' ? 1 : 0)]]) {
      const last = pts.at(-1);
      if (last[0] !== q[0] || last[1] !== q[1]) pts.push(q);
    }
  }
  const area = cols.reduce((a, [h, cap]) => a + h + (cap ? 0.5 : 0), 0);
  return poly([[pts, 1]], { grid: true, check: area });
}

// A W by H dashed box with a triangle (legs a along the box, b up the side) cut off each corner.
// corners: [bottom left, bottom right, top right, top left], each [a, b].
export function cornerBox(W, H, corners) {
  const [[a1, b1], [a2, b2], [a3, b3], [a4, b4]] = corners;
  const pts = [[a1, 0], [W - a2, 0], [W, b2], [W, H - b3], [W - a3, H], [a4, H], [0, H - b4], [0, b1]];
  const cut = corners.reduce((s, [a, b]) => s + (a * b) / 2, 0);
  return poly([[pts, 1]], { closedDash: [rect(0, 0, W, H)], grid: true, check: W * H - cut });
}

// Parallelogram inside a W by H dashed box; the two triangles outside it are off by H.
export const paraInBox = (W, H, off) =>
  poly([[[[0, 0], [W - off, 0], [W, H], [off, H]], 1]], { closedDash: [rect(0, 0, W, H)], grid: true, check: (W - off) * H });

// ---------- solids, seen from the front and a little above ----------
const DEPTH = 0.45;
const ring = (n, R, off) => Array.from({ length: n }, (_, i) => [R * Math.cos(off + (TURN * i) / n), R * Math.sin(off + (TURN * i) / n)]);
// How much face i (of a prism: slope 0) turns toward the viewer.
const facing = (n, off, i, slope) => slope - Math.sin(off + (TURN * (i + 0.5)) / n);
// The turn that keeps every side face away from edge-on and no back edge hidden right behind a front edge.
function bestTurn(n, slope) {
  let best = 0;
  let score = -1;
  for (let deg = 0; deg < 360 / n; deg += 0.5) {
    const off = -Math.PI / 2 + (deg * Math.PI) / 180;
    const xs = Array.from({ length: n }, (_, i) => Math.cos(off + (TURN * i) / n)).sort((a, b) => a - b);
    const apart = Math.min(...xs.slice(1).map((x, i) => x - xs[i])); // between upright edges, left to right
    const worst = Math.min(apart, ...Array.from({ length: n }, (_, i) => Math.abs(facing(n, off, i, slope))));
    if (worst > score) [best, score] = [off, worst];
  }
  return best;
}

export function solid(kind, n) {
  const [R, H] = [1.3, kind === 'prism' ? 2 : 2.8];
  const slope = kind === 'prism' ? 0 : (DEPTH * R * Math.cos(Math.PI / n)) / H;
  const off = bestTurn(n, slope);
  const low = ring(n, R, off).map(([x, y]) => [x, DEPTH * y]);
  const high = low.map(([x, y]) => [x, y + H]);
  const seen = low.map((_, i) => facing(n, off, i, slope) > 0);
  const shapes = [];
  const dash = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const upright = [low[i], kind === 'prism' ? high[i] : [0, H]];
    if (seen[i]) shapes.push([kind === 'prism' ? [low[i], low[j], high[j], high[i]] : [low[i], low[j], [0, H]], 1 + 2 * (shapes.length % 2)]);
    else dash.push([low[i], low[j]]);
    if (!seen[i] && !seen[(i + n - 1) % n]) dash.push(upright);
  }
  if (kind === 'prism') shapes.push([high, 2]);
  return poly(shapes, { dash });
}

// ---------- nets ----------
// Regular n-gon with one side from (x, y) to (x + 1, y), above it (up = 1) or below (up = -1).
function onSide(n, x, y, up) {
  const R = 0.5 / Math.sin(Math.PI / n);
  const a = 0.5 / Math.tan(Math.PI / n);
  return ring(n, R, -Math.PI / 2 - Math.PI / n).map(([px, py]) => [x + 0.5 + px, y + up * (a + py)]);
}

// Base in the middle, a triangle on every side.
export function pyramidNet(n) {
  const base = onSide(n, -0.5, -0.5 / Math.tan(Math.PI / n), 1);
  const faces = base.map((p, i) => {
    const q = base[(i + 1) % n];
    const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const len = Math.hypot(m[0], m[1]);
    return [[p, q, [m[0] * (1 + 1.2 / len), m[1] * (1 + 1.2 / len)]], 1];
  });
  return poly([[base, 2], ...faces]);
}

// n rectangles side by side; one base above rectangle i, the other below rectangle j.
export function prismNet(n, i, j) {
  const h = 1.7;
  const sides = Array.from({ length: n }, (_, k) => [rect(k, 0, 1, h), 1]);
  return poly([...sides, [onSide(n, i, h, 1), 2], [onSide(n, j, 0, -1), 2]]);
}

// Cross-shaped net of a box. unit is written after each length.
export function boxNet(l, w, h, unit, { cube = false } = {}) {
  const shapes = [
    [rect(0, 0, w, h), 1], [rect(w, 0, l, h), 2], [rect(w + l, 0, w, h), 1], [rect(2 * w + l, 0, l, h), 2],
    [rect(w, h, l, w), 1], [rect(w, -w, l, w), 1],
  ];
  const lab = cube ? [[w + l / 2, h + w, `${l} ${unit}`, 't']]
    : [[0, h / 2, `${h} ${unit}`, 'l'], [w + l / 2, h + w, `${l} ${unit}`, 't'], [w, h + w / 2, `${w} ${unit}`, 'l']];
  return poly(shapes, { lab, check: 2 * (l * w + l * h + w * h) });
}

// Square pyramid: a square of side s and four triangles of height t.
export function squarePyramidNet(s, t, unit) {
  const m = s / 2;
  const shapes = [
    [rect(0, 0, s, s), 2],
    [[[0, 0], [s, 0], [m, -t]], 1], [[[s, 0], [s, s], [s + t, m]], 1],
    [[[s, s], [0, s], [m, s + t]], 1], [[[0, s], [0, 0], [-t, m]], 1],
  ];
  return poly(shapes, {
    dash: [[[m, 0], [m, -t]]], ra: [[m, 0, 1, -1]],
    lab: [[m, s, `${s} ${unit}`, 'b'], [m, -t / 2, `${t} ${unit}`, 'r']],
    check: s * s + 2 * s * t,
  });
}

// Triangular prism with right-triangle bases (legs a and b, long side c), length len.
export function wedgeNet(a, b, c, len, unit) {
  const shapes = [
    [rect(0, 0, a, len), 1], [rect(a, 0, b, len), 2], [rect(a + b, 0, c, len), 1],
    [[[a, len], [a + b, len], [a, len + a]], 2], [[[a, 0], [a + b, 0], [a, -a]], 2],
  ];
  return poly(shapes, {
    ra: [[a, len, 1, 1], [a, 0, 1, -1]],
    lab: [[a / 2, 0, `${a} ${unit}`, 'b'], [a + b / 2, len / 2, `${b} ${unit}`, 'c'], [a + b + c / 2, 0, `${c} ${unit}`, 'b'], [0, len / 2, `${len} ${unit}`, 'l']],
    check: a * b + (a + b + c) * len,
  });
}
