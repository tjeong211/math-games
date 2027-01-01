import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  makeMaze, newPlayer, step, view, mazeOf, openDirs, cellKind, neighbor, hasSeen, targetFor, starsFor, SHAPES, BIT, MAX_LEVEL,
} from '../maze/js/engine.js';

const LEVELS = [1, 2, 3, 4, 5];
const BACK = { U: 'D', D: 'U', L: 'R', R: 'L' };
const cellsOf = (m) => [...m.mask].flatMap((c, i) => (c === '1' ? [i] : []));
const rows = (m) => Array.from({ length: m.h }, (_, y) => m.mask.slice(y * m.w, (y + 1) * m.w));
const runs = (row) => row.split(/0+/).filter(Boolean).map((s) => s.length);
const width = (row) => row.split('1').length - 1;

// Walls drawn as text, for checking shapes by eye: MAZE_SHOW=1 node --test tests/maze-engine.test.mjs
function ascii(m) {
  const g = Array.from({ length: m.h * 2 + 1 }, () => new Array(m.w * 4 + 1).fill(' '));
  for (const c of cellsOf(m)) {
    const x = (c % m.w) * 4;
    const y = Math.floor(c / m.w) * 2;
    for (const [dx, dy] of [[0, 0], [4, 0], [0, 2], [4, 2]]) g[y + dy][x + dx] = '+';
    if (!(m.open[c] & BIT.U)) g[y].splice(x + 1, 3, '-', '-', '-');
    if (!(m.open[c] & BIT.D)) g[y + 2].splice(x + 1, 3, '-', '-', '-');
    if (!(m.open[c] & BIT.L)) g[y + 1][x] = '|';
    if (!(m.open[c] & BIT.R)) g[y + 1][x + 4] = '|';
    if (c === m.start) g[y + 1][x + 2] = 'S';
    if (c === m.exit) g[y + 1][x + 2] = 'E';
  }
  return g.map((r) => r.join('').trimEnd()).join('\n');
}

// Breadth-first: the directions from a to b.
function route(m, a, b) {
  const way = new Map([[a, []]]);
  for (const [c, p] of way) {
    for (const d of openDirs(m, c)) if (!way.has(neighbor(m, c, d))) way.set(neighbor(m, c, d), [...p, d]);
  }
  return { way: way.get(b), reached: way.size };
}

// Follow one direction through the corridors, as step() does.
function walk(m, cell, d) {
  let c = neighbor(m, cell, d);
  while (cellKind(m, c) === 'corridor') {
    d = openDirs(m, c).find((x) => x !== BACK[d]);
    c = neighbor(m, c, d);
  }
  return c;
}

// First player (by seed) and direction for which walking from the start ends in this kind of cell.
function findStart(kind) {
  for (let seed = 1; seed < 500; seed++) {
    const s = newPlayer(seed);
    const m = mazeOf(s);
    const dir = openDirs(m, s.cell).find((d) => cellKind(m, walk(m, s.cell, d)) === kind);
    if (dir) return { s, m, dir };
  }
  throw new Error(`no ${kind} next to any start`);
}

// Answer every question right along the shortest way out.
function escape(s) {
  const m = mazeOf(s);
  const { escaped } = s.stats;
  let events;
  while (s.stats.escaped === escaped) ({ state: s, events } = step(s, { dir: route(m, s.cell, m.exit).way[0], right: true }));
  return { s, events };
}

test('same level, seed and shape give the same maze', () => {
  for (const shape of [undefined, ...SHAPES]) assert.deepEqual(makeMaze(3, 77, shape), makeMaze(3, 77, shape));
  assert.notDeepEqual(makeMaze(3, 77, 'square').open, makeMaze(3, 78, 'square').open);
});

test('the seed picks different shapes', () => {
  const seen = new Set(Array.from({ length: 80 }, (_, i) => makeMaze(1, i).shape));
  assert.equal(seen.size, SHAPES.length);
});

test('five levels of about 10, 15, 20, 25 and 30 intersections', () => {
  assert.equal(MAX_LEVEL, 5);
  assert.deepEqual(LEVELS.map(targetFor), [10, 15, 20, 25, 30]);
});

