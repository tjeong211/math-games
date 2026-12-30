// Unit 4 (Dividing Fractions) question types, based on the Jeopardy games u4b, u4 and u4h.
// Categories: 0 Division Meanings, 1 Multiply by the Reciprocal, 2 Dividing Mixed Numbers,
// 3 Find the Missing Number, 4 Comparing with Division, 5 Volume with Fractions.
//
// make() works with frac.js fractions. p keeps the numbers as [numerator, denominator] pairs and
// check() works again from p by the paper method (keep, change, flip; counting parts).
// Pictures never cut the whole amount into the pieces being counted: that would show the answer.
import { F, add, sub, mul, div, eq, toMixed, fromDecimalString } from '../frac.js';
import { int, pick, fbar, bars, objs, tape, box } from './util.js';

// ---------- numbers and text ----------
const gcd = (a, b) => (b ? gcd(b, a % b) : a); // Euclid
const W = (n) => F(n);
const val = (v) => v.n / v.d;
const txt = toMixed; // "3/4", "2 1/3", "5"
const top = (v) => (v.d === 1 ? `${v.n}` : `${v.n}/${v.d}`); // improper form, "9/2"
const many = (v, one, more = `${one}s`) => (val(v) <= 1 ? one : more);
const amount = (v, one, more) => `${txt(v)} ${many(v, one, more)}`; // "1/2 cup", "1 1/2 cups"
// "A" or "An" before a number: an 8, an 11, an 18.
const an = (s) => (/^(8|1[18](?!\d))/.test(s) ? 'An' : 'A');
const PARTS = { 2: 'halves', 3: 'thirds', 4: 'fourths', 5: 'fifths', 6: 'sixths', 8: 'eighths', 10: 'tenths', 12: 'twelfths' };
const NAMES = ['Ana', 'Leo', 'Mia', 'Sam', 'Kai', 'Ben', 'Kim', 'Zoe', 'Max', 'Ava'];
const pair2 = (r) => { const i = int(r, 0, NAMES.length - 1); return [NAMES[i], NAMES[(i + int(r, 1, NAMES.length - 1)) % NAMES.length]]; };

// A fraction between 0 and 1 in lowest terms, with denominator from lo to hi.
function proper(r, lo = 2, hi = 12) {
  for (;;) {
    const d = int(r, lo, hi);
    const n = int(r, 1, d - 1);
    if (gcd(n, d) === 1) return F(n, d);
  }
}
// A proper fraction with the numerator picked first, so 1 is not the usual numerator.
function spread(r, maxN, maxD) {
  const n = int(r, 1, maxN);
  let d;
  do d = int(r, n + 1, maxD); while (gcd(n, d) !== 1);
  return F(n, d);
}
const mixed = (r, lo, hi, dlo = 2, dhi = 8) => add(W(int(r, lo, hi)), proper(r, dlo, dhi));
// Answers students can type and reason about.
const friendly = (v, maxD = 12, max = 100) => v.d <= maxD && val(v) <= max;

// ---------- answers ----------
const num = (v, unit = '') => ({ show: txt(v) + (unit && ` ${unit}`), kind: 'num', v });
const count = (v, one, more) => num(v, many(v, one, more));
const flipped = (v) => ({ show: top(v), kind: 'num', v });

// ---------- the paper methods used by check() ----------
const P = (v) => [v.n, v.d];
const red = ([n, d]) => F(n, d);
const times = ([a, b], [c, d]) => [a * c, b * d];
const kcf = (x, [c, d]) => times(x, [d, c]); // keep, change, flip
const plus = ([a, b], [c, d]) => [a * d + c * b, b * d];
const minus = (x, [c, d]) => plus(x, [-c, d]);

// ---------- leak guard ----------
// make() draws numbers again until the answer is not written anywhere: not as a number
// (whole, decimal, fraction or mixed number) in the text or in any picture label.
const NUMBER = /\d+ \d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?/g;
function picLabels(pic) {
  if (!pic) return [];
  if (pic.t === 'poly') return (pic.l || []).map((l) => l[2]);
  if (pic.t === 'bars') return pic.r.flatMap((row) => [row[0], row[2]]);
  if (pic.t === 'objs' || pic.t === 'tape') return pic.r.map((row) => row[0]);
  if (pic.t === 'fbar') return [pic.l || ''];
  throw new Error(`no labels for ${pic.t}`);
}
const read = (s) => {
  const [a, b] = s.split(' ');
  if (b) return add(read(a), read(b));
  if (!a.includes('/')) return fromDecimalString(a);
  const [n, d] = a.split('/').map(Number);
  return F(n, d);
};
const leaks = ({ text, pic, answer }) =>
  [text, ...picLabels(pic)].some((w) => (String(w).match(NUMBER) || []).some((s) => eq(read(s), answer.v)));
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

// ---------- pictures ----------
const oneWhole = (d, label, n = 1) => fbar(1, d, [n], label); // one whole cut into d parts, n marked (one piece)
const two = (rows) => bars(rows.map(([name, v, unit]) => [name, v, unit ? `${txt(v)} ${unit}` : txt(v)]));
// A box. null = the unknown edge ("?"), drawn at a fixed size so the drawing does not hint at it.
// Thin edges are stretched so the labels have room.
function solid(edges, unit) {
  const known = edges.filter(Boolean).map(val);
  const max = Math.max(...known);
  const size = edges.map((e) => Math.max(e ? val(e) : (max * 2) / 3, max * 0.4));
  return box(...size, ...edges.map((e) => (e ? `${txt(e)} ${unit}` : '?')));
}
const UNITS = ['units', 'cm', 'in', 'ft', 'm'];
const sized = (e, unit) => (unit === 'units' ? amount(e, 'unit') : `${txt(e)} ${unit}`);
const boxText = ([l, w, h], unit, thing = 'box') =>
  `A ${thing} is ${sized(l, unit)} long, ${sized(w, unit)} wide and ${sized(h, unit)} tall.`;

// ---------- shared shapes of question ----------
const divide = (a, b, pic = null) => Q(`${txt(a)} ÷ ${txt(b)} = ?`, num(div(a, b)), { a: P(a), b: P(b) }, pic);
const checkDivide = ({ a, b }) => num(red(kcf(a, b)));
const howMany = (whole, part) => Q(`How many ${top(part)}s are in ${txt(whole)}?`, num(div(whole, part)),
  { a: P(whole), b: P(part) }, oneWhole(part.d, '1 whole', part.n));
