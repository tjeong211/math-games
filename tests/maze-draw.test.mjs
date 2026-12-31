// maze/js/draw.js: the student's maze picture (pure SVG string, no DOM).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newPlayer, view, step, mazeOf, openDirs, SHAPES } from '../maze/js/engine.js';
import { mazeSvg, mazeParts, S } from '../maze/js/draw.js';

// Wall segments of a <path class="..."> as "x1,y1,x2,y2" strings (M x y H x / M x y V y).
function segments(svg, cls) {
  const d = new RegExp(`<path class="${cls}" d="([^"]*)"`).exec(svg)?.[1] ?? '';
  const out = [];
  for (const m of d.matchAll(/M(-?[\d.]+) (-?[\d.]+)([HV])(-?[\d.]+)/g)) {
    const [x, y, k, v] = [+m[1], +m[2], m[3], +m[4]];
    out.push(k === 'H' ? [x, y, v, y] : [x, y, x, v]);
  }
  return out;
}
// The two cells either side of a wall segment (-1 when off the grid).
function sides(v, [x1, y1, x2, y2]) {
  const cell = (cx, cy) => (cx < 0 || cy < 0 || cx >= v.w || cy >= v.h ? -1 : cy * v.w + cx);
  if (y1 === y2) { const cx = Math.min(x1, x2) / S, cy = y1 / S; return [cell(cx, cy - 1), cell(cx, cy)] }
  const cx = x1 / S, cy = Math.min(y1, y2) / S;
  return [cell(cx - 1, cy), cell(cx, cy)];
}
const inside = (v, c) => c >= 0 && v.mask[c] === '1';
// What the host stores: Firestore turns the cells' keys into strings.
const stored = (v) => JSON.parse(JSON.stringify(v));

// A player who has walked a few steps, so some cells are walked and most are fog.
function walkedState(seed) {
  let s = newPlayer(seed);
  for (let i = 0; i < 4; i++) {
    const dirs = openDirs(mazeOf(s), s.cell);
    s = step(s, { dir: dirs[i % dirs.length], right: true }).state;
  }
  return s;
}

test('outline always drawn, inner walls only next to walked cells', () => {
  for (const seed of [1, 7, 42, 99]) {
    const v = stored(view(walkedState(seed)));
    const svg = mazeSvg(v);
    const walked = new Set(Object.keys(v.cells).map(Number));
    assert.ok(walked.size >= 2 && walked.size < [...v.mask].filter((c) => c === '1').length);
    // Outline: every edge between an inside cell and the outside, fog or not.
    const edge = segments(svg, 'edge').map((s) => sides(v, s));
    let want = 0;
    for (let c = 0; c < v.mask.length; c++) {
      if (!inside(v, c)) continue;
      const x = c % v.w, y = Math.floor(c / v.w);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= v.w || ny >= v.h || v.mask[ny * v.w + nx] !== '1') want++;
      }
    }
    assert.equal(edge.length, want, 'one outline segment per outside edge');
    for (const [a, b] of edge) assert.notEqual(inside(v, a), inside(v, b));
    // Inner walls: between two inside cells, at least one walked, and closed on the walked side.
    const walls = segments(svg, 'wall').map((s) => sides(v, s));
    assert.ok(walls.length > 0);
    for (const [a, b] of walls) {
      assert.ok(inside(v, a) && inside(v, b), 'inner wall between two inside cells');
      assert.ok(walked.has(a) || walked.has(b), `wall between unwalked cells ${a} and ${b}`);
    }
    const key = (a, b) => `${Math.min(a, b)}-${Math.max(a, b)}`;
    assert.equal(new Set(walls.map(([a, b]) => key(a, b))).size, walls.length, 'each wall once');
  }
});

test('walls match the walked cells’ openings', () => {
  const v = stored(view(walkedState(5)));
  const walls = new Set(segments(mazeSvg(v), 'wall').map((s) => sides(v, s)).map(([a, b]) => `${a}-${b}`));
  const BIT = { U: 1, R: 2, D: 4, L: 8 };
  for (const [c, bits] of Object.entries(v.cells).map(([c, b]) => [+c, b])) {
    const x = c % v.w;
    const right = c + 1, down = c + v.w;
    if (x + 1 < v.w && inside(v, right)) assert.equal(walls.has(`${c}-${right}`), !(bits & BIT.R));
    if (down < v.mask.length && inside(v, down)) assert.equal(walls.has(`${c}-${down}`), !(bits & BIT.D));
  }
});

test('exit flag, explorer and fog are drawn; no script; every shape works', () => {
  for (const [i, shape] of SHAPES.entries()) {
    const s = newPlayer(1000 + i);
    const v = stored(view({ ...s, shape }));
    const svg = mazeSvg({ ...v, shape }, { id: 't' });
    const at = (c) => `translate(${(c % v.w) * S + S / 2} ${Math.floor(c / v.w) * S + S / 2})`;
    assert.match(svg, /^<svg [^>]*viewBox="[-\d. ]+"/);
    assert.ok(svg.includes(`class="exit" transform="${at(v.exit)}"`), 'exit flag at the exit');
    assert.ok(svg.includes(`class="tok" transform="${at(v.cell)}"`), 'explorer where the student is');
    assert.match(svg, /class="fog"/);
    assert.match(svg, /id="t-fog"/);
    assert.doesNotMatch(svg, /<script|on\w+=|javascript:/i);
  }
});

test('the explorer can be drawn elsewhere, with a picked way; parts share one viewBox', () => {
  const v = stored(view(walkedState(3)));
  const other = Number(Object.keys(v.cells).find((c) => +c !== v.cell));
  const p = mazeParts(v, { at: other, pick: v.open[0] });
  assert.ok(p.token.includes(`translate(${(other % v.w) * S + S / 2} ${Math.floor(other / v.w) * S + S / 2})`));
  assert.match(p.token, /class="pick"/);
  assert.equal(mazeSvg(v).includes(p.viewBox), true);
  assert.doesNotMatch(p.board, /class="tok"/);
});

test('bad input draws nothing harmful', () => {
  assert.equal(mazeSvg(null), '');
  const v = stored(view(newPlayer(9)));
  const svg = mazeSvg({ ...v, cells: { ...v.cells, '<b>': 3, 9999: '"/><script>' } });
  assert.doesNotMatch(svg, /<script|<b>/);
});
