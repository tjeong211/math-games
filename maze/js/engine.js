// Math Maze engine: pure game rules, no UI, no Firebase. Runs in the browser and in node.
//
// Cells are numbers y * w + x. Directions are 'U' 'D' 'L' 'R'.
//
//   makeMaze(level, seed, shape?) -> { w, h, mask, open, start, exit, level, seed, shape }
//       mask: '0'/'1' string, 1 = the cell is inside the shape. open[cell]: bit set of openings
//       (BIT.U | BIT.R | BIT.D | BIT.L), 0 outside the shape. shape: one of SHAPES, from the seed
//       when not given. Same arguments always give the same maze (a "perfect maze": one path
//       between any two cells).
//   openDirs(maze, cell) -> ['U', ...]
//   cellKind(maze, cell) -> 'exit' | 'intersection' | 'corridor' | 'deadend' | 'outside'
//   neighbor(maze, cell, dir) -> the cell on that side (ignores walls)
//   newPlayer(seed, level = 1) -> state: plain JSON, safe to store in one Firestore field.
//       { v, seed, n (mazes started), level, shape, ms (maze seed), cell,
//         from (direction that leads back, or null), wrong (wrong answers in this maze),
//         seen (hex bits of walked cells), steps,
//         stats: { tried, right, escaped, stars (total), best: { level: stars } } }
//       v is 3. step() and view() also take an older saved state (v 2, with lives) and upgrade it.
//   mazeOf(state) -> the player's current maze
//   step(state, { dir, right }) -> { state, events }   (never changes the input)
//       One answered question: dir = the direction the student tapped, right = answer was right.
//       events, in order:
//         { t: 'random', dir }          wrong answer: the direction actually taken, never straight
//                                       back and never the tapped way when another exists
//         { t: 'walk', path: [cells] }  path[0] is the cell walked from
//         { t: 'deadend' }              nothing is lost (teacher's choice, 2027-01-01), then
//         { t: 'back', to }             jump back to the intersection the question was asked at
//         { t: 'escaped', level, stars }  level = the one just finished; stars from the wrong
//                                       answers in that maze (starsFor). The next maze is one
//                                       level up (MAX_LEVEL repeats).
//         { t: 'newMaze', reason: 'escaped' }
//   starsFor(wrong) -> 3 for 0-1 wrong answers, 2 for 2-3, 1 for 4 or more.
//   view(state) -> what the student screen may draw (fog): { w, h, shape, mask, level,
//       start, exit, cell, open (directions here), cells: { walked cell: opening bits } }
//
// A stored state only holds the maze seed, so changing the generator changes mazes in progress.
import { rng } from '../../tug/js/gen/util.js';

export const SHAPES = ['square', 'circle', 'heart', 'star', 'hexagon', 'triangle', 'diamond'];
export const DIRS = ['U', 'R', 'D', 'L'];
export const BIT = { U: 1, R: 2, D: 4, L: 8 };
export const MAX_LEVEL = 5;
const BACK = { U: 'D', D: 'U', L: 'R', R: 'L' };
const STEP = { U: [0, -1], R: [1, 0], D: [0, 1], L: [-1, 0] };

// Intersections (3-4 openings) wanted in a maze of this level.
export const targetFor = (level) => [10, 15, 20, 25, 30][level - 1];

// Stars for one escape, from the wrong answers in that maze.
export const starsFor = (wrong) => (wrong <= 1 ? 3 : wrong <= 3 ? 2 : 1);

const mix = (a, b) => {
  let h = Math.imul((a >>> 0) ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13) ^ (b >>> 0), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};

// ---------- shapes ----------

const STAR = Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  const r = i % 2 ? 0.5 : 1;
  return [r * Math.cos(a), r * Math.sin(a)];
});

function inPolygon(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i];
    const [c, d] = poly[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) inside = !inside;
  }
  return inside;
}

