// Unit 2 (Ratios) question types, based on the Jeopardy games u2b, u2 and u2h.
// Categories: 0 Ratios, 1 GCF & LCM, 2 Equivalent Ratios, 3 Ratio Tables,
// 4 Unit Rates, 5 Tape Diagrams.
//
// p holds the whole numbers the question was built from. make() builds the answer
// forward; check() finds it again another way (counting, trying numbers one by one,
// cross-multiplying).
import { F, mul, div, toDecimal, toMixed } from '../frac.js';
import { isCorrect } from '../answers.js';
import { int, pick, money, table, tape, dnl, objs, rectShape } from './util.js';

// ---------- numbers and text ----------
const big = (n) => n.toLocaleString('en-US');
// Money as a teacher writes it: $14 for whole dollars, else $4.50; commas from $1,000.
function dollarText(v) {
  if (v.d === 1) return `$${big(v.n)}`;
  const [w, c] = money(v).slice(1).split('.');
  return `$${big(Number(w))}.${c}`;
}
const cash = (cents) => dollarText(F(cents, 100));
const dec = (v) => toDecimal(v, 3);

// ---------- answers ----------
function decText(v) {
  const [w, f] = dec(v).split('.');
  return big(Number(w)) + (f ? `.${f}` : '');
}
const num = (v, unit = '') => {
  const f = typeof v === 'number' ? F(v) : v;
  return { show: decText(f) + (unit && ` ${unit}`), kind: 'num', v: f };
};
const frac = (v, unit = '') => ({ show: toMixed(v) + (unit && ` ${unit}`), kind: 'num', v });
const dollars = (v) => ({ show: dollarText(v), kind: 'num', v });
const ratio = (a, b) => ({ show: `${a} : ${b}`, kind: 'ratio', v: [a, b] });

// ---------- methods used by check() ----------
// Greatest common factor by trying every number from the smallest one down.
function gcfByTrying(...ns) {
  let g = Math.min(...ns);
  while (ns.some((n) => n % g)) g--;
  return g;
}
// Least common multiple by walking up the multiples of the first number.
function lcmByTrying(...ns) {
  let m = ns[0];
  while (ns.some((n) => m % n)) m += ns[0];
  return m;
}
// Simplest form: keep dividing both by any shared factor.
function simplest(a, b) {
  for (let f = 2; f <= Math.min(a, b);) {
    if (a % f === 0 && b % f === 0) { a /= f; b /= f; } else f++;
  }
  return [a, b];
}
const simplestRatio = (a, b) => ratio(...simplest(a, b));
// The number that goes with x when a goes with b (cross multiplying).
const cross = (a, b, x) => F(b * x, a);
const count = (from, ok) => {
  let n = from;
  while (!ok(n)) n++;
  return n;
};

// ---------- leak guard ----------
// make() draws numbers again (from the same stream) until the answer is not written
// anywhere: not in the text and not in any picture label.
function picLabels(pic) {
  if (!pic) return [];
  if (pic.t === 'poly') return (pic.l || []).map((l) => l[2]);
  if (pic.t === 'table') return pic.r.flat();
  if (pic.t === 'dnl') return pic.p.flatMap((pt) => [pt[1], pt[2]]);
  if (pic.t === 'objs') return pic.r.map((row) => row[0]);
  if (pic.t === 'tape') return [...pic.r.flatMap((row) => [row[0], ...(row[2] || []), row[3]]), pic.tot, pic.note];
  throw new Error(`no labels for ${pic.t}`);
}
const NUMBER = /\d+ \d+\/\d+|\d+\/\d+|\d+(?:,\d{3})*(?:\.\d+)?|\.\d+/g;
const RATIO = /(?<![\d./])\d+\s*(?::|to)\s*\d+(?![\d./])/g;
function leaks({ text, pic, answer }) {
  return [text, ...picLabels(pic)].filter((w) => w !== undefined).map(String).some((w) =>
    (answer.kind !== 'num' && w.includes(answer.show))
    || (w.match(NUMBER) || []).some((n) => isCorrect(n, answer))
    || (answer.kind === 'ratio' && (w.match(RATIO) || []).some((n) => isCorrect(n, answer))));
}
function type(id, cat, gen, check) {
  const make = (r) => {
    for (let i = 0; i < 200; i++) {
      const q = gen(r);
      if (q && !leaks(q)) return q;
    }
    throw new Error(`${id}: no good numbers found`);
  };
  return { id, cat, make, check };
}
const Q = (text, answer, p, pic = null) => ({ text, pic, answer, p });

// Two different whole numbers from lo to hi that share no factor.
function coprimePair(r, lo, hi) {
  for (;;) {
    const m = int(r, lo, hi);
    const n = int(r, lo, hi);
    if (m !== n && gcfByTrying(m, n) === 1) return [m, n];
  }
}

const order = (r, a, b) => (r() < 0.5 ? [a, b] : [b, a]);

// ---------- word lists ----------
// [first, second, first emoji, second emoji, what both are]
const GROUPS = [
  ['cats', 'dogs', '🐱', '🐶', 'animals'],
  ['boys', 'girls', '👦', '👧', 'children'],
  ['apples', 'bananas', '🍎', '🍌', 'pieces of fruit'],
  ['stars', 'moons', '⭐', '🌙', 'shapes'],
  ['pens', 'pencils', '🖊️', '✏️', 'things'],
  ['fish', 'frogs', '🐟', '🐸', 'animals'],
  ['cars', 'bikes', '🚗', '🚲', 'things'],
  ['cookies', 'cupcakes', '🍪', '🧁', 'treats'],
];
const NAMES = ['Ann', 'Ben', 'Lia', 'Max', 'Sam', 'Ana', 'Leo', 'Mia', 'Kai', 'Omar', 'Rosa', 'Jo'];
const twoNames = (r) => {
  const a = pick(r, NAMES);
  for (;;) {
    const b = pick(r, NAMES);
    if (b !== a) return [a, b];
  }
};
// [first, second] ingredients, both measured in cups.
const MIXES = [['juice', 'water'], ['oats', 'raisins'], ['rice', 'beans'], ['milk', 'yogurt'], ['nuts', 'seeds'], ['sand', 'soil']];
const picture = (g, a, b) => objs([[g[0], g[2], a], [g[1], g[3], b]]);

// ---------- shared question shapes ----------
// Ratio of two counted groups; reverse asks for the second group first.
const ratioOfGroups = (id, hi, reverse) => type(id, 0, (r) => {
  const g = pick(r, GROUPS);
  const [a, b] = coprimePair(r, 2, hi);
  const [from, to] = reverse ? [g[1], g[0]] : [g[0], g[1]];
  return Q(`There are ${a} ${g[0]} and ${b} ${g[1]}. What is the ratio of ${from} to ${to}?`,
    reverse ? ratio(b, a) : ratio(a, b), { a, b, reverse }, picture(g, a, b));
}, ({ a, b, reverse: rev }) => ratio(...(rev ? [a, b].reverse() : [a, b])));

const ratioToAll = (id, hi) => type(id, 0, (r) => {
  const g = pick(r, GROUPS);
  const [a, b] = coprimePair(r, 2, hi);
  const second = r() < 0.5;
  return Q(`There are ${a} ${g[0]} and ${b} ${g[1]}. What is the ratio of ${second ? g[1] : g[0]} to ALL the ${g[4]}?`,
    ratio(second ? b : a, a + b), { a, b, second }, picture(g, a, b));
}, ({ a, b, second }) => ratio(second ? b : a, b + a));