test('every maze is perfect, reachable, edge to edge, with about the wanted intersections', (t) => {
  for (const shape of SHAPES) {
    const table = [];
    for (const level of LEVELS) {
      let junctions = 0, path = 0, onPath = 0, size;
      const N = 40;
      for (let seed = 1; seed <= N; seed++) {
        const m = makeMaze(level, seed * 7919, shape);
        const cells = cellsOf(m);
        const links = cells.reduce((n, c) => n + openDirs(m, c).length, 0) / 2;
        assert.equal(links, cells.length - 1);
        for (const c of cells) {
          for (const d of openDirs(m, c)) {
            assert.equal(m.mask[neighbor(m, c, d)], '1');
            assert.ok(openDirs(m, neighbor(m, c, d)).includes(BACK[d]));
          }
        }
        const { way, reached } = route(m, m.start, m.exit);
        assert.equal(reached, cells.length, 'all cells reachable');
        assert.ok(way.length >= Math.max(m.w, m.h) - 1, 'exit is far');
        let c = m.start, forks = 0;
        for (const d of way) {
          if (cellKind(m, c) === 'intersection') forks++;
          c = neighbor(m, c, d);
        }
        assert.ok(forks >= 2, `${shape} level ${level}: ${forks} decisions`);
        junctions += cells.filter((i) => openDirs(m, i).length >= 3).length;
        path += way.length;
        onPath += forks;
        size = `${m.w}x${m.h}/${cells.length}`;
      }
      const avg = junctions / N;
      assert.ok(Math.abs(avg - targetFor(level)) <= targetFor(level) * 0.15, `${shape} ${level}: ${avg}`);
      table.push(`L${level} ${size} j=${avg.toFixed(1)} path=${(path / N).toFixed(0)} q=${(onPath / N).toFixed(1)}`);
    }
    t.diagnostic(`${shape}: ${table.join(' | ')}`);
  }
});

test('shapes are one piece, at least 2 cells wide, mirrored, and look like themselves', () => {
  for (const shape of SHAPES) {
    for (const level of LEVELS) {
      const m = makeMaze(level, 5, shape);
      const r = rows(m);
      for (const c of cellsOf(m)) {
        const x = c % m.w, y = Math.floor(c / m.w);
        const has = (a, b) => r[b]?.[a] === '1';
        const wide = [-1, 0].some((i) => [-1, 0].some((j) =>
          [0, 1].every((p) => [0, 1].every((q) => has(x + i + p, y + j + q)))));
        assert.ok(wide, `${shape} level ${level}: thin cell ${x},${y}`);
      }
      for (const row of r) assert.equal(row, [...row].reverse().join(''), `${shape} mirrored`);
      const top = r[0], bottom = r.at(-1), widest = Math.max(...r.map(width));
      const at = (f) => width(r[Math.floor(f * (m.h - 1))]);
      if (shape === 'square') assert.ok(!m.mask.includes('0'));
      if (shape === 'circle') assert.ok(width(top) < widest && width(bottom) === width(top));
      if (shape === 'hexagon') assert.ok(width(top) > 2 && width(top) < widest && at(0.5) === widest);
      if (shape === 'diamond') assert.ok(width(top) <= 4 && width(bottom) <= 4 && at(0.5) === widest);
      if (shape === 'triangle') {
        assert.ok(width(top) === 2 && width(bottom) === widest);
        r.slice(1).forEach((row, i) => assert.ok(width(row) >= width(r[i])));
      }
      if (shape === 'heart') {
        assert.equal(runs(top).length, 2, 'two lobes');
        assert.ok(width(top) > width(bottom) && at(0.25) > at(0.8) && width(bottom) <= 4);
      }
      if (shape === 'star') {
        assert.ok(runs(top).length === 1 && width(top) === 2, 'top point');
        const arms = r.findIndex((row) => width(row) >= widest - 2);
        assert.ok(arms > 0 && arms < m.h / 2 && width(r[arms - 1]) <= widest - 4, 'two side points');
        assert.equal(runs(bottom).length, 2, 'two legs');
      }
    }
  }
  if (process.env.MAZE_SHOW) for (const s of ['heart', 'star']) console.log(ascii(makeMaze(1, 3, s)));
});