// Is the point inside the shape? u, v run from -1 to 1 (v downwards); e = half a cell.
const INSIDE = {
  square: () => true,
  circle: (u, v) => u * u + v * v <= 1.08,
  diamond: (u, v, e) => Math.abs(u) + Math.abs(v) <= 1 + e + 1e-9,
  triangle: (u, v, e) => Math.abs(u) <= (v + 1) / 2 + e,
  hexagon: (u, v) => Math.abs(u) <= 1.02 - Math.abs(v) * 0.5,
  heart: (u, v) => {
    const x = u * 1.14;
    const y = -v * 1.12 + 0.12;
    return (x * x + y * y - 1) ** 3 - x * x * y * y * y <= 0;
  },
  star: (u, v) => inPolygon(STAR, u * 0.951, v * 0.905 - 0.095),
};
// Smallest grid on which each shape is still recognisable. All but the square use even sizes, so
// the tips are two cells wide and the two halves match.
const MIN_SIZE = { square: 4, circle: 6, heart: 8, star: 12, hexagon: 6, triangle: 8, diamond: 6 };

// The shape on an n x n grid, thickened so every cell is part of a 2 x 2 block, then cropped.
function shapeMask(shape, n) {
  const g = Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) => INSIDE[shape]((2 * x + 1) / n - 1, (2 * y + 1) / n - 1, 1 / n)));
  const has = ([x, y]) => g[y][x];
  // The smallest heart rounds off its notch: cut it back in.
  const top = g.find((r) => r.includes(true));
  if (shape === 'heart' && top[n / 2]) top[n / 2 - 1] = top[n / 2] = false;
  for (let y = n - 1; y >= 0; y--) {
    for (let x = 0; x < n / 2; x++) {
      if (!g[y][x]) continue;
      const blocks = [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]]
        .filter(([a, b]) => a >= 0 && b >= 0 && a < n - 1 && b < n - 1)
        .map(([a, b]) => [[a, b], [a + 1, b], [a, b + 1], [a + 1, b + 1]]);
      if (blocks.some((c) => c.every(has))) continue;
      // Fill the block that needs the fewest new cells (then the most central), mirrored.
      const score = (c) => c.filter(has).length * 100 - c.reduce((s, [a, b]) => s + Math.hypot(a - (n - 1) / 2, b - (n - 1) / 2), 0);
      blocks.sort((p, q) => score(q) - score(p));
      for (const [a, b] of blocks[0]) g[b][a] = g[b][n - 1 - a] = true;
    }
  }
  const rows = g.filter((r) => r.includes(true));
  const left = Math.min(...rows.map((r) => r.indexOf(true)));
  const right = Math.max(...rows.map((r) => r.lastIndexOf(true)));
  return {
    w: right - left + 1,
    h: rows.length,
    mask: rows.map((r) => r.slice(left, right + 1).map(Number).join('')).join(''),
  };
}

// The smallest grid with room for the level's intersections (about 1 cell in 5 at most).
function maskFor(shape, level) {
  const cells = targetFor(level) / 0.2;
  let n = MIN_SIZE[shape];
  let m = shapeMask(shape, n);
  while ([...m.mask].filter((c) => c === '1').length < cells) m = shapeMask(shape, (n += shape === 'square' ? 1 : 2));
  return m;
}

// ---------- mazes ----------

export function neighbor(maze, cell, dir) {
  return cell + STEP[dir][0] + STEP[dir][1] * maze.w;
}

// The cell on that side if it is inside the shape, else -1.
function inside({ w, h, mask }, cell, dir) {
  const x = (cell % w) + STEP[dir][0];
  const y = Math.floor(cell / w) + STEP[dir][1];
  return x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x] === '1' ? y * w + x : -1;
}

export const openDirs = (maze, cell) => DIRS.filter((d) => maze.open[cell] & BIT[d]);

export function cellKind(maze, cell) {
  if (maze.mask[cell] !== '1') return 'outside';
  if (cell === maze.exit) return 'exit';
  const n = openDirs(maze, cell).length;
  if (cell === maze.start || n >= 3) return 'intersection';
  return n === 2 ? 'corridor' : 'deadend';
}