const gcfType = (id, gLo, gHi, mHi, max) => type(id, 1, (r) => {
  const g = int(r, gLo, gHi);
  const [m, n] = coprimePair(r, 2, mHi);
  if (g * Math.max(m, n) > max) return null;
  return Q(`What is the GCF of ${g * m} and ${g * n}?`, num(g), { x: g * m, y: g * n });
}, ({ x, y }) => num(gcfByTrying(x, y)));

const packsType = (id, hi, ask) => type(id, 1, (r) => {
  const [x, y] = pick(r, [['Hot dogs', 'Buns'], ['Plates', 'Cups'], ['Pencils', 'Erasers'], ['Burgers', 'Rolls'], ['Forks', 'Napkins']]);
  const a = int(r, 3, hi);
  const b = int(r, 3, hi);
  const m = lcmByTrying(a, b);
  if (m === a || m === b || m > 120) return null;
  return Q(`${x} come in packs of ${a}. ${y} come in packs of ${b}. What is the ${ask} number of ${x.toLowerCase()} you can buy to have the same number of ${y.toLowerCase()}?`,
    num(m), { a, b });
}, ({ a, b }) => num(count(1, (k) => (k * a) % b === 0) * a));

// a : b = c : ? (or ? : d when first is true).
const missingTerm = (id, hi, kHi, first) => type(id, 2, (r) => {
  const a = int(r, 1, hi);
  const b = int(r, 1, hi);
  const k = int(r, 2, kHi);
  if (a === b) return null;
  return first
    ? Q(`${a} : ${b} = ? : ${b * k}`, num(a * k), { a, b, k })
    : Q(`${a} : ${b} = ${a * k} : ?`, num(b * k), { a, b, k });
}, ({ a, b, k }) => num(first ? cross(b, a, b * k) : cross(a, b, a * k)));

const simplestType = (id, hi, gHi) => type(id, 2, (r) => {
  const [m, n] = coprimePair(r, 1, hi);
  const g = int(r, 2, gHi);
  return Q(`Write ${g * m} : ${g * n} in simplest form.`, ratio(m, n), { x: g * m, y: g * n });
}, ({ x, y }) => simplestRatio(x, y));

// Ratio table 1 → k, 2 → 2k, 3 → ?
const tableNext = (id, lo, hi) => type(id, 3, (r) => {
  const k = int(r, lo, hi);
  const s = int(r, 1, 3); // first top number
  const top = [s, 2 * s, 3 * s];
  return Q(`A ratio table shows ${top[0]} → ${k * s} and ${top[1]} → ${2 * k * s}. What goes with ${top[2]}?`,
    num(3 * k * s), { k, s }, table([['', ...top], ['', k * s, 2 * k * s, '?']]));
}, ({ k, s }) => num(k * s + 2 * k * s));

const unitPrice = (id, items, nHi, cents) => type(id, 4, (r) => {
  const [one, many] = pick(r, items);
  const n = int(r, 2, nHi);
  const c = cents(r);
  return Q(`${n} ${many} cost ${cash(c * n)}. What is the price for 1 ${one}?`, dollars(F(c, 100)), { total: c * n, n },
    dnl('cost', many, [[0, '$0', '0'], [1, '?', '1'], [n, cash(c * n), String(n)]]));
}, ({ total, n }) => dollars(F(total, 100 * n)));

const speed = (id, rHi, tHi) => type(id, 4, (r) => {
  const [verb, unit, per, lo, hi] = pick(r, [
    ['walk', 'miles', 'hour', 2, 6], ['bike', 'miles', 'hour', 7, 20], ['drive', 'miles', 'hour', 30, rHi],
    ['run', 'meters', 'second', 2, 9],
  ]);
  const v = int(r, lo, Math.min(hi, rHi));
  const t = int(r, 2, tHi);
  return Q(`You ${verb} ${v * t} ${unit} in ${t} ${per}s. How many ${unit} per ${per}?`,
    num(v, `${unit} per ${per}`), { d: v * t, t, unit, per },
    dnl(unit, `${per}s`, [[0, '0', '0'], [1, '?', '1'], [t, String(v * t), String(t)]]));
}, ({ d, t, unit, per }) => num(F(d, t), `${unit} per ${per}`));

// One part of a total shared in the ratio a : b.
const tapePart = (id, hi, uHi, larger) => type(id, 5, (r) => {
  const a = int(r, 1, hi);
  const b = int(r, 1, hi);
  const u = int(r, 2, uHi);
  if (a === b) return null;
  const want = larger ? Math.max(a, b) : Math.min(a, b);
  return Q(`A ratio is ${a} : ${b} and the total is ${(a + b) * u}. What is the ${larger ? 'larger' : 'smaller'} amount?`,
    num(want * u), { a, b, total: (a + b) * u }, tape([['', a], ['', b]], { tot: (a + b) * u }));
}, ({ a, b, total }) => num(cross(a + b, larger ? Math.max(a, b) : Math.min(a, b), total)));

const tapeGroup = (id, hi, uHi) => type(id, 5, (r) => {
  const g = pick(r, GROUPS);
  const [a, b] = coprimePair(r, 1, hi);
  const u = int(r, 2, uHi);
  const second = r() < 0.5;
  return Q(`The ratio of ${g[0]} to ${g[1]} is ${a} : ${b}. There are ${(a + b) * u} ${g[4]} in all. How many are ${second ? g[1] : g[0]}?`,
    num((second ? b : a) * u, second ? g[1] : g[0]), { a, b, total: (a + b) * u, second, name: second ? g[1] : g[0] },
    tape([[g[0], a], [g[1], b]], { tot: (a + b) * u }));
}, ({ a, b, total, second, name }) => {
  const u = count(1, (k) => a * k + b * k === total);
  return num((second ? b : a) * u, name);
});

