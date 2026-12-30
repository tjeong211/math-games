// Unit 3 (Rates and Percents) question types, based on the Jeopardy games u3b, u3 and u3h.
// Categories: 0 Converting Measurements, 1 Speed and Unit Price, 2 Using Unit Rates,
// 3 What Is a Percent, 4 Finding the Percent, 5 Part or Whole.
//
// p keeps the given numbers as whole numbers (money in cents, decimals in tenths or hundredths).
// make() works from the unit rate or factor; check() works again from p another way
// (base units, cross products, 1% at a time).
import { F, add, sub, mul, div, eq, toDecimal, toMixed, fromDecimalString } from '../frac.js';
import { int, pick, money, objs, table, tape, dnl, pct, fbar, hgrid } from './util.js';

// ---------- numbers and text ----------
const big = (n) => n.toLocaleString('en-US');
function decText(v) {
  const [w, f] = toDecimal(v, 3).split('.');
  return big(Number(w)) + (f ? `.${f}` : '');
}
const D = (k, places) => F(k, 10 ** places);
const s = (k, places) => decText(D(k, places));
function dollarText(v) {
  if (v.d === 1) return `$${big(v.n)}`;
  const [w, c] = money(v).slice(1).split('.');
  return `$${big(Number(w))}.${c}`;
}
const cash = (cents) => dollarText(F(cents, 100));
const an = (t) => (/^\$?(8|1[18](?![\d,]))/.test(t) ? 'An' : 'A');
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const NAMES = ['Ana', 'Leo', 'Mia', 'Sam', 'Kai', 'Max', 'Eli', 'Zoe', 'Ben', 'Omar', 'Rosa', 'Jo'];
const name = (r) => pick(r, NAMES);
const many = (n, [one, more]) => `${big(n)} ${n === 1 ? one : more}`;

// ---------- answers ----------
// unit: a string shown as is, or [one, more].
function num(v, unit = '') {
  const u = Array.isArray(unit) ? unit[eq(v, F(1)) ? 0 : 1] : unit;
  return { show: decText(v) + (u && ` ${u}`), kind: 'num', v };
}
const dollars = (v) => ({ show: dollarText(v), kind: 'num', v });
const percent = (v) => ({ show: `${decText(v)}%`, kind: 'num', v });