// Growing tree: pNew near 1 gives long winding corridors, near 0 many short branches.
function carve(grid, cells, pNew, r) {
  const open = new Array(grid.w * grid.h).fill(0);
  const active = [cells[Math.floor(r() * cells.length)]];
  const done = new Set(active);
  while (active.length) {
    const i = r() < pNew ? active.length - 1 : Math.floor(r() * active.length);
    const cell = active[i];
    const next = DIRS.map((d) => [d, inside(grid, cell, d)]).filter(([, c]) => c >= 0 && !done.has(c));
    if (!next.length) {
      active.splice(i, 1);
      continue;
    }
    const [d, to] = next[Math.floor(r() * next.length)];
    open[cell] |= BIT[d];
    open[to] |= BIT[BACK[d]];
    done.add(to);
    active.push(to);
  }
  return open;
}

export function makeMaze(level, seed, shape) {
  const r = rng(mix(seed, level));
  shape ??= SHAPES[Math.floor(r() * SHAPES.length)];
  if (!INSIDE[shape]) throw new RangeError(`unknown shape: ${shape}`);
  const grid = maskFor(shape, level);
  const { w, h } = grid;
  const cells = [...grid.mask].flatMap((c, i) => (c === '1' ? [i] : []));
  const edge = cells.filter((c) => DIRS.some((d) => inside(grid, c, d) < 0));
  const xy = (c) => [c % w, Math.floor(c / w)];
  const fromCorner = (c) => xy(c)[0] + h - 1 - xy(c)[1];
  const corner = Math.min(...edge.map(fromCorner));
  const starts = edge.filter((c) => fromCorner(c) <= corner + 1);

  const target = targetFor(level);
  const minOnPath = Math.max(3, Math.round(Math.sqrt(target)));
  let pNew = 0.6;
  let best;
  for (let tries = 0; tries < 60 && !(best && best.score <= target * 0.1); tries++) {
    const open = carve(grid, cells, pNew, r);
    const deg = (c) => openDirs({ open }, c).length;
    const choices = starts.filter((c) => deg(c) > 1);
    const from = choices.length ? choices : starts;
    const start = from[Math.floor(r() * from.length)];

    // Walk the tree from the start: distance, and intersections on the way to each cell.
    const dist = new Map([[start, 0]]);
    const forks = new Map([[start, 1]]);
    for (const [c, d] of dist) {
      for (const dir of openDirs({ open }, c)) {
        const to = neighbor(grid, c, dir);
        if (dist.has(to)) continue;
        dist.set(to, d + 1);
        forks.set(to, forks.get(c) + (deg(to) >= 3 ? 1 : 0));
      }
    }
    // Exit: on the edge and far across the shape, then as many decisions away as possible.
    const gap = (c) => Math.hypot(xy(c)[0] - xy(start)[0], xy(c)[1] - xy(start)[1]);
    const far = Math.max(...edge.map(gap)) * 0.7;
    const worth = (c) => forks.get(c) * 1000 + (deg(c) === 1 ? 500 : 0) + dist.get(c);
    const exit = edge.filter((c) => gap(c) >= far).sort((a, b) => worth(b) - worth(a) || a - b)[0];

    const junctions = cells.filter((c) => deg(c) >= 3).length;
    const onPath = forks.get(exit) - (deg(exit) >= 3 ? 1 : 0);
    const score = Math.abs(junctions - target) + 3 * Math.max(0, minOnPath - onPath);
    if (!best || score < best.score) best = { score, open, start, exit };
    pNew = Math.min(1, Math.max(0, pNew + (junctions > target ? 0.08 : -0.08)));
  }
  const { open, start, exit } = best;
  return { w, h, mask: grid.mask, open, start, exit, level, seed, shape };
}

// ---------- players ----------

export const mazeOf = (state) => makeMaze(state.level, state.ms, state.shape);

// seen: one hex digit per 4 cells.
export const hasSeen = (seen, cell) => (parseInt(seen[cell >> 2] ?? '0', 16) >> (cell & 3)) & 1;