// =====================================================================
// Beginner
// =====================================================================
const B = [
  // ---- 0 Ratios ----
  ratioOfGroups('b-ratio-first', 9, false),
  ratioOfGroups('b-ratio-reverse', 9, true),
  type('b-ratio-picture', 0, (r) => {
    const g = pick(r, GROUPS);
    const [a, b] = coprimePair(r, 2, 9);
    return Q(`Look at the picture. What is the ratio of ${g[0]} to ${g[1]}?`, ratio(a, b), { a, b }, picture(g, a, b));
  }, ({ a, b }) => ratio(a, b)),
  ratioToAll('b-ratio-all', 9),
  type('b-ratio-fraction', 0, (r) => {
    const [a, b] = coprimePair(r, 2, 12);
    return Q(`Write the ratio ${a} : ${b} as a fraction.`, { show: `${a}/${b}`, kind: 'num', v: F(a, b) }, { a, b });
  }, ({ a, b }) => frac(div(F(a), F(b)))),

  // ---- 1 GCF & LCM ----
  type('b-multiple', 1, (r) => {
    const n = int(r, 2, 12);
    const k = int(r, 3, 6);
    const nth = ['', '', '', '3rd', '4th', '5th', '6th'][k];
    return Q(`Count the multiples of ${n}, starting at ${n}. What is the ${nth} multiple?`, num(n * k), { n, k });
  }, ({ n, k }) => num(Array(k).fill(n).reduce((x, y) => x + y))),
  type('b-big-factor', 1, (r) => {
    const n = int(r, 6, 60);
    let f = n - 1;
    while (n % f) f--;
    if (f === 1) return null;
    return Q(`What is the greatest factor of ${n} that is less than ${n}?`, num(f), { n });
  }, ({ n }) => num(n / count(2, (k) => n % k === 0))),
  gcfType('b-gcf', 2, 9, 5, 40),
  type('b-lcm', 1, (r) => {
    const a = int(r, 2, 10);
    const b = int(r, 2, 10);
    const m = lcmByTrying(a, b);
    if (a === b || m > 60 || m === Math.max(a, b)) return null;
    return Q(`What is the LCM of ${a} and ${b}?`, num(m), { a, b });
  }, ({ a, b }) => num((a * b) / gcfByTrying(a, b))),
  packsType('b-packs', 10, 'smallest'),

  // ---- 2 Equivalent Ratios ----
  missingTerm('b-eq-second', 6, 6, false),
  missingTerm('b-eq-first', 6, 6, true),
  type('b-eq-times', 2, (r) => {
    const [a, b] = coprimePair(r, 1, 9);
    const k = int(r, 2, 9);
    return Q(`${a} : ${b} = ${a * k} : ${b * k}. Both numbers were multiplied by what number?`, num(k), { a, x: a * k, b, k });
  }, ({ a, x }) => num(F(x, a))),
  simplestType('b-eq-simplest', 7, 6),
  type('b-eq-groups', 2, (r) => {
    const g = pick(r, GROUPS);
    const [a, b] = coprimePair(r, 2, 7);
    const k = int(r, 2, 6);
    return Q(`For every ${a} ${g[0]} there are ${b} ${g[1]}. There are ${a * k} ${g[0]}. How many ${g[1]} are there?`,
      num(b * k, g[1]), { a, b, x: a * k, name: g[1] });
  }, ({ a, b, x, name }) => num(cross(a, b, x), name)),

  // ---- 3 Ratio Tables ----
  tableNext('b-table-next', 2, 12),
  type('b-table-skip', 3, (r) => {
    const k = int(r, 2, 10);
    const m = int(r, 4, 9);
    return Q(`A ratio table shows 1 → ${k} and 2 → ${2 * k}. What goes with ${m}?`, num(m * k), { k, m },
      table([['', 1, 2, m], ['', k, 2 * k, '?']]));
  }, ({ k, m }) => num(Array(m).fill(k).reduce((x, y) => x + y))),
  type('b-table-pack', 3, (r) => {
    const [box, boxes, thing] = pick(r, [['pack', 'packs', 'pens'], ['box', 'boxes', 'crayons'], ['bag', 'bags', 'apples'], ['carton', 'cartons', 'eggs'], ['team', 'teams', 'players']]);
    const k = int(r, 3, 12);
    const n = int(r, 2, 8);
    return Q(`1 ${box} has ${k} ${thing}. How many ${thing} are in ${n} ${boxes}?`, num(k * n, thing), { k, n, thing },
      table([[boxes, 1, n], [thing, k, '?']]));
  }, ({ k, n, thing }) => num(mul(F(n), F(k)), thing)),
  type('b-table-cost', 3, (r) => {
    const things = pick(r, ['tickets', 'books', 'hats', 'toys', 'kites']);
    const n = int(r, 2, 5);
    const k = int(r, 2, 6);
    const c = int(r, 2, 9);
    return Q(`${n} ${things} cost $${n * c}. How much do ${n * k} ${things} cost?`, dollars(F(n * k * c)), { n, total: n * c, m: n * k },
      table([[things, n, n * k], ['cost', `$${n * c}`, '?']]));
  }, ({ n, total, m }) => dollars(cross(n, total, m))),
  type('b-table-cakes', 3, (r) => {
    const [many, stuff] = pick(r, [['cakes', 'flour'], ['pies', 'apples'], ['pizzas', 'cheese'], ['soups', 'beans'], ['salads', 'nuts']]);
    const [n, c] = coprimePair(r, 2, 7);
    const k = int(r, 2, 6);
    return Q(`${n} ${many} need ${c} cups of ${stuff}. How many cups of ${stuff} do ${n * k} ${many} need?`,
      num(c * k, 'cups'), { n, c, m: n * k }, table([[many, n, n * k], [`cups of ${stuff}`, c, '?']]));
  }, ({ n, c, m }) => num(cross(n, c, m), 'cups')),
  type('b-table-back', 3, (r) => {
    const [boxes, thing] = pick(r, [['packs', 'cards'], ['boxes', 'markers'], ['bags', 'marbles'], ['vans', 'people'], ['rows', 'chairs']]);
    const k = int(r, 3, 10);
    const n = int(r, 3, 9);
    return Q(`2 ${boxes} hold ${2 * k} ${thing}. How many ${boxes} hold ${n * k} ${thing}?`, num(n, boxes), { two: 2 * k, total: n * k, boxes },
      table([[boxes, 2, '?'], [thing, 2 * k, n * k]]));
  }, ({ two, total, boxes }) => num(cross(two, 2, total), boxes)),

  // ---- 4 Unit Rates ----
  unitPrice('b-rate-price', [['apple', 'apples'], ['bag', 'bags'], ['cookie', 'cookies'], ['book', 'books'], ['pencil', 'pencils']], 9, (r) => 100 * int(r, 2, 9)),
  speed('b-rate-speed', 60, 5),
  type('b-rate-per-day', 4, (r) => {
    const [verb, thing, per] = pick(r, [['read', 'pages', 'day'], ['save', 'coins', 'week'], ['plant', 'seeds', 'day'], ['solve', 'puzzles', 'day'], ['swim', 'laps', 'day']]);
    const v = int(r, 3, 20);
    const t = int(r, 2, 7);
    return Q(`You ${verb} ${v * t} ${thing} in ${t} ${per}s. How many ${thing} per ${per}?`, num(v, `${thing} per ${per}`),
      { n: v * t, t, thing, per });
  }, ({ n, t, thing, per }) => num(F(n, t), `${thing} per ${per}`)),
  type('b-rate-each', 4, (r) => {
    const [box, boxes, thing] = pick(r, [['box', 'boxes', 'crayons'], ['bag', 'bags', 'marbles'], ['table', 'tables', 'students'], ['page', 'pages', 'stickers'], ['jar', 'jars', 'beads']]);
    const k = int(r, 3, 15);
    const n = int(r, 2, 8);
    return Q(`${n} ${boxes} hold ${n * k} ${thing} equally. How many ${thing} are in 1 ${box}?`, num(k, thing), { total: n * k, n, thing });
  }, ({ total, n, thing }) => num(F(total, n), thing)),
  type('b-rate-cheaper', 4, (r) => {
    const thing = pick(r, ['pen', 'ball', 'book', 'hat', 'toy']);
    const [a, b] = [int(r, 2, 5), int(r, 2, 5)];
    const [x, y] = [int(r, 1, 12), int(r, 1, 12)];
    if (x === y || a === b) return null;
    return Q(`Store A sells ${a} ${thing}s for $${a * x}. Store B sells ${b} ${thing}s for $${b * y}. What is the price for 1 ${thing} at the cheaper store?`,
      dollars(F(Math.min(x, y))), { a, b, ta: a * x, tb: b * y });
  }, ({ a, b, ta, tb }) => dollars(ta * b < tb * a ? F(ta, a) : F(tb, b))),

  // ---- 5 Tape Diagrams ----
  type('b-tape-boxes', 5, (r) => {
    const a = int(r, 1, 9);
    const b = int(r, 1, 9);
    const [x, y] = pick(r, GROUPS);
    if (a === b) return null;
    return Q(`A tape diagram shows ${x} to ${y} as ${a} : ${b}. How many boxes are there in all?`, num(a + b, 'boxes'), { a, b });
  }, ({ a, b }) => num(Array(a).fill(1).concat(Array(b).fill(1)).length, 'boxes')),
  tapePart('b-tape-smaller', 5, 9, false),
  tapePart('b-tape-larger', 5, 9, true),
  type('b-tape-box', 5, (r) => {
    const [a, b] = coprimePair(r, 1, 6);
    const u = int(r, 2, 12);
    return Q(`A tape diagram shows the ratio ${a} : ${b}. The total is ${(a + b) * u}. How much is 1 box worth?`,
      num(u), { a, b, total: (a + b) * u }, tape([['', a], ['', b]], { tot: (a + b) * u }));
  }, ({ a, b, total }) => num(F(total, a + b))),
  tapeGroup('b-tape-group', 5, 8),
  type('b-tape-recipe', 5, (r) => {
    const [x, y] = pick(r, MIXES);
    const b = int(r, 2, 6);
    const u = int(r, 2, 9);
    return Q(`A mix uses 1 cup of ${x} for every ${b} cups of ${y}. You use ${u} cups of ${x}. How many cups of ${y} do you need?`,
      num(b * u, 'cups'), { b, u }, tape([[x, 1, [`${u} cups`]], [y, b, Array(b).fill('?')]]));
  }, ({ b, u }) => num(Array(b).fill(u).reduce((s, k) => s + k), 'cups')),
];