// Mixed number <-> improper fraction, asked for one missing number so the question can't be retyped.
const numerator = (w, f) => Q(`Write ${txt(add(W(w), f))} as an improper fraction: ?/${f.d}. What is the numerator?`,
  num(W(w * f.d + f.n)), { w, n: f.n, d: f.d });
const checkNumerator = ({ w, n, d }) => { let k = n; for (let i = 0; i < w; i++) k += d; return num(W(k)); };
const leftover = (w, f) => Q(`${w * f.d + f.n}/${f.d} = ${w} ?/${f.d}. What number goes where the ? is?`,
  num(W(f.n)), { top: w * f.d + f.n, d: f.d });
const checkLeftover = ({ top: t, d }) => num(W(t % d));
// Comparing: how many times as big as `small` is `large`? `words` follow the number in the answer.
const asMany = (large, small, words, text, rows) => Q(text, num(div(large, small), words), { a: P(large), b: P(small), words }, two(rows));
const timesAs = (large, small, text, rows) => asMany(large, small, 'times', text, rows);
const checkAs = ({ a, b, words }) => num(red(kcf(a, b)), words);
const volume = (edges) => edges.reduce((x, e) => mul(x, e), W(1));
const checkVolume = ({ e, unit }) => num(red(e.reduce(times, [1, 1])), `${unit}³`);
const askVolume = (edges, unit) => Q(`${boxText(edges, unit)} What is its volume?`, num(volume(edges), `${unit}³`),
  { e: edges.map(P), unit }, solid(edges, unit));
// Missing edge: at = which of length, width, height is unknown.
function askEdge(edges, at, unit) {
  const names = ['long', 'wide', 'tall'];
  const known = [0, 1, 2].filter((i) => i !== at);
  const given = known.map((i) => `${sized(edges[i], unit)} ${names[i]}`).join(' and ');
  return Q(`A box has a volume of ${txt(volume(edges))} ${unit}³. It is ${given}. How ${names[at]} is it?`,
    num(edges[at], unit === 'units' ? many(edges[at], 'unit') : unit),
    { vol: P(volume(edges)), known: known.map((i) => P(edges[i])), unit: unit === 'units' ? many(edges[at], 'unit') : unit },
    solid(edges.map((e, i) => (i === at ? null : e)), unit));
}
const checkEdge = ({ vol, known, unit }) => num(red(known.reduce(kcf, vol)), unit);