function see(seen, cells) {
  const a = [...seen];
  for (const c of cells) {
    while (a.length <= c >> 2) a.push('0');
    a[c >> 2] = (parseInt(a[c >> 2], 16) | (1 << (c & 3))).toString(16);
  }
  return a.join('');
}

// Put the player at the start of their next maze (never the same shape twice in a row).
function enter(state) {
  const n = state.n + 1;
  const ms = mix(state.seed, n);
  const shapes = SHAPES.filter((s) => s !== state.shape);
  const shape = shapes[Math.floor(rng(mix(ms, 1))() * shapes.length)];
  const next = { ...state, n, ms, shape, from: null, wrong: 0 };
  const { start } = mazeOf(next);
  return { ...next, cell: start, seen: see('', [start]) };
}

export function newPlayer(seed, level = 1) {
  return enter({
    v: 3, seed: seed >>> 0, n: 0, level: Math.min(Math.max(level, 1), MAX_LEVEL), shape: null, ms: 0,
    cell: 0, from: null, wrong: 0, seen: '', steps: 0,
    stats: { tried: 0, right: 0, escaped: 0, stars: 0, best: {} },
  });
}

// A state saved before v 3 (a reload mid-game) had lives and stats.lost: drop them and start
// counting wrong answers from here. The maze, place and stats stay.
function upgrade(state) {
  if (state.v >= 3) return state;
  const { lives, ...rest } = state;
  const { lost, ...stats } = state.stats;
  return { ...rest, v: 3, wrong: 0, stats };
}

export function step(state, { dir, right }) {
  state = upgrade(state);
  const maze = mazeOf(state);
  const here = openDirs(maze, state.cell);
  if (!here.includes(dir)) throw new RangeError(`cannot go ${dir} from cell ${state.cell}`);
  const stats = { ...state.stats, tried: state.stats.tried + 1, right: state.stats.right + (right ? 1 : 0) };
  let next = { ...state, steps: state.steps + 1, stats, wrong: state.wrong + (right ? 0 : 1) };
  const events = [];

  let go = dir;
  if (!right) {
    const onward = here.filter((d) => d !== state.from);
    const other = onward.filter((d) => d !== dir);
    const choices = other.length ? other : onward.length ? onward : here;
    go = choices[Math.floor(rng(mix(state.seed, next.steps))() * choices.length)];
    events.push({ t: 'random', dir: go });
  }

  const path = [state.cell];
  let cell = neighbor(maze, state.cell, go);
  path.push(cell);
  while (cellKind(maze, cell) === 'corridor') {
    go = openDirs(maze, cell).find((d) => d !== BACK[go]);
    cell = neighbor(maze, cell, go);
    path.push(cell);
  }
  events.push({ t: 'walk', path });
  next.seen = see(state.seen, path);

  const kind = cellKind(maze, cell);
  if (kind === 'exit') {
    const stars = starsFor(next.wrong);
    stats.escaped++;
    stats.stars += stars;
    stats.best = { ...stats.best, [state.level]: Math.max(stars, stats.best[state.level] ?? 0) };
    events.push({ t: 'escaped', level: state.level, stars }, { t: 'newMaze', reason: 'escaped' });
    next = enter({ ...next, level: Math.min(state.level + 1, MAX_LEVEL) });
  } else if (kind === 'deadend') {
    events.push({ t: 'deadend' }, { t: 'back', to: state.cell }); // cell and from stay as they were
  } else {
    next.cell = cell;
    next.from = BACK[go];
  }
  return { state: next, events };
}

export function view(state) {
  state = upgrade(state);
  const maze = mazeOf(state);
  const { w, h, shape, mask, start, exit } = maze;
  const cells = {};
  maze.open.forEach((bits, c) => {
    if (hasSeen(state.seen, c)) cells[c] = bits;
  });
  return {
    w, h, shape, mask, start, exit, cells, level: state.level,
    cell: state.cell, open: openDirs(maze, state.cell),
  };
}