// =====================================================================
// Intermediate
// =====================================================================
const R = [
  // ---- 0 Ratios ----
  ratioOfGroups('r-ratio-reverse', 15, true),
  ratioToAll('r-ratio-all', 13),
  type('r-ratio-simplest', 0, (r) => {
    const [x, y] = pick(r, [['boys', 'girls'], ['cats', 'dogs'], ['adults', 'kids'], ['cars', 'trucks'], ['drums', 'flutes']]);
    const [m, n] = coprimePair(r, 2, 9);
    const g = int(r, 2, 6);
    const second = r() < 0.5;
    const [from, to] = second ? [y, x] : [x, y];
    return Q(`There are ${g * m} ${x} and ${g * n} ${y}. What is the ratio of ${from} to ${to} in simplest form?`,
      second ? ratio(n, m) : ratio(m, n), { a: g * m, b: g * n, second });
  }, ({ a, b, second }) => (second ? simplestRatio(b, a) : simplestRatio(a, b))),
  type('r-ratio-wins', 0, (r) => {
    const [m, n] = coprimePair(r, 1, 7);
    const g = int(r, 2, 5);
    const lost = r() < 0.4;
    return Q(`A team won ${g * m} games and lost ${g * n}. What is the ratio of ${lost ? 'losses' : 'wins'} to all games in simplest form?`,
      ratio(lost ? n : m, m + n), { w: g * m, l: g * n, lost });
  }, ({ w, l, lost }) => simplestRatio(lost ? l : w, w + l)),
  type('r-ratio-rest', 0, (r) => {
    const g = pick(r, GROUPS);
    const [a, b] = coprimePair(r, 2, 15);
    return Q(`There are ${a + b} ${g[4]}. ${a} are ${g[0]} and the rest are ${g[1]}. What is the ratio of ${g[0]} to ${g[1]}?`,
      ratio(a, b), { total: a + b, a });
  }, ({ total, a }) => ratio(a, total - a)),

  // ---- 1 GCF & LCM ----
  gcfType('r-gcf', 3, 15, 8, 100),
  type('r-lcm', 1, (r) => {
    const a = int(r, 4, 15);
    const b = int(r, 4, 15);
    const m = lcmByTrying(a, b);
    if (a === b || m === Math.max(a, b) || m > 120) return null;
    return Q(`What is the LCM of ${a} and ${b}?`, num(m), { a, b });
  }, ({ a, b }) => num((a * b) / gcfByTrying(a, b))),
  packsType('r-packs', 12, 'fewest'),
  type('r-kits', 1, (r) => {
    const [x, y] = pick(r, [['pencils', 'erasers'], ['apples', 'bananas'], ['books', 'pens'], ['stickers', 'cards'], ['roses', 'daisies']]);
    const g = int(r, 3, 12);
    const [m, n] = coprimePair(r, 2, 7);
    return Q(`You have ${g * m} ${x} and ${g * n} ${y}. You make kits that are all the same and use everything. What is the greatest number of kits?`,
      num(g, 'kits'), { a: g * m, b: g * n });
  }, ({ a, b }) => num(gcfByTrying(a, b), 'kits')),
  type('r-kits-each', 1, (r) => {
    const [x, y] = pick(r, [['pencils', 'erasers'], ['apples', 'bananas'], ['books', 'pens'], ['stickers', 'cards'], ['roses', 'daisies']]);
    const g = int(r, 3, 10);
    const [m, n] = coprimePair(r, 2, 9);
    return Q(`You have ${g * m} ${x} and ${g * n} ${y}. You make as many matching kits as you can and use everything. How many ${x} are in each kit?`,
      num(m, x), { a: g * m, b: g * n, x });
  }, ({ a, b, x }) => num(a / gcfByTrying(a, b), x)),

  // ---- 2 Equivalent Ratios ----
  missingTerm('r-eq-second', 9, 12, false),
  missingTerm('r-eq-first', 9, 12, true),
  simplestType('r-eq-simplest', 11, 12),
  type('r-eq-mix', 2, (r) => {
    const [x, y] = pick(r, MIXES);
    const [a, b] = coprimePair(r, 2, 9);
    const k = int(r, 3, 9);
    return Q(`A mix uses ${a} cups of ${x} for every ${b} cups of ${y}. How many cups of ${x} go with ${b * k} cups of ${y}?`,
      num(a * k, 'cups'), { a, b, d: b * k }, table([[`${x} (cups)`, a, '?'], [`${y} (cups)`, b, b * k]]));
  }, ({ a, b, d }) => num(cross(b, a, d), 'cups')),
  type('r-eq-two-step', 2, (r) => {
    const [m, n] = coprimePair(r, 1, 9);
    const g = int(r, 2, 8);
    const h = int(r, 2, 9);
    if (h % g === 0 || g % h === 0) return null;
    return Q(`${g * m} : ${g * n} = ${h * m} : ?`, num(h * n), { a: g * m, b: g * n, c: h * m });
  }, ({ a, b, c }) => num(cross(a, b, c))),

  // ---- 3 Ratio Tables ----
  tableNext('r-table-next', 6, 30),
  type('r-table-servings', 3, (r) => {
    const [x, y] = pick(r, [['cups', 'servings'], ['trays', 'muffins'], ['loaves', 'slices'], ['buses', 'riders']]);
    const [a, b] = coprimePair(r, 2, 12);
    return Q(`In a ratio table, ${x} are ${a}, ${2 * a}, ${3 * a}. The ${y} are ${b}, ${2 * b}, and one is missing. What is the missing number?`,
      num(3 * b), { a, b }, table([[x, a, 2 * a, 3 * a], [y, b, 2 * b, '?']]));
  }, ({ a, b }) => num(cross(a, b, 3 * a))),
  type('r-table-tickets', 3, (r) => {
    const things = pick(r, ['tickets', 'shirts', 'books', 'passes', 'kites']);
    const n = int(r, 2, 6);
    const c = int(r, 3, 15);
    const k = int(r, 2, 8);
    return Q(`${n} ${things} cost $${n * c}. How much do ${n * k} ${things} cost?`, dollars(F(n * k * c)), { n, total: n * c, m: n * k },
      table([[things, n, n * k], ['cost', `$${n * c}`, '?']]));
  }, ({ n, total, m }) => dollars(cross(n, total, m))),
  type('r-table-laps', 3, (r) => {
    const thing = pick(r, ['laps', 'pages', 'songs', 'miles', 'boxes']);
    const t = int(r, 3, 10);
    const [v] = coprimePair(r, 2, 9);
    const k = int(r, 5, 9);
    return Q(`Minutes: ${t}, ${2 * t}, ${3 * t}. ${thing[0].toUpperCase() + thing.slice(1)}: ${v}, ${2 * v}, ${3 * v}. How many ${thing} in ${k * t} minutes?`,
      num(k * v, thing), { t, v, m: k * t, thing }, table([['minutes', t, 2 * t, 3 * t, k * t], [thing, v, 2 * v, 3 * v, '?']]));
  }, ({ t, v, m, thing }) => num(cross(t, v, m), thing)),
  type('r-table-pies', 3, (r) => {
    const [stuff, made] = pick(r, [['apples', 'pies'], ['eggs', 'cakes'], ['lemons', 'jugs'], ['beads', 'bracelets'], ['flowers', 'crowns']]);
    const per = int(r, 3, 8);
    const [n, m] = coprimePair(r, 2, 9);
    return Q(`${per * n} ${stuff} make ${n} ${made}. How many ${made} can ${per * m} ${stuff} make?`, num(m, made),
      { a: per * n, n, b: per * m, made }, table([[stuff, per * n, per * m], [made, n, '?']]));
  }, ({ a, n, b, made }) => num(cross(a, n, b), made)),
  type('r-table-cookies', 3, (r) => {
    const [stuff, made] = pick(r, [['flour', 'cookies'], ['milk', 'pancakes'], ['rice', 'rolls'], ['oats', 'bars'], ['sugar', 'muffins']]);
    const per = int(r, 3, 9);
    const [c, d] = coprimePair(r, 2, 12);
    return Q(`${c} cups of ${stuff} make ${per * c} ${made}. How many cups of ${stuff} do you need for ${per * d} ${made}?`,
      num(d, 'cups'), { c, x: per * c, y: per * d }, table([[`cups of ${stuff}`, c, '?'], [made, per * c, per * d]]));
  }, ({ c, x, y }) => num(cross(x, c, y), 'cups')),

  // ---- 4 Unit Rates ----
  unitPrice('r-rate-price', [['notebook', 'notebooks'], ['shirt', 'shirts'], ['ticket', 'tickets'], ['pound of rice', 'pounds of rice'], ['game', 'games']], 9, (r) => 100 * int(r, 2, 25)),
  speed('r-rate-speed', 70, 9),
  type('r-rate-words', 4, (r) => {
    const [verb, thing] = pick(r, [['type', 'words'], ['print', 'pages'], ['pack', 'boxes'], ['read', 'words'], ['pump', 'gallons']]);
    const v = int(r, 12, 95);
    const t = int(r, 3, 9);
    return Q(`You ${verb} ${big(v * t)} ${thing} in ${t} minutes. How many ${thing} per minute?`, num(v, `${thing} per minute`),
      { n: v * t, t, thing });
  }, ({ n, t, thing }) => num(F(n, t), `${thing} per minute`)),
  unitPrice('r-rate-cents', [['can', 'cans'], ['egg', 'eggs'], ['pencil', 'pencils'], ['banana', 'bananas'], ['sticker', 'stickers']], 12, (r) => 5 * int(r, 3, 19)),
  type('r-rate-better', 4, (r) => {
    const thing = pick(r, ['bars', 'cans', 'pens', 'rolls', 'cups']);
    const a = int(r, 3, 8);
    const b = a + int(r, 1, 6);
    const low = 5 * int(r, 8, 60); // cents each
    const [x, y] = order(r, low, low + 5 * int(r, 2, 20));
    return Q(`Which is the better buy: ${a} ${thing} for ${cash(a * x)} or ${b} ${thing} for ${cash(b * y)}? Type the price of 1 at the better buy.`,
      dollars(F(Math.min(x, y), 100)), { a, b, ta: a * x, tb: b * y });
  }, ({ a, b, ta, tb }) => dollars(ta * b < tb * a ? F(ta, 100 * a) : F(tb, 100 * b))),

  // ---- 5 Tape Diagrams ----
  tapePart('r-tape-larger', 9, 15, true),
  tapeGroup('r-tape-group', 7, 12),
  type('r-tape-other', 5, (r) => {
    const [a, b] = coprimePair(r, 2, 9);
    const u = int(r, 2, 12);
    return Q(`A ratio is ${a} : ${b}. The second amount is ${b * u}. What is the first amount?`, num(a * u), { a, b, y: b * u },
      tape([['First', a, Array(a).fill('?')], ['Second', b, [], `= ${b * u}`]]));
  }, ({ a, b, y }) => num(cross(b, a, y))),
  type('r-tape-total', 5, (r) => {
    const [x, y] = pick(r, MIXES);
    const [a, b] = coprimePair(r, 2, 9);
    const u = int(r, 2, 9);
    return Q(`A mix uses ${x} and ${y} in the ratio ${a} : ${b}. You use ${a * u} cups of ${x}. How many cups of mix do you make in all?`,
      num((a + b) * u, 'cups'), { a, b, x: a * u }, tape([[x, a], [y, b]], { note: `${x} = ${a * u} cups` }));
  }, ({ a, b, x }) => num(x + (x / a) * b, 'cups')),
  type('r-tape-more', 5, (r) => {
    const [p, q] = twoNames(r);
    const [m, n] = coprimePair(r, 1, 8);
    const [a, b] = [Math.max(m, n), Math.min(m, n)];
    const u = int(r, 2, 15);
    const extra = (a - b) * u;
    return Q(`${p} and ${q} share money in a ${a} : ${b} ratio. ${p} has $${extra} more than ${q}. How much does ${p} have?`,
      dollars(F(a * u)), { a, b, extra }, tape([[p, a], [q, b]], { note: `${p} has $${extra} more` }));
  }, ({ a, b, extra }) => dollars(cross(a - b, a, extra))),
];