// =====================================================================
// Beginner
// =====================================================================
const B = [
  // ---- 0 Division Meanings ----
  type('b-name-part', 0, (r) => {
    const d = int(r, 2, 10);
    const q = int(r, 2, 10);
    if (d === q) return null;
    if (r() < 0.5) return Q(`The dividend is ${d * q} and the quotient is ${q}. What is the divisor?`, num(W(d)), { n: d * q, k: q });
    return Q(`The divisor is ${d} and the quotient is ${q}. What is the dividend?`, num(W(d * q)), { d, q });
  }, ({ n, k, d, q }) => num(W(n === undefined ? d * q : n / k))),
  type('b-share', 0, (r) => {
    const [things, icon] = pick(r, [['cookies', '🍪'], ['grapes', '🍇'], ['stickers', '⭐'], ['apples', '🍎']]);
    const k = int(r, 2, 6);
    const q = int(r, 2, 9);
    return Q(`${k} kids share ${k * q} ${things} equally. How many ${things} does each kid get?`, num(W(q), things),
      { n: k * q, k, things }, k * q <= 20 ? objs([[`${k} kids share`, icon, k * q]]) : null);
  }, ({ n, k, things }) => num(W(n / k), things)),
  type('b-groups', 0, (r) => {
    const [things, holder, icon] = pick(r, [['apples', 'bags', '🍎'], ['eggs', 'boxes', '🥚'], ['books', 'stacks', '📚'], ['flowers', 'vases', '🌼']]);
    const k = int(r, 2, 6);
    const q = int(r, 2, 9);
    return Q(`You put ${k * q} ${things} in ${holder} of ${k}. How many ${holder} do you need?`, num(W(q), holder),
      { n: k * q, k, holder }, k * q <= 20 ? objs([[`${holder} of ${k}`, icon, k * q]]) : null);
  }, ({ n, k, holder }) => num(W(n / k), holder)),
  type('b-unit-in-whole', 0, (r) => howMany(W(int(r, 2, 9)), F(1, int(r, 2, 6))), checkDivide),
  type('b-cups', 0, (r) => {
    const [stuff, holder] = pick(r, [['trail mix', 'snack bags'], ['juice', 'glasses'], ['popcorn', 'bowls'], ['soup', 'bowls']]);
    const c = int(r, 2, 6);
    const d = int(r, 2, 4);
    return Q(`You have ${c} cups of ${stuff}. Each serving is 1/${d} cup. How many ${holder} can you fill with one serving each?`,
      num(W(c * d), holder), { c, d, holder }, oneWhole(d, '1 cup'));
  }, ({ c, d, holder }) => num(red(kcf([c, 1], [1, d])), holder)),

  // ---- 1 Multiply by the Reciprocal ----
  type('b-recip-whole', 1, (r) => {
    const n = int(r, 2, 20);
    return Q(`What is the reciprocal of ${n}?`, flipped(F(1, n)), { n });
  }, ({ n }) => flipped(red([1, n]))),
  type('b-recip-unit', 1, (r) => {
    const n = int(r, 2, 20);
    return Q(`What is the reciprocal of 1/${n}?`, flipped(W(n)), { n });
  }, ({ n }) => flipped(red([n, 1]))),
  type('b-recip', 1, (r) => {
    const f = proper(r, 3, 12);
    if (f.n === 1) return null;
    return Q(`What is the reciprocal of ${top(f)}?`, flipped(div(W(1), f)), { a: P(f) });
  }, ({ a }) => flipped(red([a[1], a[0]]))),
  type('b-whole-div-unit', 1, (r) => divide(W(int(r, 2, 9)), F(1, int(r, 2, 8))), checkDivide),
  type('b-frac-div-unit', 1, (r) => {
    const a = proper(r, 2, 6);
    const d = a.d * int(r, 1, Math.floor(12 / a.d));
    if ((a.n * d) / a.d === 2 && r() < 0.7) return null; // else the answer 2 comes up too often
    return divide(a, F(1, d));
  }, checkDivide),

  // ---- 2 Dividing Mixed Numbers ----
  type('b-count-parts', 2, (r) => {
    const f = proper(r, 2, 5);
    const x = add(W(int(r, 1, 5)), f);
    return Q(`How many ${PARTS[f.d]} are in ${txt(x)}?`, num(mul(x, W(f.d))), { x: P(x), d: f.d }, oneWhole(f.d, '1 whole'));
  }, ({ x, d }) => num(red(kcf(x, [1, d])))),
  type('b-mixed-top', 2, (r) => leftover(int(r, 1, 5), spread(r, 7, 10)), checkLeftover),
  type('b-mixed-whole', 2, (r) => {
    const w = int(r, 2, 9);
    const f = proper(r, 2, 8);
    return Q(`Write ${w * f.d + f.n}/${f.d} as a mixed number. What is the whole number part?`, num(W(w)), { top: w * f.d + f.n, d: f.d });
  }, ({ top: t, d }) => num(W((t - (t % d)) / d))),
  type('b-mixed-div-whole', 2, (r) => {
    const x = mixed(r, 1, 4, 2, 4);
    const k = int(r, 2, 6);
    return friendly(div(x, W(k))) ? divide(x, W(k)) : null;
  }, checkDivide),
  type('b-mixed-div-unit', 2, (r) => {
    const d = pick(r, [2, 3, 4, 5]);
    const x = add(W(int(r, 1, 5)), F(int(r, 1, d - 1), d));
    return divide(x, F(1, x.d));
  }, checkDivide),
  type('b-whole-div-mixed', 2, (r) => {
    const x = mixed(r, 1, 4, 2, 5);
    const k = mul(x, W(int(r, 1, 5) * x.d)); // a whole number that x divides evenly
    return val(k) <= 60 && friendly(div(k, x)) && val(div(k, x)) > 1 ? divide(k, x) : null;
  }, checkDivide),

  // ---- 3 Find the Missing Number ----
  type('b-miss-factor', 3, (r) => {
    const a = int(r, 2, 10);
    const x = int(r, 2, 10);
    return Q(r() < 0.5 ? `? × ${a} = ${a * x}` : `${a} × ? = ${a * x}`, num(W(x)), { a, c: a * x });
  }, ({ a, c }) => num(W(c / a))),
  type('b-miss-dividend', 3, (r) => {
    const d = int(r, 2, 10);
    const q = int(r, 2, 10);
    return Q(`? ÷ ${d} = ${q}`, num(W(d * q)), { d, q });
  }, ({ d, q }) => num(W(d * q))),
  type('b-miss-divisor', 3, (r) => {
    const d = int(r, 2, 10);
    const q = int(r, 2, 10);
    return Q(`${d * q} ÷ ? = ${q}`, num(W(d)), { n: d * q, q });
  }, ({ n, q }) => num(W(n / q))),
  type('b-miss-unit-factor', 3, (r) => {
    const f = F(1, int(r, 2, 6));
    const c = int(r, 2, 8);
    return Q(r() < 0.5 ? `? × ${txt(f)} = ${c}` : `${txt(f)} × ? = ${c}`, num(div(W(c), f)), { c: [c, 1], a: P(f) });
  }, ({ c, a }) => num(red(kcf(c, a)))),
  type('b-miss-small-dividend', 3, (r) => {
    const q = F(1, int(r, 2, 8));
    const d = int(r, 2, 9);
    const x = mul(q, W(d));
    return friendly(x) ? Q(`? ÷ ${d} = ${txt(q)}`, num(x), { q: P(q), d }) : null;
  }, ({ q, d }) => num(red(times(q, [d, 1])))),

  // ---- 4 Comparing with Division ----
  type('b-times-numbers', 4, (r) => {
    const s = int(r, 2, 12);
    const k = int(r, 2, 9);
    return timesAs(W(s * k), W(s), `How many times as big as ${s} is ${s * k}?`,
      [[`${s * k}`, W(s * k)], [`${s}`, W(s)]]);
  }, checkAs),
  type('b-ropes', 4, (r) => {
    const [thing, unit] = pick(r, [['rope', 'ft'], ['ribbon', 'in'], ['board', 'ft'], ['string', 'cm']]);
    const s = int(r, 2, 9);
    const k = int(r, 2, 8);
    return timesAs(W(s * k), W(s),
      `One ${thing} is ${s * k} ${unit} long. Another is ${s} ${unit} long. How many times as long as the short ${thing} is the long one?`,
      [['long', W(s * k), unit], ['short', W(s), unit]]);
  }, checkAs),
  type('b-times-half', 4, (r) => {
    const s = F(1, int(r, 2, 6));
    const w = int(r, 1, 6);
    return timesAs(W(w), s, `How many times as long as ${txt(s)} m is ${w} m?`, [['long', W(w), 'm'], ['short', s, 'm']]);
  }, checkAs),
  type('b-times-parts', 4, (r) => {
    const d = pick(r, [5, 7, 8, 9, 10, 11, 12]);
    const n = int(r, 2, d - 1);
    if (gcd(n, d) !== 1) return null;
    return timesAs(F(n, d), F(1, d), `How many times as big as 1/${d} is ${n}/${d}?`, [['large', F(n, d)], ['small', F(1, d)]]);
  }, checkAs),
  type('b-pets', 4, (r) => {
    const [a, b] = pick(r, [['dog', 'cat'], ['horse', 'goat'], ['pig', 'duck']]);
    const big = int(r, 2, 8);
    const s = F(1, int(r, 2, 4));
    return timesAs(W(big), s, `A ${a} eats ${big} cups of food. A ${b} eats ${txt(s)} cup. How many times as much does the ${a} eat?`,
      [[a, W(big), 'cups'], [b, s, 'cup']]);
  }, checkAs),

  // ---- 5 Volume with Fractions ----
  type('b-volume', 5, (r) => askVolume([W(int(r, 2, 6)), W(int(r, 2, 5)), W(int(r, 2, 5))], pick(r, UNITS)), checkVolume),
  type('b-cube', 5, (r) => {
    const e = int(r, 2, 9);
    const unit = pick(r, UNITS);
    return Q(`A cube has edges that are ${e} ${unit} long. What is its volume?`, num(W(e ** 3), `${unit}³`),
      { e: [[e, 1], [e, 1], [e, 1]], unit }, solid([W(e), W(e), W(e)], unit));
  }, checkVolume),
  type('b-volume-half', 5, (r) => {
    const edges = [F(1, 2), W(2 * int(r, 1, 5)), W(int(r, 2, 6))];
    if (r() < 0.5) edges.reverse();
    return askVolume(edges, pick(r, UNITS.slice(1)));
  }, checkVolume),
  type('b-height', 5, (r) => askEdge([W(int(r, 2, 6)), W(int(r, 2, 5)), W(int(r, 2, 9))], 2, pick(r, UNITS)), checkEdge),
  type('b-row-cubes', 5, (r) => {
    const d = pick(r, [2, 3, 4]);
    const len = int(r, 2, 10);
    const [unit, abbr] = pick(r, [['inch', 'in'], ['foot', 'ft'], ['centimeter', 'cm']]);
    return Q(`How many 1/${d}-${unit} cubes fit in a row along a ${len}-${unit} edge?`, num(W(len * d), 'cubes'),
      { len, d }, oneWhole(d, `1 ${abbr}`));
  }, ({ len, d }) => num(red(kcf([len, 1], [1, d])), 'cubes')),
];