test('cell kinds', () => {
  const m = makeMaze(2, 9, 'square');
  assert.equal(cellKind(m, m.start), 'intersection');
  assert.equal(cellKind(m, m.exit), 'exit');
  for (const c of cellsOf(m)) {
    if (c === m.start || c === m.exit) continue;
    const n = openDirs(m, c).length;
    assert.equal(cellKind(m, c), n >= 3 ? 'intersection' : n === 2 ? 'corridor' : 'deadend');
  }
});

test('a wrong answer moves randomly, never back or the tapped way if it can, and can be replayed', () => {
  let asked = 0, avoided = 0, atStartAgain = 0;
  for (let seed = 1; asked < 500 || !atStartAgain; seed++) {
    assert.ok(seed < 2000);
    let s = newPlayer(seed, 1 + (seed % MAX_LEVEL));
    for (let i = 0; i < 20; i++) {
      const m = mazeOf(s);
      const open = openDirs(m, s.cell);
      // Now and then walk back with a right answer, so the start is also reached from a branch.
      if (i % 3 === 2 && s.from) {
        ({ state: s } = step(s, { dir: s.from, right: true }));
        continue;
      }
      const input = { dir: open[(seed + i) % open.length], right: false };
      const a = step(s, input);
      assert.deepEqual(step(s, input), a);
      const { dir } = a.events[0];
      assert.equal(a.events[0].t, 'random');
      assert.ok(open.includes(dir));
      const onward = open.filter((d) => d !== s.from);
      if (onward.length) assert.notEqual(dir, s.from);
      if (onward.some((d) => d !== input.dir)) {
        assert.notEqual(dir, input.dir);
        avoided++;
      }
      if (s.cell === m.start && s.from) atStartAgain++;
      asked++;
      s = a.state;
    }
  }
  assert.ok(avoided > 300);
});

test('a dead end costs nothing and returns to the intersection; the path stays seen', () => {
  const { s, dir } = findStart('deadend');
  const before = JSON.stringify(s);
  const { state, events } = step(s, { dir, right: true });
  assert.equal(JSON.stringify(s), before, 'input not changed');
  assert.deepEqual(events.map((e) => e.t), ['walk', 'deadend', 'back']);
  assert.equal(events[2].to, s.cell);
  assert.equal(state.cell, s.cell);
  assert.equal(state.from, s.from);
  assert.equal(state.ms, s.ms);
  assert.equal(state.wrong, 0);
  assert.deepEqual({ ...state.stats, tried: 0, right: 0 }, { ...s.stats, tried: 0, right: 0 });
  assert.ok(!('lives' in state));
  for (const c of events[0].path) assert.ok(hasSeen(state.seen, c));
  // again and again: still the same maze, still nothing lost
  let t = state;
  for (let i = 0; i < 5; i++) ({ state: t } = step(t, { dir, right: true }));
  assert.equal(t.ms, s.ms);
  assert.equal(t.cell, s.cell);
  assert.equal(escape(t).events.at(-2).stars, 3);
});

test('a new player can start at a later level', () => {
  assert.equal(newPlayer(7, 3).level, 3);
  assert.equal(mazeOf(newPlayer(7, 3)).level, 3);
  assert.equal(newPlayer(7).level, 1);
  assert.equal(newPlayer(7, 9).level, MAX_LEVEL);
  assert.equal(newPlayer(7).v, 3);
  assert.equal(newPlayer(7).wrong, 0);
});