// =====================================================================
// Expert
// =====================================================================
const H = [
  // ---- 0 Ratios ----
  type('h-ratio-rest', 0, (r) => {
    const [who, x, y, xs, ys] = pick(r, [
      ['students', 'walk to school', 'ride', 'walkers', 'riders'],
      ['students', 'sing in the choir', 'play in the band', 'singers', 'band players'],
      ['campers', 'swim', 'hike', 'swimmers', 'hikers'],
      ['dancers', 'do tap', 'do ballet', 'tap dancers', 'ballet dancers'],
    ]);
    const [m, n] = coprimePair(r, 2, 11);
    const g = int(r, 3, 9);
    return Q(`There are ${g * (m + n)} ${who}. ${g * m} ${x} and the rest ${y}. What is the ratio of ${xs} to ${ys} in simplest form?`,
      ratio(m, n), { total: g * (m + n), a: g * m });
  }, ({ total, a }) => simplestRatio(a, total - a)),
  type('h-ratio-fraction', 0, (r) => {
    const g = pick(r, GROUPS);
    const [a, b] = coprimePair(r, 2, 15);
    const second = r() < 0.5;
    return Q(`The ratio of ${g[0]} to ${g[1]} is ${a} : ${b}. What fraction of all the ${g[4]} are ${second ? g[1] : g[0]}?`,
      frac(F(second ? b : a, a + b)), { a, b, second });
  }, ({ a, b, second }) => frac(div(F(second ? b : a), F(b + a)))),
  type('h-ratio-shelter', 0, (r) => {
    const g = pick(r, GROUPS);
    const [a, b] = coprimePair(r, 2, 13);
    if (a >= b) return null;
    return Q(`A group has only ${g[0]} and ${g[1]}. ${a}/${b} of the group are ${g[0]}. What is the ratio of ${g[0]} to ${g[1]}?`,
      ratio(a, b - a), { a, b });
  }, ({ a, b }) => {
    const part = F(a, b);
    return ratio(part.n, part.d - part.n);
  }),
  type('h-ratio-possible', 0, (r) => {
    const g = pick(r, GROUPS);
    const [a, b] = coprimePair(r, 2, 9);
    const low = int(r, 25, 150);
    const ans = (Math.floor(low / (a + b)) + 1) * (a + b);
    return Q(`The ratio of ${g[0]} to ${g[1]} is ${a} : ${b}. What is the smallest possible total number of ${g[4]} that is more than ${low}?`,
      num(ans), { a, b, low });
  }, ({ a, b, low }) => num(count(low + 1, (t) => t % (a + b) === 0))),
  type('h-ratio-unwhole', 0, (r) => {
    if (r() < 0.5) {
      const x = 10 * int(r, 0, 4) + 5; // tenths, like 1.5
      const y = r() < 0.5 ? 10 * int(r, 1, 9) : 10 * int(r, 0, 4) + 5;
      if (x === y) return null;
      const [m, n] = simplest(x, y);
      return Q(`Write ${dec(F(x, 10))} : ${dec(F(y, 10))} as a ratio of whole numbers in simplest form.`, ratio(m, n), { x, y, d: 10 });
    }
    const x = 4 * int(r, 1, 4) + pick(r, [1, 2, 3]); // quarters
    const y = 4 * int(r, 1, 3) + pick(r, [1, 2, 3]);
    if (x === y) return null;
    const [m, n] = simplest(x, y);
    return Q(`Write ${toMixed(F(x, 4))} : ${toMixed(F(y, 4))} as a ratio of whole numbers in simplest form.`, ratio(m, n), { x, y, d: 4 });
  }, ({ x, y, d }) => {
    const q = div(F(x, d), F(y, d));
    return ratio(q.n, q.d);
  }),
  type('h-ratio-join', 0, (r) => {
    const [x, y] = pick(r, [['boys', 'girls'], ['adults', 'kids'], ['drummers', 'singers'], ['cats', 'dogs']]);
    const [m, n] = coprimePair(r, 1, 9);
    const [a, b] = [Math.min(m, n), Math.max(m, n)];
    const u = int(r, 2, 12);
    const join = (b - a) * u;
    return Q(`The ratio of ${x} to ${y} is ${a} : ${b}. Then ${join} more ${x} join, and the ratio becomes 1 : 1. How many ${y} are there?`,
      num(b * u, y), { a, b, join, y });
  }, ({ a, b, join, y }) => num(count(1, (t) => t * b % a === 0 && t * b / a - t === join) * b / a, y)),

  // ---- 1 GCF & LCM ----
  type('h-gcf-three', 1, (r) => {
    const g = int(r, 6, 25);
    const set = [int(r, 2, 4), int(r, 5, 6), int(r, 7, 11)];
    if (gcfByTrying(...set) !== 1) return null;
    const [a, b, c] = set.map((m) => m * g);
    return Q(`What is the GCF of ${a}, ${b} and ${c}?`, num(g), { a, b, c });
  }, ({ a, b, c }) => num(gcfByTrying(gcfByTrying(a, b), c))),
  type('h-lcm-three', 1, (r) => {
    const a = int(r, 3, 6);
    const b = int(r, 7, 10);
    const c = int(r, 11, 16);
    const m = lcmByTrying(a, b, c);
    if (m > 400 || m === c) return null;
    return Q(`What is the LCM of ${a}, ${b} and ${c}?`, num(m), { a, b, c });
  }, ({ a, b, c }) => num(count(1, (k) => k % a === 0 && k % b === 0 && k % c === 0))),
  type('h-bus', 1, (r) => {
    const [thing, verb] = pick(r, [['Bus', 'leaves'], ['Train', 'leaves'], ['Bell', 'rings'], ['Light', 'blinks']]);
    const a = int(r, 6, 24);
    const b = int(r, 6, 30);
    const m = lcmByTrying(a, b);
    if (a === b || m === Math.max(a, b) || m > 240) return null;
    return Q(`${thing} A ${verb} every ${a} minutes. ${thing} B ${verb} every ${b} minutes. They go at the same time now. In how many minutes will they next go together?`,
      num(m, 'minutes'), { a, b });
  }, ({ a, b }) => num(count(1, (k) => (k * b) % a === 0) * b, 'minutes')),
  type('h-gcf-lcm-other', 1, (r) => {
    const g = int(r, 3, 15);
    const [m, n] = coprimePair(r, 2, 9);
    return Q(`Two numbers have a GCF of ${g} and an LCM of ${big(g * m * n)}. One number is ${g * m}. What is the other number?`,
      num(g * n), { g, l: g * m * n, x: g * m });
  }, ({ g, l, x }) => num(count(1, (y) => gcfByTrying(x, y) === g && lcmByTrying(x, y) === l))),
  type('h-tiles', 1, (r) => {
    const g = int(r, 4, 18);
    const [m, n] = coprimePair(r, 2, 9);
    const [w, h] = [g * Math.max(m, n), g * Math.min(m, n)];
    return Q(`A floor is ${w} in by ${h} in. You cover it with the biggest square tiles that fit with no cutting. How many tiles do you need?`,
      num(m * n, 'tiles'), { w, h }, rectShape(w, h, { lw: `${w} in`, lh: `${h} in` }));
  }, ({ w, h }) => num((w * h) / gcfByTrying(w, h) ** 2, 'tiles')),

  // ---- 2 Equivalent Ratios ----
  missingTerm('h-eq-first', 15, 15, true),
  type('h-eq-decimal', 2, (r) => {
    const a = 10 * int(r, 1, 7) + 5; // tenths
    const b = int(r, 2, 9);
    const k = pick(r, [2, 4, 6, 8, 10, 12]);
    return Q(`${dec(F(a, 10))} : ${b} = ${(a * k) / 10} : ?`, num(b * k), { a, b, c: (a * k) / 10 });
  }, ({ a, b, c }) => num(div(mul(F(b), F(c)), F(a, 10)))),
  type('h-eq-scoops', 2, (r) => {
    const [thing, x] = pick(r, [['scoops of mix', 'water'], ['spoons of honey', 'tea'], ['scoops of fruit', 'milk'], ['spoons of soap', 'water']]);
    const b = pick(r, [2, 4, 5]);
    const a = int(r, 2, 9);
    const c = int(r, 3, 19);
    if (a === b || (a * c) % b === 0) return null;
    return Q(`A recipe uses ${a} ${thing} for every ${b} cups of ${x}. How many ${thing} go with ${c} cups of ${x}?`,
      num(F(a * c, b), thing.split(' ')[0]), { a, b, c, unit: thing.split(' ')[0] });
  }, ({ a, b, c, unit }) => num(mul(F(a, b), F(c)), unit)),
  type('h-eq-middle', 2, (r) => {
    const k = int(r, 1, 4);
    const [m, n] = coprimePair(r, 1, 9);
    const [a, c] = [k * Math.min(m, n) ** 2, k * Math.max(m, n) ** 2];
    if (c > 200) return null;
    return Q(`${a} : x = x : ${c}. What is x?`, num(k * m * n), { a, c });
  }, ({ a, c }) => num(count(1, (x) => x * x === a * c))),
  type('h-eq-sum', 2, (r) => {
    const [a, b] = coprimePair(r, 2, 11);
    const u = int(r, 3, 15);
    const second = r() < 0.5;
    return Q(`a : b = ${a} : ${b} and a + b = ${(a + b) * u}. What is ${second ? 'b' : 'a'}?`,
      num((second ? b : a) * u), { m: a, n: b, s: (a + b) * u, second }, tape([['a', a], ['b', b]], { tot: (a + b) * u }));
  }, ({ m, n, s, second }) => num(cross(m + n, second ? n : m, s))),

  // ---- 3 Ratio Tables ----
  type('h-table-decimal', 3, (r) => {
    const t = pick(r, [15, 25, 35, 45, 12, 16, 24]); // tenths per 1
    const a = 2 * int(r, 1, 5) + 1;
    const b = int(r, 4, 15);
    if (a === b) return null;
    const v = F(t * a, 10);
    return Q(`A ratio table shows ${a} → ${dec(v)}. What goes with ${b}?`, num(F(t * b, 10)), { a, b, t },
      table([['', a, b], ['', dec(v), '?']]));
  }, ({ a, b, t }) => num(div(mul(F(t * a, 10), F(b)), F(a)))),
  type('h-table-swim', 3, (r) => {
    const [who, thing] = pick(r, [['A swimmer does', 'laps'], ['A machine makes', 'parts'], ['A baker makes', 'rolls'], ['A runner does', 'laps']]);
    const [v, t] = coprimePair(r, 2, 7);
    const [k, m] = coprimePair(r, 2, 9);
    return Q(`${who} ${v * k} ${thing} in ${t * k} minutes. How many ${thing} in ${t * m} minutes?`, num(v * m, thing),
      { n: v * k, t: t * k, u: t * m, thing }, table([[thing, v * k, '?'], ['minutes', t * k, t * m]]));
  }, ({ n, t, u, thing }) => num(cross(t, n, u), thing)),
  type('h-table-missing-x', 3, (r) => {
    const [p, q] = pick(r, [[2, 3], [2, 5], [4, 5], [5, 2], [3, 2], [4, 3], [5, 4], [4, 7], [3, 4], [3, 5]]);
    const ks = [int(r, 1, 4), int(r, 5, 8), int(r, 9, 15)];
    const [x1, x2, x3] = ks.map((k) => k * p);
    const [y1, y2, y3] = ks.map((k) => k * q);
    return Q(`In a ratio table, x is ${x1}, ${x2} and a missing number. y is ${y1}, ${y2} and ${y3}. What is the missing x?`,
      num(x3), { x1, y1, y3 }, table([['x', x1, x2, '?'], ['y', y1, y2, y3]]));
  }, ({ x1, y1, y3 }) => num(cross(y1, x1, y3))),
  type('h-table-flour', 3, (r) => {
    const stuff = pick(r, ['flour', 'rice', 'soup', 'juice', 'oats']);
    const c = int(r, 3, 9);
    const n = pick(r, [4, 6, 8, 10, 12]);
    const k = pick(r, [3, 5, 7]); // halves: 1.5, 2.5, 3.5
    const v = F(c * k, 2);
    return Q(`${c} cups of ${stuff} serve ${n} people. How many cups of ${stuff} serve ${(n * k) / 2} people?`, num(v, 'cups'),
      { c, n, m: (n * k) / 2 }, table([[`cups of ${stuff}`, c, '?'], ['people', n, (n * k) / 2]]));
  }, ({ c, n, m }) => num(cross(n, c, m), 'cups')),
  type('h-table-copier', 3, (r) => {
    const v = 2 * int(r, 8, 30); // pages per minute
    const a = 2 * int(r, 0, 3) + 1; // halves of a minute
    const b = int(r, 4, 12);
    const first = F(a, 2);
    return Q(`A copier prints ${(v * a) / 2} pages in ${dec(first)} ${a === 1 ? 'minute' : 'minutes'}. How many pages in ${b} minutes?`,
      num(v * b, 'pages'), { pages: (v * a) / 2, a, b }, table([['pages', (v * a) / 2, '?'], ['minutes', dec(first), b]]));
  }, ({ pages, a, b }) => num(div(F(pages * b), F(a, 2)), 'pages')),

  // ---- 4 Unit Rates ----
  type('h-rate-mph', 4, (r) => {
    const verb = pick(r, ['walk', 'jog', 'skate', 'bike']);
    const d = pick(r, [2, 3, 4, 5, 6, 8]);
    const t = F(int(r, 1, d - 1), d);
    const v = int(r, 2, 12);
    const miles = mul(F(v), t);
    return Q(`You ${verb} ${toMixed(miles)} ${miles.n > miles.d ? 'miles' : 'mile'} in ${toMixed(t)} hour. What is your speed in miles per hour?`,
      num(v, 'miles per hour'), { mn: miles.n, md: miles.d, tn: t.n, td: t.d });
  }, ({ mn, md, tn, td }) => num(F(mn * td, md * tn), 'miles per hour')),
  type('h-rate-better', 4, (r) => {
    const a = 2 * int(r, 4, 12);
    const b = a + 2 * int(r, 2, 8);
    const x = int(r, 8, 45); // cents per ounce
    const y = x + pick(r, [-3, -2, -1, 1, 2, 3]);
    return Q(`Which is the better buy: ${a} oz for ${cash(a * x)} or ${b} oz for ${cash(b * y)}? Type the price for 1 oz at the better buy.`,
      dollars(F(Math.min(x, y), 100)), { a, b, ta: a * x, tb: b * y });
  }, ({ a, b, ta, tb }) => dollars(ta * b < tb * a ? F(ta, 100 * a) : F(tb, 100 * b))),
  type('h-rate-earn', 4, (r) => {
    const rate = 25 * int(r, 30, 90); // cents
    const h = 2 * int(r, 2, 5);
    const k = h + int(r, 3, 15);
    return Q(`You earn ${cash(rate * h)} in ${h} hours. At that rate, how much do you earn in ${k} hours?`, dollars(F(rate * k, 100)),
      { total: rate * h, h, k });
  }, ({ total, h, k }) => dollars(cross(h * 100, total, k))),
  type('h-rate-gas', 4, (r) => {
    const mpg = int(r, 18, 45);
    const g = int(r, 4, 12);
    const h = int(r, 5, 20);
    if (g === h) return null;
    return Q(`A car goes ${big(mpg * g)} miles on ${g} gallons. How many gallons does it need for ${big(mpg * h)} miles?`,
      num(h, 'gallons'), { d: mpg * g, g, e: mpg * h });
  }, ({ d, g, e }) => num(cross(d, g, e), 'gallons')),
  type('h-rate-batch', 4, (r) => {
    const [stuff, made] = pick(r, [['sugar', 'batch'], ['flour', 'batch'], ['soil', 'garden'], ['paint', 'wall']]);
    const [p, q] = pick(r, [[1, 2], [1, 3], [2, 3], [3, 4], [1, 4], [2, 5], [3, 5], [4, 5]]);
    const whole = pick(r, [F(1, 2), F(3, 4), F(2, 3), F(3, 2), F(5, 4), F(2), F(5, 2), F(3), F(4, 5), F(5, 3), F(7, 4)]);
    const used = mul(whole, F(p, q));
    if (used.d > 12) return null; // no measures like 1/20 cup
    return Q(`${toMixed(used)} cup of ${stuff} is enough for ${p}/${q} of a ${made}. How many cups does 1 whole ${made} need?`
      .replace(/^((\d+ )\d+\/\d+|[2-9]|\d\d+) cup /, '$1 cups '),
      frac(whole, whole.n > whole.d ? 'cups' : 'cup'), { un: used.n, ud: used.d, p, q });
  }, ({ un, ud, p, q }) => {
    const v = F(un * q, ud * p);
    return frac(v, v.n > v.d ? 'cups' : 'cup');
  }),
  type('h-rate-runners', 4, (r) => {
    const fast = int(r, 4, 15); // meters per second
    const [x, y] = order(r, fast, fast - int(r, 1, 3));
    const s = 10 * int(r, 4, 12);
    const min = int(r, 3, 8);
    return Q(`Runner A goes ${big(x * s)} m in ${s} seconds. Runner B goes ${big(y * min * 60)} m in ${min} minutes. How many meters per second does the faster runner go?`,
      num(Math.max(x, y), 'meters per second'), { da: x * s, s, db: y * min * 60, min });
  }, ({ da, s, db, min }) => num(da * min * 60 > db * s ? F(da, s) : F(db, min * 60), 'meters per second')),

  // ---- 5 Tape Diagrams ----
  type('h-tape-diff-total', 5, (r) => {
    const [m, n] = coprimePair(r, 1, 11);
    const [a, b] = [Math.max(m, n), Math.min(m, n)];
    const u = int(r, 3, 15);
    const diff = (a - b) * u;
    return Q(`A ratio is ${a} : ${b}. The difference between the amounts is ${diff}. What is the total?`, num((a + b) * u), { a, b, diff },
      tape([['First', a], ['Second', b]], { note: `difference = ${diff}` }));
  }, ({ a, b, diff }) => num(cross(a - b, a + b, diff))),
  type('h-tape-three', 5, (r) => {
    const parts = [int(r, 1, 4), int(r, 2, 6), int(r, 5, 9)].sort((x, y) => x - y);
    if (new Set(parts).size < 3) return null;
    const u = int(r, 3, 12);
    const total = parts.reduce((x, y) => x + y) * u;
    const w = int(r, 0, 2);
    return Q(`3 friends share $${total} in the ratio ${parts.join(' : ')}. How much is the ${['smallest', 'middle', 'largest'][w]} share?`,
      dollars(F(parts[w] * u)), { x: parts[0], y: parts[1], z: parts[2], total, w }, tape(parts.map((k) => ['', k]), { tot: `$${total}` }));
  }, ({ x, y, z, total, w }) => dollars(cross(x + y + z, [x, y, z][w], total))),
  type('h-tape-roses', 5, (r) => {
    const g = pick(r, GROUPS);
    const [m, n] = coprimePair(r, 1, 9);
    const [a, b] = [Math.min(m, n), Math.max(m, n)];
    const u = int(r, 3, 12);
    const diff = (b - a) * u;
    return Q(`The ratio of ${g[0]} to ${g[1]} is ${a} : ${b}. There are ${diff} more ${g[1]} than ${g[0]}. How many ${g[4]} are there in all?`,
      num((a + b) * u, g[4]), { a, b, diff, all: g[4] }, tape([[g[0], a], [g[1], b]], { note: `${diff} more ${g[1]}` }));
  }, ({ a, b, diff, all }) => num(cross(b - a, a + b, diff), all)),
  type('h-tape-most', 5, (r) => {
    const [x, y] = pick(r, MIXES);
    const [a, b] = coprimePair(r, 2, 7);
    const k = int(r, 2, 8);
    const spare = k + int(r, 1, 3);
    const firstShort = r() < 0.5;
    const have = firstShort ? [a * k, b * spare] : [a * spare, b * k];
    return Q(`A mix is ${a} cups of ${x} for every ${b} cups of ${y}. You have ${have[0]} cups of ${x} and ${have[1]} cups of ${y}. What is the most mix you can make, in cups?`,
      num((a + b) * k, 'cups'), { a, b, hx: have[0], hy: have[1] });
  }, ({ a, b, hx, hy }) => {
    // Compare how far each ingredient goes, then scale the whole mix by the smaller one.
    const short = hx * b < hy * a ? F(hx, a) : F(hy, b);
    return num(mul(short, F(a + b)), 'cups');
  }),
  type('h-tape-gain', 5, (r) => {
    const [p, q] = twoNames(r);
    const [m, n] = coprimePair(r, 1, 9);
    const [a, b] = [Math.min(m, n), Math.max(m, n)];
    const u = int(r, 2, 12);
    const gain = (b - a) * u;
    const thing = pick(r, ['cards', 'stamps', 'coins', 'shells']);
    return Q(`${p} and ${q} have ${thing} in the ratio ${a} : ${b}. ${p} gets ${gain} more, and now they have the same number. How many ${thing} does ${q} have?`,
      num(b * u, thing), { a, b, gain, thing }, tape([[p, a], [q, b]]));
  }, ({ a, b, gain, thing }) => num(cross(b - a, b, gain), thing)),
  type('h-tape-give', 5, (r) => {
    const [p, q] = twoNames(r);
    const [m, n] = coprimePair(r, 1, 9);
    const [a, b] = [Math.max(m, n), Math.min(m, n)];
    const u = int(r, 2, 12);
    if (((a - b) * u) % 2) return null;
    const give = ((a - b) * u) / 2;
    if (give < 2) return null;
    const thing = pick(r, ['stickers', 'cards', 'marbles', 'coins']);
    return Q(`${p} and ${q} have ${thing} in a ${a} : ${b} ratio. ${p} gives ${q} ${give} ${thing}, and now they have the same number. How many ${thing} did ${p} have at first?`,
      num(a * u, thing), { a, b, give, thing }, tape([[p, a], [q, b]]));
  }, ({ a, b, give, thing }) => num(cross(a - b, a, 2 * give), thing)),
];

export const TYPES = { b: B, r: R, h: H };