// =====================================================================
// Intermediate
// =====================================================================
const R = [
  // ---- 0 Division Meanings ----
  type('r-count-parts', 0, (r) => {
    const part = proper(r, 3, 8);
    if (part.n === 1) return null;
    const whole = W(part.n * int(r, 1, 6));
    return howMany(whole, part);
  }, checkDivide),
  type('r-servings', 0, (r) => {
    const [stuff, holder] = pick(r, [['trail mix', 'snack bags'], ['juice', 'glasses'], ['yogurt', 'jars'], ['soup', 'bowls']]);
    const part = proper(r, 2, 4);
    const q = int(r, 3, 12);
    const whole = mul(part, W(q));
    return whole.d === 1 && val(whole) >= 2
      ? Q(`You have ${txt(whole)} cups of ${stuff}. Each serving is ${txt(part)} cup. How many ${holder} can you fill with one serving each?`,
        num(W(q), holder), { a: P(whole), b: P(part), holder }, oneWhole(part.d, '1 cup', part.n))
      : null;
  }, ({ a, b, holder }) => num(red(kcf(a, b)), holder)),
  type('r-share', 0, (r) => {
    const [stuff, unit] = pick(r, [['clay', 'pound'], ['juice', 'liter'], ['paint', 'gallon'], ['rice', 'kilogram']]);
    const a = int(r, 1, 9);
    const k = int(r, 2, 12);
    const q = F(a, k);
    if (q.d === 1 || !friendly(q)) return null;
    return Q(`${a} ${unit}${a > 1 ? 's' : ''} of ${stuff} ${a > 1 ? 'are' : 'is'} shared equally by ${k} students. How much ${stuff} does each student get?`,
      count(q, unit), { a, k, unit });
  }, ({ a, k, unit }) => count(red(kcf([a, 1], [k, 1])), unit)),
  type('r-ribbon', 0, (r) => {
    const [thing, unit] = pick(r, [['ribbon', 'meter'], ['rope', 'yard'], ['wire', 'foot'], ['board', 'foot']]);
    const len = int(r, 3, 12);
    const d = int(r, 2, 6);
    return Q(`${an(`${len}`)} ${len}-${unit} ${thing} is cut into pieces that are 1/${d} ${unit} long. How many pieces are there?`,
      num(W(len * d), 'pieces'), { len, d }, oneWhole(d, `1 ${unit}`));
  }, ({ len, d }) => num(red(kcf([len, 1], [1, d])), 'pieces')),
  type('r-cut-equal', 0, (r) => {
    const x = proper(r, 3, 8);
    const k = int(r, 2, 6);
    const q = div(x, W(k));
    if (!friendly(q)) return null;
    const unit = pick(r, ['yard', 'meter']);
    return Q(`${txt(x)} ${unit} of fabric is cut into ${k} equal pieces. How long is each piece?`, num(q, unit), { a: P(x), k, unit });
  }, ({ a, k, unit }) => num(red(kcf(a, [k, 1])), unit)),

  // ---- 1 Multiply by the Reciprocal ----
  type('r-recip', 1, (r) => {
    const f = proper(r, 3, 12);
    return Q(`What is the reciprocal of ${top(f)}?`, flipped(div(W(1), f)), { a: P(f) });
  }, ({ a }) => flipped(red([a[1], a[0]]))),
  type('r-rewrite', 1, (r) => {
    const a = proper(r, 2, 9);
    const b = proper(r, 3, 12);
    return Q(`${top(a)} ÷ ${top(b)} = ${top(a)} × ?. What number goes where the ? is?`, flipped(div(W(1), b)), { b: P(b) });
  }, ({ b }) => flipped(red([b[1], b[0]]))),
  type('r-frac-div-frac', 1, (r) => {
    const a = proper(r, 2, 10);
    const b = proper(r, 2, 8);
    return !eq(a, b) && friendly(div(a, b)) ? divide(a, b) : null;
  }, checkDivide),
  type('r-frac-div-whole', 1, (r) => {
    const a = proper(r, 2, 8);
    const k = int(r, 2, 6);
    return friendly(div(a, W(k))) ? divide(a, W(k)) : null;
  }, checkDivide),
  type('r-whole-div-frac', 1, (r) => {
    const a = W(int(r, 2, 12));
    const b = proper(r, 3, 8);
    return b.n > 1 && friendly(div(a, b)) ? divide(a, b) : null;
  }, checkDivide),

  // ---- 2 Dividing Mixed Numbers ----
  type('r-to-improper', 2, (r) => numerator(int(r, 2, 6), proper(r, 2, 8)), checkNumerator),
  type('r-mixed-top', 2, (r) => leftover(int(r, 2, 9), spread(r, 9, 12)), checkLeftover),
  type('r-mixed-div-frac', 2, (r) => {
    const a = mixed(r, 1, 4, 2, 6);
    const b = proper(r, 2, 8);
    return friendly(div(a, b)) ? divide(a, b) : null;
  }, checkDivide),
  type('r-mixed-div-whole', 2, (r) => {
    const a = mixed(r, 1, 6, 2, 6);
    const k = int(r, 2, 6);
    return friendly(div(a, W(k))) ? divide(a, W(k)) : null;
  }, checkDivide),
  type('r-mixed-div-mixed', 2, (r) => {
    const b = mixed(r, 1, 3, 2, 5);
    const a = mul(b, W(int(r, 2, 8))); // whole-number quotient
    return val(a) <= 25 ? divide(a, b) : null;
  }, checkDivide),
  type('r-board', 2, (r) => {
    const piece = mixed(r, 1, 2, 2, 4);
    const q = int(r, 2, 8);
    const len = mul(piece, W(q));
    const [thing, unit, abbr] = pick(r, [['board', 'foot', 'feet'], ['pipe', 'meter', 'meters'], ['ribbon', 'inch', 'inches']]);
    return Q(`${an(txt(len))} ${txt(len)}-${unit} ${thing} is cut into pieces that are each ${txt(piece)} ${abbr} long. How many pieces are there?`,
      num(W(q), 'pieces'), { a: P(len), b: P(piece) }, two([[thing, len, abbr], ['1 piece', piece, abbr]]));
  }, ({ a, b }) => num(red(kcf(a, b)), 'pieces')),

  // ---- 3 Find the Missing Number ----
  type('r-miss-dividend', 3, (r) => {
    const d = proper(r, 2, 8);
    const q = W(int(r, 2, 12));
    const x = mul(q, d);
    return friendly(x) ? Q(`? ÷ ${txt(d)} = ${txt(q)}`, num(x), { q: P(q), d: P(d) }) : null;
  }, ({ q, d }) => num(red(times(q, d)))),
  type('r-miss-factor-unit', 3, (r) => {
    const f = F(1, int(r, 2, 8));
    const c = mixed(r, 1, 6, 2, 4);
    const x = div(c, f);
    return friendly(x) ? Q(r() < 0.5 ? `? × ${txt(f)} = ${txt(c)}` : `${txt(f)} × ? = ${txt(c)}`, num(x), { c: P(c), a: P(f) }) : null;
  }, ({ c, a }) => num(red(kcf(c, a)))),
  type('r-miss-divisor', 3, (r) => {
    const n = int(r, 1, 9);
    const q = int(r, 2, 12);
    const x = F(n, q);
    return x.d > 1 && friendly(x) ? Q(`${n} ÷ ? = ${q}`, num(x), { n: [n, 1], q: [q, 1] }) : null;
  }, ({ n, q }) => num(red(kcf(n, q)))),
  type('r-miss-factor', 3, (r) => {
    const f = proper(r, 3, 8);
    const c = W(int(r, 2, 12));
    const x = div(c, f);
    return f.n > 1 && friendly(x) ? Q(r() < 0.5 ? `? × ${txt(f)} = ${txt(c)}` : `${txt(f)} × ? = ${txt(c)}`, num(x), { c: P(c), a: P(f) }) : null;
  }, ({ c, a }) => num(red(kcf(c, a)))),
  type('r-miss-frac-divisor', 3, (r) => {
    const n = proper(r, 2, 8);
    const q = W(int(r, 2, 6));
    const x = div(n, q);
    return friendly(x) ? Q(`${txt(n)} ÷ ? = ${txt(q)}`, num(x), { n: P(n), q: P(q) }) : null;
  }, ({ n, q }) => num(red(kcf(n, q)))),

  // ---- 4 Comparing with Division ----
  type('r-heavy', 4, (r) => {
    const [a, b] = pick(r, [['dog', 'cat'], ['box', 'bag'], ['goat', 'hen'], ['chair', 'lamp']]);
    const s = int(r, 4, 15);
    const k = int(r, 2, 8);
    return asMany(W(s * k), W(s), 'times as heavy',
      `A ${a} weighs ${s * k} pounds. A ${b} weighs ${s} pounds. How many times as heavy as the ${b} is the ${a}?`,
      [[a, W(s * k), 'lb'], [b, W(s), 'lb']]);
  }, checkAs),
  type('r-ran', 4, (r) => {
    const [n1, n2] = pair2(r);
    const s = int(r, 2, 6);
    const big = int(r, s + 1, 20);
    if (!friendly(F(big, s))) return null;
    return asMany(W(big), W(s), 'times as far', `${n1} ran ${s} miles. ${n2} ran ${big} miles. How many times as far as ${n1} did ${n2} run?`,
      [[n2, W(big), 'miles'], [n1, W(s), 'miles']]);
  }, checkAs),
  type('r-fraction-of', 4, (r) => {
    const [n1, n2] = pair2(r);
    const big = int(r, 6, 24);
    const s = int(r, 2, big - 1);
    const q = F(s, big);
    if (!friendly(q)) return null;
    return Q(`${n1} has ${s} cups of juice. ${n2} has ${big} cups. What fraction of ${n2}'s juice does ${n1} have?`,
      num(q), { a: [s, 1], b: [big, 1] }, two([[n2, W(big), 'cups'], [n1, W(s), 'cups']]));
  }, checkDivide),
  type('r-frac-lengths', 4, (r) => {
    const k = int(r, 2, 7); // picked first, so "2 times" is not the usual answer
    const d = int(r, k + 1, 12);
    const s = F(int(r, 1, Math.floor((d - 1) / k)), d);
    const big = mul(s, W(k));
    return asMany(big, s, 'times as long',
      `One ribbon is ${txt(big)} meter long. Another is ${txt(s)} meter long. How many times as long as the short ribbon is the long one?`,
      [['long', big, 'm'], ['short', s, 'm']]);
  }, checkAs),
  type('r-plant-tree', 4, (r) => {
    const [a, b] = pick(r, [['tree', 'plant'], ['flagpole', 'fence'], ['house', 'bush']]);
    const big = int(r, 3, 15);
    const s = proper(r, 2, 4);
    const q = div(W(big), s);
    if (!friendly(q)) return null;
    return asMany(W(big), s, 'times as tall',
      `A ${b} is ${txt(s)} foot tall. A ${a} is ${big} feet tall. How many times as tall as the ${b} is the ${a}?`,
      [[a, W(big), 'ft'], [b, s, 'ft']]);
  }, checkAs),
  type('r-walked', 4, (r) => {
    const [n1, n2] = pair2(r);
    const a = proper(r, 2, 8);
    const b = proper(r, 2, 8);
    if (val(a) <= val(b) || !friendly(div(a, b))) return null;
    return asMany(a, b, 'times as far',
      `${n1} walked ${txt(a)} mile. ${n2} walked ${txt(b)} mile. How many times as far as ${n2} did ${n1} walk?`,
      [[n1, a, 'mile'], [n2, b, 'mile']]);
  }, checkAs),

  // ---- 5 Volume with Fractions ----
  type('r-volume-half', 5, (r) => {
    const edges = [proper(r, 2, 4), W(int(r, 2, 8)), W(int(r, 2, 8))];
    if (r() < 0.5) edges.reverse();
    return friendly(volume(edges), 4) ? askVolume(edges, pick(r, UNITS.slice(1))) : null;
  }, checkVolume),
  type('r-volume-mixed', 5, (r) => {
    const edges = [W(int(r, 2, 6)), add(W(int(r, 1, 3)), pick(r, [F(1, 2), F(1, 4), F(1, 3)])), W(int(r, 2, 6))];
    return friendly(volume(edges), 4, 150) ? askVolume(edges, pick(r, UNITS.slice(1))) : null;
  }, checkVolume),
  type('r-missing-edge', 5, (r) => askEdge([W(int(r, 3, 9)), W(int(r, 2, 6)), W(int(r, 2, 9))], int(r, 0, 2), pick(r, UNITS)), checkEdge),
  type('r-height-mixed', 5, (r) => {
    const l = W(2 * int(r, 1, 4));
    const w = add(W(int(r, 1, 4)), F(1, 2));
    return askEdge([l, w, W(int(r, 2, 8))], 2, pick(r, UNITS.slice(1)));
  }, checkEdge),
  type('r-row-cubes', 5, (r) => {
    const d = pick(r, [2, 3, 4, 8]);
    const len = add(W(int(r, 2, 8)), F(1, 2));
    const [unit, abbr] = pick(r, [['inch', 'in'], ['foot', 'ft'], ['centimeter', 'cm']]);
    const q = mul(len, W(d));
    return q.d === 1 ? Q(`How many 1/${d}-${unit} cubes fit in a row along ${an(txt(len)).toLowerCase()} ${txt(len)}-${unit} edge?`,
      num(q, 'cubes'), { len: P(len), d }, oneWhole(d, `1 ${abbr}`)) : null;
  }, ({ len, d }) => num(red(kcf(len, [1, d])), 'cubes')),
];