// ---------- leak guard ----------
// make() draws numbers again until the answer is not written in the text or any picture label.
function picLabels(pic) {
  if (!pic) return [];
  if (pic.t === 'dnl') return pic.p.flatMap((row) => [row[1], row[2]]);
  if (pic.t === 'table') return pic.r.flat();
  if (pic.t === 'tape') return [...pic.r.flatMap((row) => [row[0], ...(row[2] || []), row[3]]), pic.tot, pic.note].filter(Boolean);
  if (pic.t === 'objs') return pic.r.map((row) => row[0]);
  if (pic.t === 'fbar') return pic.l ? [pic.l] : [];
  if (pic.t === 'hgrid') return [];
  throw new Error(`no labels for ${pic.t}`);
}
const NUMBER = /\d+(?:,\d{3})*(?:\.\d+)?|\.\d+/g;
function leaks({ text, pic, answer }) {
  return [text, ...picLabels(pic)].some((w) => (String(w).match(NUMBER) || []).some((n) => {
    const v = fromDecimalString(n.replaceAll(',', ''));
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

// ---------- units ----------
const UNIT = {
  in: ['inch', 'inches'], ft: ['foot', 'feet'], yd: ['yard', 'yards'], mi: ['mile', 'miles'],
  s: ['second', 'seconds'], min: ['minute', 'minutes'], h: ['hour', 'hours'], day: ['day', 'days'], wk: ['week', 'weeks'],
  c: ['cup', 'cups'], pt: ['pint', 'pints'], qt: ['quart', 'quarts'], gal: ['gallon', 'gallons'],
  oz: ['ounce', 'ounces'], lb: ['pound', 'pounds'], ton: ['ton', 'tons'],
  mm: ['mm', 'mm'], cm: ['cm', 'cm'], m: ['m', 'm'], km: ['km', 'km'],
  g: ['g', 'g'], kg: ['kg', 'kg'], mL: ['mL', 'mL'], L: ['L', 'L'],
};
// make(): how many small units in one big unit.
const FACTOR = {
  'ft in': 12, 'yd ft': 3, 'yd in': 36, 'mi ft': 5280, 'h min': 60, 'min s': 60, 'day h': 24, 'wk day': 7,
  'gal qt': 4, 'qt pt': 2, 'pt c': 2, 'qt c': 4, 'gal pt': 8, 'lb oz': 16, 'ton lb': 2000,
  'cm mm': 10, 'm cm': 100, 'km m': 1000, 'kg g': 1000, 'L mL': 1000,
};
// check(): the size of each unit in the smallest unit of its kind.
const SIZE = {
  in: 1, ft: 12, yd: 36, mi: 63360, s: 1, min: 60, h: 3600, day: 86400, wk: 604800,
  c: 1, pt: 2, qt: 4, gal: 16, oz: 1, lb: 16, ton: 32000,
  mm: 1, cm: 10, m: 1000, km: 1000000, g: 1, kg: 1000, mL: 1, L: 1000,
};
const inUnit = (n, from, to) => F(n * SIZE[from], SIZE[to]);

// "3 feet = ? inches". pairs: [big, small, lo, hi] with lo..hi counted in the big unit.
const toSmall = (id, pairs) => type(id, 0, (r) => {
  const [a, b, lo, hi] = pick(r, pairs);
  const n = int(r, lo, hi);
  return Q(`${many(n, UNIT[a])} = ? ${UNIT[b][1]}`, num(F(n * FACTOR[`${a} ${b}`]), UNIT[b]), { n, a, b });
}, ({ n, a, b }) => num(inUnit(n, a, b), UNIT[b]));
// "36 inches = ? feet". step: the big-unit amount is a whole number of 1/step.
const toBig = (id, pairs, step = 1) => type(id, 0, (r) => {
  const [a, b, lo, hi] = pick(r, pairs);
  const k = int(r, lo * step, hi * step);
  const f = FACTOR[`${a} ${b}`];
  if ((k * f) % step || (step > 1 && k % step === 0)) return null;
  const n = (k * f) / step;
  return Q(`${many(n, UNIT[b])} = ? ${UNIT[a][1]}`, num(F(k, step), UNIT[a]), { n, a, b });
}, ({ n, a, b }) => num(inUnit(n, b, a), UNIT[a]));

// ---------- shared story shapes ----------
const GOODS = [['pen', 'pens', '🖊️'], ['pencil', 'pencils', '✏️'], ['eraser', 'erasers', '🧽'], ['cookie', 'cookies', '🍪'], ['apple', 'apples', '🍎'], ['juice box', 'juice boxes', '🧃'], ['sticker', 'stickers', '⭐'], ['banana', 'bananas', '🍌']];
const MOVERS = [['A car', 20, 65], ['A bus', 15, 50], ['A train', 40, 90], ['A boat', 8, 30], ['A bike', 6, 18]];

// "n items cost $c. Price of one?" cents(r) gives the price of one in cents.
const unitPrice = (id, cents, withPic) => type(id, 1, (r) => {
  const [one, more, icon] = pick(r, GOODS);
  const n = int(r, 2, 9);
  const c = cents(r);
  return Q(`${n} ${more} cost ${cash(n * c)}. What is the price per ${one}?`, dollars(D(c, 2)), { t: n * c, n },
    withPic ? objs([[`${cash(n * c)} in all`, icon, n]]) : null);
}, ({ t, n }) => dollars(F(t, n * 100)));

const speed = (id, lo, hi) => type(id, 1, (r) => {
  const [who, a, b] = pick(r, MOVERS);
  const v = int(r, a, b);
  const t = int(r, lo, hi);
  return Q(`${who} goes ${v * t} miles in ${t} hours. What is its speed in miles per hour?`, num(F(v), 'miles per hour'), { d: v * t, t },
    dnl('miles', 'hours', [[0, '0', '0'], [1, '?', '1'], [t, big(v * t), t]]));
}, ({ d, t }) => num(F(d, t), 'miles per hour'));

// Better buy: two packs, type the lower price for one.
function betterBuy(id, goods, price) {
  return type(id, 1, (r) => {
    const [thing, things] = pick(r, goods);
    const n1 = int(r, 2, 6);
    const n2 = n1 + int(r, 1, 6);
    const [c1, c2] = price(r);
    if (c1 === c2) return null;
    return Q(`Pack A: ${n1} ${things} for ${cash(n1 * c1)}. Pack B: ${n2} ${things} for ${cash(n2 * c2)}. What is the price per ${thing} of the better buy?`,
      dollars(D(Math.min(c1, c2), 2)), { n1, t1: n1 * c1, n2, t2: n2 * c2 });
  }, ({ n1, t1, n2, t2 }) => (t1 * n2 < t2 * n1 ? dollars(F(t1, n1 * 100)) : dollars(F(t2, n2 * 100))));
}

// "What is p% of w?" pcts: percents to choose from; whole(r): the number.
const percentOf = (id, cat, pcts, whole, picture) => type(id, cat, (r) => {
  const p = pick(r, pcts);
  const w = whole(r);
  const v = F(p * w, 100);
  if (v.d > 10) return null;
  return Q(`What is ${p}% of ${big(w)}?`, num(v), { p, w }, picture ? picture(p, w) : null);
}, ({ p, w }) => num(mul(D(p, 2), F(w))));
// Points go left to right, so pic.js keeps each label over its own mark.
const lineFor = (p, w) => pct([[0, null, '0'], [p, null, '?'], [100, null, big(w)]].sort((x, y) => x[0] - y[0]), { m: Math.max(100, p) });

// "x is p% of what number?"
const wholeFrom = (id, pcts, lo, hi, picture) => type(id, 5, (r) => {
  const p = pick(r, pcts);
  const w = int(r, lo, hi);
  if ((p * w) % 100) return null;
  const part = (p * w) / 100;
  return Q(`${p}% of a number is ${part}. What is the number?`, num(F(w)), { p, part }, picture ? picture(p, part) : null);
}, ({ p, part }) => num(F(part * 100, p)));

// part out of whole, as a percent. dens: wholes to choose from. text(part, whole, r).
const findPercent = (id, dens, text, picture) => type(id, 4, (r) => {
  const w = pick(r, dens);
  const x = int(r, 1, w - 1);
  const v = F(100 * x, w);
  if (v.d > 2) return null;
  return Q(text(x, w, r), percent(v), { x, w }, picture ? picture(x, w) : null);
}, ({ x, w }) => percent(div(F(x), D(w, 2))));

const fracPercent = (id, dens) => {
  const all = dens.flatMap((d) => [...Array(d - 1).keys()].map((k) => [k + 1, d])).filter(([n, d]) => gcd(n, d) === 1);
  return type(id, 3, (r) => {
    const [n, d] = pick(r, all);
    return Q(`Write ${n}/${d} as a percent.`, percent(F(100 * n, d)), { n, d });
  }, ({ n, d }) => percent(mul(F(n, d), F(100))));
};

const gridShaded = (id, not) => type(id, 3, (r) => {
  const n = int(r, 3, 97);
  return Q(`What percent of the grid is ${not ? 'NOT ' : ''}shaded?`,
    percent(F(not ? 100 - n : n)), { n }, hgrid(n));
}, ({ n }) => percent(F(not ? [...Array(100).keys()].filter((k) => k >= n).length : n)));

// =====================================================================
// Beginner
// =====================================================================
const B = [
  // ---- 0 Converting Measurements ----
  toSmall('b-ft-in', [['ft', 'in', 2, 20], ['yd', 'ft', 2, 30]]),
  toSmall('b-time-small', [['h', 'min', 2, 12], ['min', 's', 2, 12], ['wk', 'day', 2, 20], ['day', 'h', 2, 6]]),
  toSmall('b-metric-small', [['m', 'cm', 2, 20], ['cm', 'mm', 2, 50], ['kg', 'g', 2, 9], ['L', 'mL', 2, 9]]),
  toSmall('b-cups-small', [['gal', 'qt', 2, 15], ['qt', 'pt', 2, 20], ['pt', 'c', 2, 20], ['lb', 'oz', 2, 6]]),
  toBig('b-to-big', [['ft', 'in', 2, 12], ['yd', 'ft', 2, 25], ['h', 'min', 2, 10]]),
  toBig('b-to-big-more', [['gal', 'qt', 2, 12], ['wk', 'day', 2, 12], ['m', 'cm', 2, 10], ['min', 's', 2, 10]]),

  // ---- 1 Speed and Unit Price ----
  speed('b-speed', 2, 5),
  unitPrice('b-price', (r) => 100 * int(r, 1, 6), true),
  type('b-walk-speed', 1, (r) => {
    const [verb, unit, lo, hi] = pick(r, [['walks', 'feet', 2, 6], ['runs', 'meters', 3, 9], ['swims', 'feet', 2, 5], ['skates', 'meters', 3, 8]]);
    const v = int(r, lo, hi);
    const t = int(r, 3, 20);
    return Q(`${name(r)} ${verb} ${v * t} ${unit} in ${t} seconds. How many ${unit} per second is that?`, num(F(v), `${unit} per second`), { d: v * t, t, unit });
  }, ({ d, t, unit }) => num(F(d, t), `${unit} per second`)),
  type('b-per-minute', 1, (r) => {
    const [verb, things] = pick(r, [['reads', 'pages'], ['types', 'words'], ['folds', 'towels'], ['packs', 'bags'], ['does', 'jumping jacks']]);
    const v = int(r, 2, 15);
    const t = int(r, 2, 10);
    return Q(`${name(r)} ${verb} ${v * t} ${things} in ${t} minutes. How many ${things} is that per minute?`, num(F(v), things), { d: v * t, t, things },
      table([[things, big(v * t), '?'], ['minutes', t, 1]]));
  }, ({ d, t, things }) => num(F(d, t), things)),
  betterBuy('b-better-buy', [['cup', 'cups'], ['pen', 'pens'], ['bar', 'bars'], ['muffin', 'muffins']], (r) => {
    const c = int(r, 3, 8);
    return [100 * c, 100 * (c + pick(r, [-2, -1, 1, 2]))];
  }),

  // ---- 2 Using Unit Rates ----
  type('b-earn', 2, (r) => {
    const [who, c, h] = [name(r), int(r, 3, 15), int(r, 2, 9)];
    return Q(`${who} earns $${c} per hour. How much does ${who} earn in ${h} hours?`, dollars(F(c * h)), { c, h },
      dnl('dollars', 'hours', [[0, '0', '0'], [1, c, '1'], [h, '?', h]]));
  }, ({ c, h }) => dollars(F(Array(h).fill(c).reduce((x, y) => x + y, 0)))),
  type('b-go-far', 2, (r) => {
    const [who, lo, hi] = pick(r, [['A walker', 2, 4], ['A bike', 6, 15], ['A car', 20, 60], ['A boat', 8, 25]]);
    const v = int(r, lo, hi);
    const t = int(r, 2, 9);
    return Q(`${who} goes ${v} miles per hour. How far does ${who === 'A walker' ? 'the walker' : 'it'} go in ${t} hours?`,
      num(F(v * t), UNIT.mi), { v, t }, dnl('miles', 'hours', [[0, '0', '0'], [1, v, '1'], [t, '?', t]]));
  }, ({ v, t }) => num(mul(F(v), F(t)), UNIT.mi)),
  type('b-buy', 2, (r) => {
    const [one, more, icon] = pick(r, GOODS);
    const c = int(r, 2, 9);
    const n = int(r, 2, 10);
    return Q(`One ${one} costs $${c}. How much do ${n} ${more} cost?`, dollars(F(c * n)), { c, n }, objs([[`$${c} each`, icon, n]]));
  }, ({ c, n }) => dollars(mul(F(c), F(n)))),
  type('b-per-day', 2, (r) => {
    const [verb, things] = pick(r, [['reads', 'pages'], ['does', 'squats'], ['draws', 'pictures'], ['saves', 'coins'], ['solves', 'puzzles']]);
    const who = name(r);
    const v = int(r, 3, 25);
    const d = int(r, 2, 9);
    return Q(`${who} ${verb} ${v} ${things} a day. How many ${things} is that in ${d} days?`, num(F(v * d), things), { v, d, things });
  }, ({ v, d, things }) => num(mul(F(v), F(d)), things)),
  type('b-price-scale', 2, (r) => {
    const [, more] = pick(r, GOODS);
    const n = int(r, 2, 5);
    const c = int(r, 1, 6);
    const m = int(r, 3, 12);
    if (m === n) return null;
    return Q(`${n} ${more} cost $${n * c}. How much do ${m} ${more} cost?`, dollars(F(m * c)), { n, t: n * c, m },
      table([['number', n, m], ['cost', `$${n * c}`, '?']]));
  }, ({ n, t, m }) => dollars(F(t * m, n))),
  type('b-hours-needed', 2, (r) => {
    const who = name(r);
    const c = int(r, 4, 15);
    const h = int(r, 2, 12);
    return Q(`${who} earns $${c} per hour. How many hours must ${who} work to earn $${c * h}?`, num(F(h), UNIT.h), { c, t: c * h });
  }, ({ c, t }) => num(F(t, c), UNIT.h)),

  // ---- 3 What Is a Percent ----
  gridShaded('b-grid', false),
  gridShaded('b-grid-not', true),
  type('b-bar-percent', 3, (r) => {
    const parts = pick(r, [4, 5, 10, 20]);
    const k = int(r, 1, parts - 1);
    return Q('What percent of the bar is shaded?', percent(F(100 * k, parts)), { k, parts }, fbar(1, parts, [k]));
  }, ({ k, parts }) => percent(F(k * (100 / parts)))),
  fracPercent('b-frac', [2, 4, 5, 10, 20]),
  percentOf('b-half', 3, [50], (r) => 2 * int(r, 2, 100), lineFor),
  percentOf('b-ten', 3, [10], (r) => 10 * int(r, 2, 99), lineFor),

  // ---- 4 Finding the Percent ----
  findPercent('b-out-of-small', [4, 5, 10, 20], (x, w) => `${x} out of ${w} = ?%`),
  findPercent('b-out-of-big', [20, 25, 50], (x, w) => `${x} out of ${w} = ?%`),
  findPercent('b-quiz', [4, 5, 10, 20, 25], (x, w, r) => `${name(r)} got ${x} out of ${w} questions right. What percent is that?`),
  findPercent('b-what-percent', [5, 10, 20, 25, 50], (x, w) => `${x} is what percent of ${w}?`),
  findPercent('b-boxes', [4, 5, 10], (x, w) => `${x} of the ${w} equal boxes ${x === 1 ? 'is' : 'are'} checked. What percent is that?`,
    (x, w) => tape([['', w, Array(x).fill('✓')]])),

  // ---- 5 Part or Whole ----
  percentOf('b-quarter', 5, [25], (r) => 4 * int(r, 2, 100), (p, w) => tape([['', 4, ['?']]], { tot: w })),
  percentOf('b-part', 5, [10, 20, 50], (r) => 10 * int(r, 2, 50), lineFor),
  wholeFrom('b-whole-half', [50], 4, 200, (p, part) => tape([['', 2, [part]]], { tot: '?' })),
  wholeFrom('b-whole-ten', [10], 20, 500, (p, part) => pct([[0, null, '0'], [p, null, big(part)], [100, null, '?']])),
  type('b-sale', 5, (r) => {
    const thing = pick(r, ['shirt', 'hat', 'ball', 'book', 'game', 'bag', 'kite']);
    const p = pick(r, [10, 50]);
    const c = 10 * int(r, 1, 20);
    return Q(`${an(`$${c}`)} $${c} ${thing} is ${p}% off. What is the sale price?`, dollars(F(c * (100 - p), 100)), { c, p });
  }, ({ c, p }) => dollars(sub(F(c), mul(F(c), D(p, 2))))),
  type('b-group', 5, (r) => {
    const [group, who, what] = pick(r, [['A class', 'students', 'walk to school'], ['A club', 'members', 'play chess'], ['A team', 'players', 'wear glasses'], ['A shelter', 'pets', 'are cats']]);
    const p = pick(r, [10, 25, 50]);
    const w = 20 * int(r, 1, 10);
    return Q(`${group} has ${w} ${who}. ${p}% of them ${what}. How many ${who} is that?`, num(F(p * w, 100), who), { p, w, who });
  }, ({ p, w, who }) => num(div(F(w), F(100, p)), who)),
];

// =====================================================================
// Intermediate
// =====================================================================
const kmMiles = (id, toMiles) => type(id, 0, (r) => {
  const k = int(r, 2, 40);
  const given = k * (toMiles ? 8 : 5);
  return Q(`8 km is about 5 miles. About how many ${toMiles ? 'miles' : 'km'} is ${given} ${toMiles ? 'km' : 'miles'}?`,
    num(F(k * (toMiles ? 5 : 8)), toMiles ? UNIT.mi : UNIT.km), { given });
}, ({ given }) => num(mul(F(given), toMiles ? F(5, 8) : F(8, 5)), toMiles ? UNIT.mi : UNIT.km));

const R = [
  // ---- 0 Converting Measurements ----
  toSmall('r-to-small', [['ft', 'in', 3, 30], ['yd', 'ft', 4, 60], ['gal', 'qt', 2, 40], ['lb', 'oz', 2, 20], ['h', 'min', 3, 24]]),
  toBig('r-to-big', [['ft', 'in', 2, 40], ['yd', 'ft', 4, 90], ['gal', 'qt', 3, 40], ['lb', 'oz', 2, 20], ['pt', 'c', 3, 50], ['day', 'h', 2, 15]]),
  toBig('r-metric-big', [['kg', 'g', 2, 30], ['km', 'm', 2, 30], ['L', 'mL', 2, 30], ['m', 'cm', 2, 90]]),
  toSmall('r-metric-small', [['kg', 'g', 3, 40], ['km', 'm', 3, 40], ['L', 'mL', 3, 40], ['m', 'cm', 11, 90]]),
  kmMiles('r-km-miles', true),
  kmMiles('r-miles-km', false),

  // ---- 1 Speed and Unit Price ----
  speed('r-speed', 2, 9),
  unitPrice('r-price', (r) => 25 * int(r, 1, 23), false),
  betterBuy('r-better-buy', [['juice box', 'juice boxes'], ['battery', 'batteries'], ['bagel', 'bagels'], ['marker', 'markers']], (r) => {
    const c = 10 * int(r, 5, 30);
    return [c, c + 5 * int(r, -6, 6)];
  }),
  type('r-faster', 1, (r) => {
    const [a, b] = [name(r), name(r)];
    const v1 = int(r, 3, 12);
    const [v2, t1, t2] = [v1 + pick(r, [-2, -1, 1, 2]), int(r, 4, 12), int(r, 4, 12)];
    if (a === b || v1 === v2 || t1 === t2) return null;
    return Q(`${a} runs ${v1 * t1} m in ${t1} seconds. ${b} runs ${v2 * t2} m in ${t2} seconds. What is the speed of the faster runner in meters per second?`,
      num(F(Math.max(v1, v2)), 'meters per second'), { d1: v1 * t1, t1, d2: v2 * t2, t2 });
  }, ({ d1, t1, d2, t2 }) => num(d1 * t2 > d2 * t1 ? F(d1, t1) : F(d2, t2), 'meters per second')),
  type('r-mph-minutes', 1, (r) => {
    const [who, lo, hi] = pick(r, [['on a bike', 8, 18], ['in a car', 24, 60], ['on a jog', 4, 8], ['on a train', 40, 80]]);
    const v = int(r, lo, hi);
    const m = pick(r, [10, 15, 20, 30, 40, 45]);
    if ((v * m) % 6 || v * m === 60) return null; // tenths of a mile, not exactly 1 mile
    return Q(`You go ${s((v * m) / 6, 1)} miles ${who} in ${m} minutes. What is your speed in miles per hour?`, num(F(v), 'miles per hour'), { d: (v * m) / 6, m });
  }, ({ d, m }) => num(div(D(d, 1), F(m, 60)), 'miles per hour')),
  type('r-how-much-faster', 1, (r) => {
    const [v1, v2, t1, t2] = [int(r, 50, 90), int(r, 30, 65), int(r, 2, 6), int(r, 2, 6)];
    if (v1 - v2 < 2) return null;
    return Q(`A train goes ${v1 * t1} miles in ${t1} hours. A car goes ${v2 * t2} miles in ${t2} hours. How many miles per hour faster is the train?`,
      num(F(v1 - v2), 'miles per hour'), { d1: v1 * t1, t1, d2: v2 * t2, t2 });
  }, ({ d1, t1, d2, t2 }) => num(F(d1 * t2 - d2 * t1, t1 * t2), 'miles per hour')),

  // ---- 2 Using Unit Rates ----
  type('r-earn', 2, (r) => {
    const [who, c, h] = [name(r), int(r, 8, 25), int(r, 3, 15)];
    return Q(`${who} earns $${c} per hour. How much does ${who} earn in ${h} hours?`, dollars(F(c * h)), { c, h },
      table([['hours', 1, h], ['pay', `$${c}`, '?']]));
  }, ({ c, h }) => dollars(mul(F(h), F(c)))),
  type('r-per-minute', 2, (r) => {
    const [who, verb, things] = pick(r, [['A printer', 'prints', 'pages'], ['A machine', 'fills', 'bottles'], ['A baker', 'makes', 'rolls'], ['A robot', 'sorts', 'letters']]);
    const v = int(r, 6, 45);
    const t = int(r, 3, 15);
    return Q(`${who} ${verb} ${v} ${things} per minute. How many ${things} is that in ${t} minutes?`, num(F(v * t), things), { v, t, things });
  }, ({ v, t, things }) => num(mul(F(v), F(t)), things)),
  type('r-how-many', 2, (r) => {
    const [things, start] = pick(r, [['tickets', 'Tickets'], ['books', 'Books'], ['posters', 'Posters'], ['plants', 'Plants']]);
    const c = int(r, 4, 15);
    const k = int(r, 3, 20);
    return Q(`${start} cost $${c} each. How many ${things} can you buy with $${c * k}?`, num(F(k), things), { c, t: c * k, things });
  }, ({ c, t, things }) => num(F(t, c), things)),
  type('r-earn-scale', 2, (r) => {
    const [who, c, h, m] = [name(r), int(r, 6, 20), int(r, 2, 8), int(r, 3, 15)];
    if (h === m) return null;
    return Q(`${who} earns $${c * h} for ${h} hours. How much does ${who} earn for ${m} hours?`, dollars(F(c * m)), { t: c * h, h, m },
      table([['hours', h, m], ['pay', `$${c * h}`, '?']]));
  }, ({ t, h, m }) => dollars(F(t * m, h))),
  type('r-pump', 2, (r) => {
    const [who, things, unit] = pick(r, [['A pump moves', 'pump', 'gallons'], ['A hose pours', 'pour', 'liters'], ['A pipe drains', 'drain', 'gallons']]);
    const v = int(r, 4, 25);
    const t = int(r, 3, 30);
    return Q(`${who} ${v} ${unit} per minute. How many minutes does it take to ${things} ${big(v * t)} ${unit}?`, num(F(t), UNIT.min), { v, total: v * t });
  }, ({ v, total }) => num(F(total, v), UNIT.min)),
  type('r-mpg', 2, (r) => {
    const [who, lo, hi] = pick(r, [['A car', 22, 40], ['A truck', 12, 22], ['A van', 16, 28]]);
    const v = int(r, lo, hi);
    const g = int(r, 3, 18);
    return Q(`${who} gets ${v} miles per gallon. How many gallons does it need to go ${v * g} miles?`, num(F(g), UNIT.gal), { v, d: v * g },
      dnl('miles', 'gallons', [[0, '0', '0'], [1, v, '1'], [g, big(v * g), '?']]));
  }, ({ v, d }) => num(F(d, v), UNIT.gal)),
  type('r-pounds', 2, (r) => {
    const what = pick(r, ['rice', 'beans', 'apples', 'nuts', 'grapes']);
    const [c, n, m] = [int(r, 2, 8), int(r, 3, 8), int(r, 9, 25)];
    return Q(`${n} pounds of ${what} cost $${n * c}. How much do ${m} pounds cost?`, dollars(F(m * c)), { t: n * c, n, m },
      dnl('pounds', 'dollars', [[0, '0', '0'], [n, n, `${n * c}`], [m, m, '?']]));
  }, ({ t, n, m }) => dollars(F(t * m, n))),

  // ---- 3 What Is a Percent ----
  fracPercent('r-frac', [4, 5, 10, 20, 25, 50]),
  percentOf('r-benchmark', 3, [10, 25, 50, 75], (r) => 20 * int(r, 2, 30), lineFor),
  type('r-decimal', 3, (r) => {
    const n = int(r, 2, 99);
    return Q(`Write ${n}% as a decimal.`, num(D(n, 2)), { n });
  }, ({ n }) => num(fromDecimalString(`0.${String(n).padStart(2, '0')}`))),
  type('r-as-percent', 3, (r) => {
    const n = int(r, 2, 99);
    return Q(`Write ${s(n, 2)} as a percent.`, percent(F(n)), { n });
  }, ({ n }) => percent(mul(D(n, 2), F(100)))),
  type('r-grid-squares', 3, (r) => {
    const [p, grids] = [int(r, 2, 99), int(r, 2, 6)];
    return Q(`${p}% of the squares on ${grids} hundred grids are shaded. How many squares are shaded?`, num(F(p * grids), 'squares'), { p, grids });
  }, ({ p, grids }) => num(mul(D(p, 2), F(100 * grids)), 'squares')),
  type('r-lunch', 3, (r) => {
    const [what, who] = pick(r, [['bring lunch', 'students'], ['ride the bus', 'students'], ['play a sport', 'students'], ['are in a club', 'students']]);
    const p = 5 * int(r, 3, 19);
    const w = 20 * int(r, 5, 45);
    return Q(`A school has ${w} ${who}. ${p}% of them ${what}. How many ${who} ${what}?`, num(F(p * w, 100), who), { p, w, who });
  }, ({ p, w, who }) => num(mul(D(p, 2), F(w)), who)),

  // ---- 4 Finding the Percent ----
  findPercent('r-what-percent', [10, 20, 25, 30, 32, 40, 60, 80, 200], (x, w) => `${x} is what percent of ${w}?`),
  findPercent('r-quiz', [8, 20, 25, 40, 50], (x, w, r) => `${name(r)} got ${x} out of ${w} questions right. What percent is that?`),
  type('r-discount', 4, (r) => {
    const thing = pick(r, ['game', 'jacket', 'skateboard', 'lamp', 'backpack', 'clock']);
    const p = 5 * int(r, 1, 15);
    const c = 10 * int(r, 2, 30);
    if ((p * c) % 100) return null;
    const off = (p * c) / 100;
    return Q(`${an(`$${c}`)} $${c} ${thing} has $${off} off. What percent is the discount?`, percent(F(p)), { c, off });
  }, ({ c, off }) => percent(F(off * 100, c))),
  findPercent('r-team', [8, 12, 16, 20, 24, 25, 32], (x, w) => `A team won ${x} of its ${w} games. What percent did it win?`),
  findPercent('r-line', [20, 40, 50, 80, 120, 160], (x, w) => `Use the number line. ${x} is what percent of ${w}?`,
    (x, w) => dnl('percent', 'number', [[0, '0%', '0'], [(100 * x) / w, '?', x], [100, '100%', w]])),

  // ---- 5 Part or Whole ----
  percentOf('r-part-line', 5, [20, 30, 40, 60, 70, 80, 90], (r) => 10 * int(r, 2, 40), lineFor),
  percentOf('r-part', 5, [5, 15, 35, 45, 55, 65, 85, 95], (r) => 20 * int(r, 2, 30)),
  wholeFrom('r-whole', [10, 20, 25, 50, 75], 12, 300, (p, part) => pct([[0, null, '0'], [p, null, big(part)], [100, null, '?']])),
  type('r-saved', 5, (r) => {
    const thing = pick(r, ['bike', 'tablet', 'camera', 'guitar', 'scooter', 'tent']);
    const p = 10 * int(r, 2, 9);
    const w = 10 * int(r, 6, 40);
    return Q(`You saved $${(p * w) / 100}. That is ${p}% of the price of a ${thing}. What is the price?`,
      dollars(F(w)), { p, part: (p * w) / 100 }, pct([[0, null, '$0'], [p, null, `$${(p * w) / 100}`], [100, null, '?']], { b: 'money' }));
  }, ({ p, part }) => dollars(div(F(part), D(p, 2)))),
  type('r-empty', 5, (r) => {
    const [where, seats, full] = pick(r, [['A theater', 'seats', 'filled'], ['A gym', 'seats', 'filled'], ['A parking lot', 'spaces', 'filled'], ['A hotel', 'rooms', 'booked']]);
    const p = 5 * int(r, 8, 19);
    const w = 20 * int(r, 3, 30);
    return Q(`${where} has ${w} ${seats}. ${p}% are ${full}. How many ${seats} are empty?`, num(F(w * (100 - p), 100), seats), { w, p, seats });
  }, ({ w, p, seats }) => num(sub(F(w), mul(D(p, 2), F(w))), seats)),
];

// =====================================================================
// Expert
// =====================================================================
const H = [
  // ---- 0 Converting Measurements ----
  type('h-mixed-small', 0, (r) => {
    const [a, b] = pick(r, [['ft', 'in'], ['gal', 'qt'], ['lb', 'oz'], ['h', 'min'], ['yd', 'ft'], ['min', 's'], ['yd', 'in']]);
    const f = FACTOR[`${a} ${b}`];
    const x = int(r, 2, 15);
    const y = int(r, 1, f - 1);
    return Q(`${many(x, UNIT[a])} ${many(y, UNIT[b])} = ? ${UNIT[b][1]}`, num(F(x * f + y), UNIT[b]), { x, y, a, b });
  }, ({ x, y, a, b }) => num(add(inUnit(x, a, b), F(y)), UNIT[b])),
  toBig('h-half-big', [['yd', 'in', 1, 12], ['lb', 'oz', 1, 20], ['ft', 'in', 2, 30], ['gal', 'qt', 2, 30], ['h', 'min', 1, 12]], 4),
  type('h-metric-decimal', 0, (r) => {
    const [a, b] = pick(r, [['km', 'm'], ['kg', 'g'], ['L', 'mL'], ['m', 'cm']]);
    const k = int(r, 11, 999); // hundredths of the big unit
    if (k % 100 === 0) return null;
    const small = (k * FACTOR[`${a} ${b}`]) / 100;
    const down = r() < 0.5;
    return down
      ? Q(`${s(k, 2)} ${a} = ? ${b}`, num(F(small), b), { k, a, b, down })
      : Q(`${big(small)} ${b} = ? ${a}`, num(D(k, 2), a), { k: small, a, b, down });
  }, ({ k, a, b, down }) => (down ? num(F(k * SIZE[a], 100 * SIZE[b]), b) : num(inUnit(k, b, a), a))),
  type('h-add-units', 0, (r) => {
    const cm = 5 * int(r, 21, 199);
    const m = int(r, 105, 995);
    if (m % 100 === 0) return null;
    return Q(`${big(cm)} cm + ${s(m, 2)} m = ? m`, num(F(cm + m, 100), 'm'), { cm, m });
  }, ({ cm, m }) => num(add(inUnit(cm, 'cm', 'm'), D(m, 2)), 'm')),
  type('h-km-route', 0, (r) => {
    const what = pick(r, ['race', 'hike', 'bike ride', 'road trip', 'boat trip']);
    const miles = int(r, 6, 98);
    return Q(`8 km is about 5 miles. A ${what} is about ${miles} miles. About how many km is that?`, num(F(8 * miles, 5), 'km'), { miles });
  }, ({ miles }) => num(div(F(miles), F(5, 8)), 'km')),
  type('h-inches-cm', 0, (r) => {
    const n = 5 * int(r, 1, 20);
    const thing = pick(r, ['ribbon', 'shelf', 'poster', 'string', 'table']);
    return Q(`1 inch = 2.54 cm. A ${thing} is ${n} inches long. How many cm is that?`, num(F(254 * n, 100), 'cm'), { n });
  }, ({ n }) => num(mul(fromDecimalString('2.54'), F(n)), 'cm')),

  // ---- 1 Speed and Unit Price ----
  type('h-speed-decimal', 1, (r) => {
    const [who, lo, hi] = pick(r, [['You walk', 2, 6], ['You bike', 8, 16], ['A bus goes', 20, 48], ['A car goes', 30, 66]]);
    const v = int(r, lo, hi);
    const t = pick(r, [15, 25, 35, 45]); // tenths of an hour
    return Q(`${who} ${s(v * t, 1)} miles in ${s(t, 1)} hours. What is the speed in miles per hour?`, num(F(v), 'miles per hour'), { d: v * t, t });
  }, ({ d, t }) => num(F(d, t), 'miles per hour')),
  type('h-pace', 1, (r) => {
    const [verb, lo, hi] = pick(r, [['runs', 6, 12], ['walks', 14, 24], ['bikes', 3, 7]]);
    const v = int(r, lo, hi);
    const n = int(r, 2, 8);
    return Q(`${name(r)} ${verb} ${n} miles in ${v * n} minutes. How many minutes per mile is that?`, num(F(v), 'minutes per mile'), { t: v * n, n });
  }, ({ t, n }) => num(F(t, n), 'minutes per mile')),
  betterBuy('h-better-buy', [['ounce', 'ounces'], ['pound', 'pounds']], (r) => {
    const c = int(r, 18, 189);
    return [c, c + int(r, -6, 6)];
  }),
  type('h-ms-kmh', 1, (r) => {
    const animal = pick(r, ['cheetah', 'horse', 'deer', 'lion', 'fox']);
    const v = int(r, 8, 30);
    const t = 5 * int(r, 2, 8);
    const c = 5 * int(r, 2, 6); // the car in m per second
    const car = (c * 36) / 10; // the same speed in km per hour
    if (c === v) return null;
    return Q(`A ${animal} runs ${big(v * t)} m in ${t} seconds. A car goes ${car} km per hour. How many meters per second faster is the faster one?`,
      num(F(Math.abs(v - c)), 'meters per second'), { d: v * t, t, car });
  }, ({ d, t, car }) => {
    const gap = sub(F(d, t), F(car * 1000, 3600));
    return num(F(Math.abs(gap.n), gap.d), 'meters per second');
  }),
  type('h-printers', 1, (r) => {
    const [a, b, t1, t2] = [int(r, 12, 45), int(r, 12, 45), pick(r, [15, 25, 35]), int(r, 2, 8)];
    if (a === b || (a * t1) % 10) return null;
    return Q(`Printer A prints ${(a * t1) / 10} pages in ${s(t1, 1)} minutes. Printer B prints ${b * t2} pages in ${t2} minutes. How many more pages per minute does the faster one print?`,
      num(F(Math.abs(a - b)), ['page', 'pages']), { d1: (a * t1) / 10, t1, d2: b * t2, t2 });
  }, ({ d1, t1, d2, t2 }) => num(F(Math.abs(d1 * 10 * t2 - d2 * t1), t1 * t2), ['page', 'pages'])),
  type('h-plane', 1, (r) => {
    const [who, lo, hi] = pick(r, [['A plane', 100, 150], ['A jet', 110, 160], ['A train', 15, 30]]);
    const v = 4 * int(r, lo, hi);
    const h = int(r, 1, 6);
    const m = pick(r, [15, 30, 45]);
    const d = v * h + (v * m) / 60;
    return Q(`${who} flies ${big(d)} miles in ${many(h, UNIT.h)} ${m} minutes. What is its speed in miles per hour?`.replace('A train flies', 'A train goes'),
      num(F(v), 'miles per hour'), { d, h, m });
  }, ({ d, h, m }) => num(F(d * 60, h * 60 + m), 'miles per hour')),

  // ---- 2 Using Unit Rates ----
  type('h-earn-decimal', 2, (r) => {
    const [who, c, h] = [name(r), 25 * int(r, 33, 100), int(r, 3, 12)];
    if (c % 100 === 0) return null;
    return Q(`${who} earns ${cash(c)} per hour. How much does ${who} earn in ${h} hours?`, dollars(D(c * h, 2)), { c, h });
  }, ({ c, h }) => dollars(mul(F(c, 100), F(h)))),
  type('h-price-scale', 2, (r) => {
    const what = pick(r, ['nails', 'seeds', 'nuts', 'cheese', 'berries']);
    const [c, n, m] = [25 * int(r, 5, 30), 2 * int(r, 2, 8), int(r, 3, 15)];
    if (n === m || c % 100 === 0) return null;
    return Q(`${n} pounds of ${what} cost ${cash(c * n)}. How much do ${m} pounds cost?`, dollars(D(c * m, 2)), { t: c * n, n, m },
      table([['pounds', n, m], ['cost', cash(c * n), '?']]));
  }, ({ t, n, m }) => dollars(F(t * m, 100 * n))),
  type('h-faucet', 2, (r) => {
    const [who, thing] = pick(r, [['A faucet runs', 'tub'], ['A hose runs', 'pool'], ['A pump moves', 'tank']]);
    const v = pick(r, [15, 25, 35, 45, 55, 65, 75]); // tenths of a gallon
    const t = 2 * int(r, 4, 40);
    return Q(`${who} ${s(v, 1)} gallons per minute. How many minutes does it take to fill ${an(s(v * t, 1)).toLowerCase()} ${s(v * t, 1)}-gallon ${thing}?`,
      num(F(t), UNIT.min), { v, total: v * t });
  }, ({ v, total }) => num(div(D(total, 1), D(v, 1)), UNIT.min)),
  type('h-typing', 2, (r) => {
    const who = name(r);
    const v = int(r, 25, 75);
    const t = int(r, 12, 45);
    return Q(`${who} types ${v} words per minute. How many minutes does it take to type ${big(v * t)} words?`, num(F(t), UNIT.min), { v, total: v * t });
  }, ({ v, total }) => num(F(total, v), UNIT.min)),
  type('h-fence', 2, (r) => {
    const what = pick(r, ['fence', 'rope', 'cloth', 'wire']);
    const [c, n, m] = [25 * int(r, 3, 30), 4 * int(r, 1, 4), 5 * int(r, 4, 16)];
    return Q(`${n} ft of ${what} costs ${cash(c * n)}. How much do ${m} ft of ${what} cost?`, dollars(D(c * m, 2)), { t: c * n, n, m },
      dnl('feet', 'cost', [[0, '0', '$0'], [n, n, cash(c * n)], [m, m, '?']]));
  }, ({ t, n, m }) => dollars(F(t * m, 100 * n))),
  type('h-gas-trip', 2, (r) => {
    const mpg = int(r, 18, 40);
    const g = int(r, 6, 20);
    const c = 25 * int(r, 12, 22);
    return Q(`A car gets ${mpg} miles per gallon. Gas costs ${cash(c)} a gallon. How much does the gas for a ${big(mpg * g)}-mile trip cost?`,
      dollars(D(c * g, 2)), { mpg, c, d: mpg * g });
  }, ({ mpg, c, d }) => dollars(F(d * c, mpg * 100))),
  type('h-together', 2, (r) => {
    const [things, verb] = pick(r, [['cans', 'fill'], ['bottles', 'cap'], ['boxes', 'seal'], ['labels', 'print']]);
    const a = 5 * int(r, 8, 30);
    const b = 5 * int(r, 8, 30);
    const t = int(r, 5, 30);
    return Q(`Machine A can ${verb} ${a} ${things} per minute. Machine B can ${verb} ${b} ${things} per minute. Working together, how many minutes to ${verb} ${big((a + b) * t)} ${things}?`,
      num(F(t), UNIT.min), { a, b, total: (a + b) * t });
  }, ({ a, b, total }) => num(F(total, a + b), UNIT.min)),

  // ---- 3 What Is a Percent ----
  type('h-small-percent', 3, (r) => {
    const p = pick(r, [1, 2, 3, 5]);
    const w = 10 * int(r, 12, 90);
    return Q(`What is ${p}% of ${w}?`, num(F(p * w, 100)), { p, w });
  }, ({ p, w }) => num(mul(F(w, 100), F(p)))),
  fracPercent('h-frac', [8, 20, 25, 40, 50, 200]),
  percentOf('h-over-100', 3, [110, 120, 125, 150, 175, 200, 250], (r) => 4 * int(r, 3, 90), lineFor),
  type('h-compare', 3, (r) => {
    const [p1, p2] = [5 * int(r, 3, 18), 5 * int(r, 3, 18)];
    const [w1, w2] = [20 * int(r, 2, 15), 20 * int(r, 2, 15)];
    if (p1 * w1 === p2 * w2) return null;
    return Q(`Find ${p1}% of ${w1} and ${p2}% of ${w2}. How much more is the greater one?`,
      num(F(Math.abs(p1 * w1 - p2 * w2), 100)), { p1, w1, p2, w2 });
  }, ({ p1, w1, p2, w2 }) => {
    const gap = sub(mul(D(p1, 2), F(w1)), mul(D(p2, 2), F(w2)));
    return num(F(Math.abs(gap.n), gap.d));
  }),
  type('h-battery', 3, (r) => {
    const thing = pick(r, ['phone', 'tablet', 'laptop', 'camera', 'speaker']);
    const h = 4 * int(r, 2, 12);
    const p = 25 * int(r, 1, 3) - (r() < 0.5 ? 5 : 0);
    if ((h * p) % 10) return null;
    return Q(`A full ${thing} battery lasts ${h} hours. The battery is at ${p}%. How many hours are left?`, num(F(h * p, 100), UNIT.h), { h, p },
      pct([[0, null, '0'], [p, null, '?'], [100, null, h]], { b: 'hours' }));
  }, ({ h, p }) => num(mul(D(p, 2), F(h)), UNIT.h)),

  // ---- 4 Finding the Percent ----
  findPercent('h-what-percent', [8, 25, 40, 50, 200], (x, w) => `${x} is what percent of ${w}?`),
  findPercent('h-what-percent-big', [52, 60, 75, 120, 160, 240, 250, 400], (x, w) => `${x} is what percent of ${w}?`),
  type('h-over', 4, (r) => {
    const w = 20 * int(r, 1, 15);
    const p = 5 * int(r, 21, 60);
    return Q(`${(p * w) / 100} is what percent of ${w}?`, percent(F(p)), { x: (p * w) / 100, w });
  }, ({ x, w }) => percent(div(F(x), D(w, 2)))),
  type('h-sale', 4, (r) => {
    const thing = pick(r, ['jacket', 'bike', 'helmet', 'desk', 'drum', 'tent']);
    const p = 5 * int(r, 1, 14);
    const c = 20 * int(r, 2, 15);
    const now = (c * (100 - p)) / 100;
    return Q(`${an(`$${c}`)} $${c} ${thing} is on sale for $${now}. What percent is the discount?`, percent(F(p)), { c, now });
  }, ({ c, now }) => percent(F((c - now) * 100, c))),
  type('h-not', 4, (r) => {
    const [group, who, did] = pick(r, [['A class', 'students', 'passed a test'], ['A club', 'members', 'came to the meeting'], ['A team', 'players', 'scored'], ['A grade', 'students', 'turned in a form']]);
    const w = pick(r, [20, 25, 32, 40, 50, 80]);
    const x = int(r, Math.ceil(w / 5), w - 1);
    const v = F(100 * (w - x), w);
    if (v.d > 2) return null;
    return Q(`${group} has ${w} ${who}. ${x} of them ${did}. What percent did NOT?`, percent(v), { w, x });
  }, ({ w, x }) => percent(sub(F(100), F(100 * x, w)))),
  type('h-change', 4, (r) => {
    const thing = pick(r, ['ticket', 'game', 'helmet', 'desk', 'jacket', 'drum']);
    const up = r() < 0.6;
    const p = 5 * int(r, 1, up ? 20 : 15);
    const a = 20 * int(r, 1, 10);
    const b = (a * (100 + (up ? p : -p))) / 100;
    return Q(`The price of a ${thing} goes ${up ? 'up' : 'down'} from $${a} to $${b}. By what percent did it go ${up ? 'up' : 'down'}?`, percent(F(p)), { a, b });
  }, ({ a, b }) => percent(F(Math.abs(b - a) * 100, a))),

  // ---- 5 Part or Whole ----
  percentOf('h-part', 5, [12, 15, 18, 24, 35, 45, 65, 85], (r) => 10 * int(r, 8, 90)),
  wholeFrom('h-whole', [12, 15, 35, 45, 60, 70, 85, 120, 150], 20, 400),
  type('h-original', 5, (r) => {
    const thing = pick(r, ['shirt', 'jacket', 'backpack', 'skateboard', 'lamp', 'watch']);
    const p = pick(r, [10, 20, 25, 30, 40, 60, 75]);
    const w = 20 * int(r, 1, 12);
    const now = (w * (100 - p)) / 100;
    return Q(`${an(thing)} ${thing} costs $${now} after ${p}% off. What was the original price?`, dollars(F(w)), { now, p },
      pct([[0, null, '$0'], [100 - p, null, `$${now}`], [100, null, '?']], { b: 'price' }));
  }, ({ now, p }) => dollars(F(now * 100, 100 - p))),
  type('h-goal', 5, (r) => {
    const [drive, things] = pick(r, [['A food drive', 'cans'], ['A book drive', 'books'], ['A coat drive', 'coats'], ['A toy drive', 'toys']]);
    const p = pick(r, [20, 25, 40, 50, 60, 75, 80, 90]);
    const w = 20 * int(r, 4, 30);
    const have = (p * w) / 100;
    return Q(`${drive} collected ${have} ${things}. That is ${p}% of the goal. How many more ${things} are needed?`, num(F(w - have), things), { have, p, things });
  }, ({ have, p, things }) => num(sub(F(have * 100, p), F(have)), things)),
  type('h-two-off', 5, (r) => {
    const thing = pick(r, ['bike', 'desk', 'tablet', 'guitar', 'couch', 'scooter']);
    const c = 20 * int(r, 3, 25);
    const p = pick(r, [10, 20, 25, 30, 40, 50]);
    const q = pick(r, [10, 20, 25]);
    const v = F(c * (100 - p) * (100 - q), 10000);
    if ((v.n * 100) % v.d) return null;
    return Q(`${an(`$${c}`)} $${c} ${thing} is ${p}% off. Then you get ${q}% off the sale price. What is the final price?`, dollars(v), { c, p, q });
  }, ({ c, p, q }) => {
    const first = sub(F(c), mul(F(c), D(p, 2)));
    return dollars(sub(first, mul(first, D(q, 2))));
  }),
];

export const TYPES = { b: B, r: R, h: H };