test('stars come from the wrong answers in the maze: 0-1 -> 3, 2-3 -> 2, 4+ -> 1', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 20].map(starsFor), [3, 3, 2, 2, 1, 1, 1]);
  for (const [wrong, stars] of [[0, 3], [1, 3], [2, 2], [3, 2], [4, 1], [7, 1]]) {
    const r = escape({ ...newPlayer(42), wrong });
    assert.deepEqual(r.events.slice(-2), [{ t: 'escaped', level: 1, stars }, { t: 'newMaze', reason: 'escaped' }]);
    assert.equal(r.s.stats.stars, stars);
    assert.deepEqual(r.s.stats.best, { 1: stars });
    assert.equal(r.s.wrong, 0, 'a new maze starts the count again');
  }
});

test('each wrong answer adds one to the count for this maze; right answers and dead ends do not', () => {
  let s = newPlayer(42);
  let wrong = 0;
  for (let i = 0; i < 30 && s.stats.escaped === 0; i++) {
    const right = i % 3 !== 0;
    const { state, events } = step(s, { dir: openDirs(mazeOf(s), s.cell)[0], right });
    if (!events.some((e) => e.t === 'escaped')) {
      wrong += right ? 0 : 1;
      assert.equal(state.wrong, wrong);
    }
    s = state;
  }
  assert.ok(wrong >= 3);
});

test('an older saved state (v 2, with lives) keeps working and is upgraded', () => {
  const s = newPlayer(42);
  const { wrong, ...rest } = s;
  const old = { ...rest, v: 2, lives: 1, stats: { ...s.stats, lost: 2 } };
  assert.deepEqual(view(old), view(s));
  const m = mazeOf(old);
  const { state } = step(old, { dir: route(m, old.cell, m.exit).way[0], right: false });
  assert.equal(state.v, 3);
  assert.equal(state.wrong, 1);
  assert.ok(!('lives' in state) && !('lost' in state.stats));
  assert.deepEqual(state, step(s, { dir: route(m, s.cell, m.exit).way[0], right: false }).state);
});

test('escaping raises the level up to 5, which repeats; stats count; state stays small', () => {
  let s = newPlayer(42);
  let questions = 0;
  for (const level of [1, 2, 3, 4, 5, 5]) {
    const before = s.stats.tried;
    const r = escape(s);
    s = r.s;
    assert.deepEqual(r.events.slice(-2), [{ t: 'escaped', level, stars: 3 }, { t: 'newMaze', reason: 'escaped' }]);
    assert.equal(s.level, Math.min(level + 1, MAX_LEVEL));
    assert.equal(s.wrong, 0);
    questions += s.stats.tried - before;
    // walk the whole maze to fill "seen"
    const full = { ...s, seen: 'f'.repeat(Math.ceil(mazeOf(s).mask.length / 4)) };
    assert.ok(JSON.stringify(full).length < 2048);
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  }
  assert.deepEqual(s.stats, {
    tried: questions, right: questions, escaped: 6, stars: 18, best: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 },
  });
  const { state } = step(s, { dir: openDirs(mazeOf(s), s.cell)[0], right: false });
  assert.equal(state.stats.tried, questions + 1);
  assert.equal(state.stats.right, questions);
});

test('a worse escape does not lower the best stars, and the input is not changed', () => {
  let s = escape(newPlayer(42, MAX_LEVEL)).s;
  s = { ...s, wrong: 2 };
  const before = JSON.stringify(s);
  const m = mazeOf(s);
  step(s, { dir: route(m, s.cell, m.exit).way[0], right: true });
  assert.equal(JSON.stringify(s), before);
  const r = escape(s);
  assert.equal(r.events.at(-2).stars, 2);
  assert.equal(r.s.stats.stars, 5);
  assert.deepEqual(r.s.stats.best, { 5: 3 });
});

test('the view holds only walked cells, and a closed direction is refused', () => {
  const s = newPlayer(8);
  const v = view(s);
  assert.deepEqual(Object.keys(v.cells), [String(s.cell)]);
  assert.equal(v.exit, mazeOf(s).exit);
  assert.equal(v.mask[v.exit], '1');
  assert.equal(v.open.length > 0, true);
  const shut = ['U', 'R', 'D', 'L'].find((d) => !v.open.includes(d));
  assert.throws(() => step(s, { dir: shut, right: true }), RangeError);
});