// =====================================================================
// Expert
// =====================================================================
// Decimals whose reciprocal is a friendly fraction.
const DECIMALS = ['0.04', '0.05', '0.1', '0.125', '0.2', '0.25', '0.4', '0.5', '0.6', '0.75', '0.8', '1.2', '1.25',
  '1.5', '1.6', '1.75', '2.25', '2.4', '2.5', '2.75', '3.5', '4.5', '5.5'];

const H = [
  // ---- 0 Division Meanings ----
  type('h-unit-in-mixed', 0, (r) => {
    const d = pick(r, [3, 4, 5, 6, 8]);
    const x = add(W(int(r, 2, 9)), F(int(r, 1, d - 1), d));
    return howMany(x, F(1, x.d * (x.d <= 4 ? int(r, 1, 2) : 1)));
  }, checkDivide),
  type('h-full-bag', 0, (r) => {
    const f = proper(r, 3, 8);
    if (f.n === 1) return null;
    const total = W(f.d * int(r, 1, 6));
    const part = mul(total, f);
    const [thing, stuff, verb, unit] = pick(r, [['bag of rice', 'bag', 'weighs', 'pound'], ['box of sand', 'box', 'weighs', 'kilogram'], ['tank of gas', 'tank', 'holds', 'gallon']]);
    return Q(`${txt(f)} of a ${thing} ${verb} ${amount(part, unit)}. How much does the full ${stuff} ${verb === 'holds' ? 'hold' : 'weigh'}?`,
      count(total, unit), { a: P(part), b: P(f), unit }, tape([[`full ${stuff}`, f.d], [amount(part, unit), f.n]]));
  }, ({ a, b, unit }) => count(red(kcf(a, b)), unit)),
  type('h-jug', 0, (r) => {
    const f = proper(r, 3, 6);
    if (f.n === 1) return null;
    const jug = mixed(r, 1, 5, 2, 4);
    const q = div(jug, f);
    if (!friendly(q)) return null;
    return Q(`${an(txt(jug))} ${txt(jug)}-gallon jug fills ${txt(f)} of a bucket. How many gallons fill the whole bucket?`,
      count(q, 'gallon'), { a: P(jug), b: P(f) }, tape([['bucket', f.d], [amount(jug, 'gallon'), f.n]]));
  }, ({ a, b }) => count(red(kcf(a, b)), 'gallon')),
  type('h-shift-left', 0, (r) => {
    const shift = pick(r, [F(2, 3), F(3, 4), F(3, 2), F(4, 3), F(5, 6), F(5, 4), F(7, 4), F(8, 3), F(5, 2), F(5, 3), F(7, 6), F(7, 8), F(9, 4)]);
    const day = int(r, 3, 12);
    const full = Math.floor(val(div(W(day), shift)));
    const left = sub(W(day), mul(shift, W(full)));
    if (left.n === 0 || full < 2) return null;
    return Q(`You fit as many full ${txt(shift)}-hour shifts as you can into ${an(`${day}`).toLowerCase()} ${day}-hour day. How many hours are left over?`,
      count(left, 'hour'), { day, s: P(shift) });
  }, ({ day, s: [n, d] }) => count(red([(day * d) % n, d]), 'hour')),
  type('h-batch-part', 0, (r) => {
    const cup = proper(r, 2, 5);
    const have = mixed(r, 1, 6, 2, 4);
    const q = div(have, cup);
    const part = sub(q, W(Math.floor(val(q))));
    if (part.n === 0 || val(q) < 2 || !friendly(part)) return null;
    const stuff = pick(r, ['sugar', 'flour', 'oats', 'milk']);
    return Q(`One batch uses ${txt(cup)} cup of ${stuff}. You have ${txt(have)} cups. After all the full batches, what fraction of another batch can you make?`,
      num(part, 'batch'), { a: P(have), b: P(cup) });
  }, ({ a, b }) => { const [n, d] = kcf(a, b); return num(red([n % d, d]), 'batch'); }),

  // ---- 1 Multiply by the Reciprocal ----
  type('h-recip-mixed', 1, (r) => {
    const x = mixed(r, 1, 6, 2, 8);
    return Q(`What is the reciprocal of ${txt(x)}?`, flipped(div(W(1), x)), { a: P(x) });
  }, ({ a }) => flipped(red([a[1], a[0]]))),
  type('h-recip-decimal', 1, (r) => {
    const s = pick(r, DECIMALS);
    return Q(`What is the reciprocal of ${s}?`, flipped(div(W(1), fromDecimalString(s))), { s });
  }, ({ s }) => {
    const places = s.split('.')[1].length;
    return flipped(red([10 ** places, Number(s.replace('.', ''))]));
  }),
  type('h-greater-value', 1, (r) => {
    const a = proper(r, 2, 8);
    const b = F(1, int(r, 2, 12));
    const c = proper(r, 2, 8);
    const k = int(r, 2, 12);
    const [x, y] = [div(a, b), mul(c, W(k))];
    if (eq(x, y) || !friendly(x) || !friendly(y)) return null;
    const parts = [`${txt(a)} ÷ ${txt(b)}`, `${txt(c)} × ${k}`];
    if (r() < 0.5) parts.reverse();
    return Q(`Which value is greater, ${parts[0]} or ${parts[1]}? Type the greater value.`, num(val(x) > val(y) ? x : y),
      { a: P(a), b: P(b), c: P(c), k });
  }, ({ a, b, c, k }) => {
    const x = kcf(a, b);
    const y = times(c, [k, 1]);
    return num(red(x[0] * y[1] > y[0] * x[1] ? x : y));
  }),
  type('h-frac-div', 1, (r) => {
    const a = proper(r, 6, 12);
    const q = proper(r, 3, 9);
    const d = div(a, r() < 0.5 ? q : div(W(1), q)); // divisor that gives a quotient of q or 1/q
    return d.d > 1 && d.d <= 12 && val(d) < 4 && friendly(div(a, d)) ? divide(a, d) : null;
  }, checkDivide),
  type('h-parens', 1, (r) => {
    const a = proper(r, 2, 8);
    const b = proper(r, 2, 10);
    const c = proper(r, 2, 6);
    const q = div(div(a, b), c);
    if (eq(a, b) || !friendly(div(a, b)) || !friendly(q)) return null;
    return Q(`(${txt(a)} ÷ ${txt(b)}) ÷ ${txt(c)} = ?`, num(q), { a: P(a), b: P(b), c: P(c) });
  }, ({ a, b, c }) => num(red(kcf(kcf(a, b), c)))),

  // ---- 2 Dividing Mixed Numbers ----
  type('h-to-improper', 2, (r) => numerator(int(r, 5, 12), proper(r, 3, 12)), checkNumerator),
  type('h-mixed-div-mixed', 2, (r) => {
    const a = mixed(r, 1, 6, 2, 8);
    const b = mixed(r, 1, 3, 2, 8);
    return !eq(a, b) && friendly(div(a, b)) ? divide(a, b) : null;
  }, checkDivide),
  type('h-mixed-less', 2, (r) => {
    const a = mixed(r, 1, 3, 2, 8);
    const b = mixed(r, 2, 6, 2, 8);
    return val(a) < val(b) && friendly(div(a, b)) ? divide(a, b) : null;
  }, checkDivide),
  type('h-trail', 2, (r) => {
    const step = mixed(r, 1, 3, 2, 4);
    const q = int(r, 3, 12);
    const len = mul(step, W(q));
    if (len.d === 1 && r() < 0.7) return null;
    const who = pick(r, ['Hikers', 'Bikers', 'Runners']);
    return Q(`A trail is ${txt(len)} miles long. ${who} rest every ${txt(step)} miles. How many equal sections is the trail split into?`,
      num(W(q), 'sections'), { a: P(len), b: P(step) });
  }, ({ a, b }) => num(red(kcf(a, b)), 'sections')),
  type('h-mixed-parens', 2, (r) => {
    const a = mixed(r, 2, 6, 2, 4);
    const b = mixed(r, 1, 2, 2, 4);
    const c = mixed(r, 1, 2, 2, 4);
    const q = div(div(a, b), c);
    if (eq(a, b) || !friendly(div(a, b)) || !friendly(q)) return null;
    return Q(`(${txt(a)} ÷ ${txt(b)}) ÷ ${txt(c)} = ?`, num(q), { a: P(a), b: P(b), c: P(c) });
  }, ({ a, b, c }) => num(red(kcf(kcf(a, b), c)))),

  // ---- 3 Find the Missing Number ----
  type('h-miss-dividend', 3, (r) => {
    const d = proper(r, 3, 8);
    const q = mixed(r, 1, 8, 2, 6);
    const x = mul(q, d);
    return friendly(x) ? Q(`? ÷ ${txt(d)} = ${txt(q)}`, num(x), { q: P(q), d: P(d) }) : null;
  }, ({ q, d }) => num(red(times(q, d)))),
  type('h-miss-divisor', 3, (r) => {
    const n = proper(r, 3, 12);
    const q = r() < 0.5 ? W(int(r, 2, 9)) : proper(r, 2, 6);
    const x = div(n, q);
    return !eq(n, q) && x.d > 1 && friendly(x) ? Q(`${txt(n)} ÷ ? = ${txt(q)}`, num(x), { n: P(n), q: P(q) }) : null;
  }, ({ n, q }) => num(red(kcf(n, q)))),
  type('h-miss-factor', 3, (r) => {
    const a = proper(r, 2, 8);
    const x = proper(r, 3, 9);
    const c = mul(a, x);
    return friendly(c) ? Q(r() < 0.5 ? `? × ${txt(a)} = ${txt(c)}` : `${txt(a)} × ? = ${txt(c)}`, num(x), { c: P(c), a: P(a) }) : null;
  }, ({ c, a }) => num(red(kcf(c, a)))),
  type('h-miss-mixed-factor', 3, (r) => {
    const a = mixed(r, 1, 3, 2, 4);
    const x = r() < 0.5 ? W(int(r, 2, 12)) : mixed(r, 1, 5, 2, 4);
    const c = mul(a, x);
    return friendly(c) && friendly(x) ? Q(r() < 0.5 ? `? × ${txt(a)} = ${txt(c)}` : `${txt(a)} × ? = ${txt(c)}`, num(x), { c: P(c), a: P(a) }) : null;
  }, ({ c, a }) => num(red(kcf(c, a)))),
  type('h-miss-mixed-divisor', 3, (r) => {
    const x = r() < 0.5 ? W(int(r, 2, 9)) : mixed(r, 1, 3, 2, 4);
    const q = proper(r, 2, 6);
    const n = mul(x, q);
    return n.d > 1 && val(n) > 1 && friendly(n) ? Q(`${txt(n)} ÷ ? = ${txt(q)}`, num(x), { n: P(n), q: P(q) }) : null;
  }, ({ n, q }) => num(red(kcf(n, q)))),
  type('h-same-number', 3, (r) => {
    const f = proper(r, 3, 6);
    const g = proper(r, 2, 6);
    const x = W(int(r, 2, 24));
    const part = mul(f, x);
    const want = mul(g, x);
    if (eq(f, g) || !friendly(part) || !friendly(want)) return null;
    return Q(`${txt(f)} of a number is ${txt(part)}. What is ${txt(g)} of the same number?`, num(want),
      { f: P(f), part: P(part), g: P(g) }, tape([['number', f.d], [txt(part), f.n]]));
  }, ({ f, part, g }) => num(red(times(kcf(part, f), g)))),

  // ---- 4 Comparing with Division ----
  type('h-turtle', 4, (r) => {
    const s = proper(r, 3, 12);
    const q = int(r, 2, 6) * s.d;
    const big = mul(s, W(q));
    const [a, b] = pick(r, [['turtle', 'rabbit'], ['snail', 'mouse'], ['duck', 'fox']]);
    if (q > 40) return null;
    return asMany(big, s, 'times as far',
      `A ${a} went ${txt(s)} mile. A ${b} went ${amount(big, 'mile')}. How many times as far as the ${a} did the ${b} go?`,
      [[b, big, 'mi'], [a, s, 'mi']]);
  }, checkAs),
  type('h-backpack', 4, (r) => {
    const [n1, n2] = pair2(r);
    const s = int(r, 3, 8);
    const big = mixed(r, s, 14, 2, 4);
    const q = div(big, W(s));
    if (val(big) <= s || !friendly(q)) return null;
    return asMany(big, W(s), 'times as heavy',
      `${n1}'s backpack weighs ${txt(big)} lb. ${n2}'s weighs ${s} lb. How many times as heavy as ${n2}'s is ${n1}'s?`,
      [[n1, big, 'lb'], [n2, W(s), 'lb']]);
  }, checkAs),
  type('h-what-fraction', 4, (r) => {
    const [n1, n2] = pair2(r);
    const big = mixed(r, 3, 9, 2, 4);
    const s = r() < 0.5 ? W(int(r, 2, 8)) : mixed(r, 1, 6, 2, 4);
    const q = div(s, big);
    if (val(q) >= 1 || !friendly(q)) return null;
    return Q(`${n1}'s bag weighs ${txt(s)} lb. ${n2}'s bag weighs ${txt(big)} lb. What fraction of the weight of ${n2}'s bag is the weight of ${n1}'s bag?`,
      num(q), { a: P(s), b: P(big) }, two([[n2, big, 'lb'], [n1, s, 'lb']]));
  }, checkDivide),
  type('h-find-a', 4, (r) => {
    const q = mixed(r, 1, 6, 2, 4);
    const b = proper(r, 2, 8);
    const a = mul(q, b);
    return friendly(a) ? Q(`A ÷ B = ${txt(q)} and B = ${txt(b)}. What is A?`, num(a), { q: P(q), b: P(b) }) : null;
  }, ({ q, b }) => num(red(times(q, b)))),
  type('h-reading', 4, (r) => {
    const [n1, n2] = pair2(r);
    const n3 = NAMES.find((n) => n !== n1 && n !== n2);
    const t = mixed(r, 1, 2, 2, 4);
    const f = proper(r, 2, 5);
    const g = add(W(int(r, 1, 2)), pick(r, [F(1, 2), F(1, 4), F(1, 3)]));
    const q = mul(mul(t, f), g);
    if (!friendly(q)) return null;
    return Q(`${n1} read for ${txt(t)} hours. ${n2} read ${txt(f)} as long as ${n1}. ${n3} read ${txt(g)} times as long as ${n2}. How many hours did ${n3} read?`,
      count(q, 'hour'), { t: P(t), f: P(f), g: P(g) });
  }, ({ t, f, g }) => count(red(times(times(t, f), g)), 'hour')),

  // ---- 5 Volume with Fractions ----
  type('h-cube-fraction', 5, (r) => {
    const e = pick(r, [F(1, 2), F(1, 3), F(1, 4), F(2, 3), F(3, 4), F(3, 2), F(5, 2)]);
    const unit = pick(r, UNITS.slice(1));
    return Q(`A cube has edges that are ${txt(e)} ${unit} long. What is its volume?`, num(volume([e, e, e]), `${unit}³`),
      { e: [P(e), P(e), P(e)], unit }, solid([e, e, e], unit));
  }, checkVolume),
  type('h-volume-fractions', 5, (r) => {
    const edges = [r() < 0.5 ? proper(r, 2, 4) : mixed(r, 1, 3, 2, 4), proper(r, 2, 6), W(int(r, 2, 12))];
    return friendly(volume(edges)) ? askVolume(edges, pick(r, UNITS.slice(1))) : null;
  }, checkVolume),
  type('h-cubes-fill', 5, (r) => {
    const d = pick(r, [2, 3, 4]);
    const n = [int(r, 2, 8), int(r, 2, 6), int(r, 2, 6)];
    const edges = n.map((k) => F(k, d));
    const [unit, abbr] = pick(r, [['inch', 'in'], ['foot', 'ft']]);
    return Q(`How many 1/${d}-${unit} cubes fill a box that is ${txt(edges[0])} ${abbr} long, ${txt(edges[1])} ${abbr} wide and ${txt(edges[2])} ${abbr} tall?`,
      num(W(n[0] * n[1] * n[2]), 'cubes'), { e: edges.map(P), d }, solid(edges, abbr));
  }, ({ e, d }) => num(red(kcf(e.reduce(times, [1, 1]), [1, d ** 3])), 'cubes')),
  type('h-missing-edge', 5, (r) => {
    const edges = [mixed(r, 1, 4, 2, 2), mixed(r, 1, 3, 2, 4), W(int(r, 2, 8))];
    const at = int(r, 0, 2);
    if (r() < 0.5) edges.reverse();
    return friendly(volume(edges), 8, 150) ? askEdge(edges, at, pick(r, UNITS.slice(1))) : null;
  }, checkEdge),
  type('h-water', 5, (r) => {
    const l = W(int(r, 2, 8));
    const w = W(int(r, 2, 5));
    const h = add(W(int(r, 1, 5)), pick(r, [F(0), F(1, 2)]));
    const f = pick(r, [F(1, 2), F(1, 3), F(2, 3), F(1, 4), F(3, 4)]);
    const q = volume([l, w, h, f]);
    if (!friendly(q, 4, 150)) return null;
    const unit = pick(r, ['ft', 'm', 'in']);
    return Q(`${boxText([l, w, h], unit, 'tank')} Water fills it to ${txt(f)} of its height. What is the volume of the water?`,
      num(q, `${unit}³`), { e: [l, w, h, f].map(P), unit }, solid([l, w, h], unit));
  }, checkVolume),
  type('h-buckets', 5, (r) => {
    const l = W(int(r, 2, 6));
    const w = add(W(int(r, 1, 3)), F(1, 2));
    const h = W(int(r, 2, 5));
    const b = pick(r, [F(1, 2), F(1, 4), F(3, 4), F(3, 2)]);
    const q = div(volume([l, w, h]), b);
    if (q.d !== 1 || val(q) > 200) return null;
    return Q(`${boxText([l, w, h], 'ft', 'tank')} A bucket holds ${txt(b)} ft³ of water. How many buckets of water fill the tank?`,
      num(q, 'buckets'), { e: [l, w, h].map(P), b: P(b) }, solid([l, w, h], 'ft'));
  }, ({ e, b }) => num(red(kcf(e.reduce(times, [1, 1]), b)), 'buckets')),
];

export const TYPES = { b: B, r: R, h: H };
