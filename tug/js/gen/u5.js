// Unit 5 (Decimal Arithmetic) question types, based on the Jeopardy games u5b, u5 and u5h.
// Categories: 0 Add & Subtract Decimals, 1 Multiplying Decimals, 2 Long Division,
// 3 Dividing Decimals, 4 Distributive Property, 5 Word Problems.
//
// Numbers are kept in p as whole numbers of tenths / hundredths / thousandths (or cents).
// make() works with frac.js fractions. check() works again from p by the paper method:
// whole-number arithmetic then placing the point, digit-by-digit long division, Euclid for GCF.
import { F, add, sub, mul, div, eq, toDecimal, fromDecimalString } from '../frac.js';
import { int, pick, money, amodel, bars, objs, rectShape } from './util.js';

// ---------- numbers and text ----------
const D = (k, places) => F(k, 10 ** places); // 245, 2 -> 2.45
const s = (k, places) => toDecimal(D(k, places), places); // shortest decimal text
const big = (n) => n.toLocaleString('en-US'); // 1,035
// Money as a teacher writes it: $14 for whole dollars, else $4.50; commas from $1,000.
function dollarText(v) {
  if (v.d === 1) return `$${big(v.n)}`;
  const [w, c] = money(v).slice(1).split('.');
  return `$${big(Number(w))}.${c}`;
}
const cash = (cents) => dollarText(F(cents, 100));
// "A" or "An" before a number: an 8, an 11, an 18 (and 80-89, 8.4, 11.5 ...).
const an = (numText) => (/^(8|1[18](?![\d,]))/.test(numText) ? 'An' : 'A');
// A whole number from lo to hi whose last digit is not 0 (so 2.40 does not show as 2.4).
function nz(r, lo, hi) {
  for (;;) {
    const k = int(r, lo, hi);
    if (k % 10) return k;
  }
}
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ---------- answers ----------
// Decimal text with commas from 1,000 (1,216 or 1,216.5).
function decText(v) {
  const [w, f] = toDecimal(v, 3).split('.');
  return big(Number(w)) + (f ? `.${f}` : '');
}
const num = (v, unit = '') => ({ show: decText(v) + (unit && ` ${unit}`), kind: 'num', v });
const dollars = (v) => ({ show: dollarText(v), kind: 'num', v });
const rem = (q, r) => ({ show: `${big(q)} R${r}`, kind: 'rem', v: [q, r] });

// ---------- the paper methods used by check() ----------
// Whole number n with the point moved k places left: place(1275, 3) -> 1.275.
function place(n, k) {
  const neg = n < 0;
  const digits = String(Math.abs(n)).padStart(k + 1, '0');
  const text = k ? `${digits.slice(0, -k)}.${digits.slice(-k)}` : digits;
  return fromDecimalString((neg ? '-' : '') + text);
}
// Number of decimal places in a decimal string.
const places = (str) => (str.split('.')[1] || '').length;
// Move the point k places right in a decimal string: ("0.75", 2) -> "75".
function movePoint(str, k) {
  const [w, f = ''] = str.split('.');
  const digits = w + f.padEnd(k, '0');
  const cut = w.length + k;
  const out = `${digits.slice(0, cut)}${digits.length > cut ? `.${digits.slice(cut)}` : ''}`;
  return out.replace(/^0+(?=\d)/, '');
}
// Long division of a decimal string by a whole number, one digit at a time, the point
// straight up. Stops at the point when extra = 0, else after up to `extra` more digits.
function longDivide(str, d, extra = 0) {
  const [w, f = ''] = str.split('.');
  let quotient = '';
  let r = 0;
  const step = (digit) => {
    r = r * 10 + digit;
    let q = 0;
    while (r >= d) { r -= d; q++; }
    quotient += q;
  };
  for (const c of w) step(Number(c));
  if (!extra && !f) return { q: Number(quotient), r };
  quotient += '.';
  for (let i = 0; i < f.length || (r && i < f.length + extra); i++) step(Number(f[i] ?? 0));
  return { q: fromDecimalString(quotient.replace(/^0+(?=\d)/, '')), r };
}
// Decimal ÷ decimal: move both points until the divisor is whole, then long division.
function divideDecimals(a, b) {
  const k = places(b);
  const { q, r } = longDivide(movePoint(a, k), Number(movePoint(b, k)), 6);
  return r ? F(-999999) : q; // not exact: a value no answer has
}
// Euclid.
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
// Whole-number answer of a division that should come out even.
function wholeDiv(n, d) {
  const { q, r } = longDivide(String(n), d);
  return r ? -1 : q;
}

// ---------- leak guard ----------
// make() draws numbers again (from the same stream) until the answer is not written anywhere:
// not as a number in the text, not in any picture label.
function picLabels(pic) {
  if (!pic) return [];
  if (pic.t === 'poly') return (pic.l || []).map((l) => l[2]);
  if (pic.t === 'bars') return pic.r.flatMap((row) => [row[0], row[2]]);
  if (pic.t === 'objs') return pic.r.map((row) => row[0]);
  throw new Error(`no labels for ${pic.t}`);
}
const NUMBER = /\d+(?:,\d{3})*(?:\.\d+)?|\.\d+/g;
function leaks({ text, pic, answer }) {
  const writing = [text, ...picLabels(pic)];
  if (answer.kind !== 'num') return writing.some((w) => w.includes(answer.show));
  return writing.some((w) => (w.match(NUMBER) || []).some((n) => {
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

// Two different whole numbers from lo to hi that share no factor.
function coprimePair(r, lo, hi) {
  for (;;) {
    const m = int(r, lo, hi);
    const n = int(r, lo, hi);
    if (m !== n && gcd(m, n) === 1) return [m, n];
  }
}
const order = (r, a, b) => (r() < 0.5 ? [a, b] : [b, a]);
const amodelOf = (a, parts, labels) => amodel(a, parts, String(a), labels);

// =====================================================================
// Beginner
// =====================================================================
const B = [
  // ---- 0 Add & Subtract Decimals ----
  type('b-add-tenths', 0, (r) => {
    const a = nz(r, 1, 89);
    const b = nz(r, 1, 99 - a);
    if (a + b >= 100) return null;
    return Q(`${s(a, 1)} + ${s(b, 1)} = ?`, num(add(D(a, 1), D(b, 1))), { a, b });
  }, ({ a, b }) => num(place(a + b, 1))),
  type('b-sub-tenths', 0, (r) => {
    const a = nz(r, 3, 99);
    const b = nz(r, 1, a - 1);
    return Q(`${s(a, 1)} − ${s(b, 1)} = ?`, num(sub(D(a, 1), D(b, 1))), { a, b });
  }, ({ a, b }) => num(place(a - b, 1))),
  type('b-add-hundredths-tenths', 0, (r) => {
    const h = nz(r, 11, 499);
    const t = nz(r, 1, 49);
    if (h + 10 * t >= 1000) return null;
    const [x, y] = order(r, s(h, 2), s(t, 1));
    return Q(`${x} + ${y} = ?`, num(add(D(h, 2), D(t, 1))), { h, t });
  }, ({ h, t }) => num(place(h + t * 10, 2))),
  type('b-whole-minus-tenths', 0, (r) => {
    const w = int(r, 2, 10);
    const t = nz(r, 1, 10 * w - 1);
    return Q(`${w} − ${s(t, 1)} = ?`, num(sub(F(w), D(t, 1))), { w, t });
  }, ({ w, t }) => num(place(w * 10 - t, 1))),
  type('b-run-km', 0, (r) => {
    const name = pick(r, ['Ana', 'Leo', 'Mia', 'Sam', 'Kai']);
    const a = nz(r, 5, 40);
    const b = nz(r, 105, 395);
    return Q(`${name} runs ${s(a, 1)} km in the morning and ${s(b, 2)} km after school. How far does ${name} run in all?`,
      num(add(D(a, 1), D(b, 2)), 'km'), { a, b });
  }, ({ a, b }) => num(place(a * 10 + b, 2), 'km')),

  // ---- 1 Multiplying Decimals ----
  type('b-mul-tenths-small', 1, (r) => {
    const a = int(r, 1, 9);
    const n = int(r, 2, 9);
    return Q(`${s(a, 1)} × ${n} = ?`, num(mul(D(a, 1), F(n))), { a, n });
  }, ({ a, n }) => num(place(a * n, 1))),
  type('b-mul-tenths', 1, (r) => {
    const a = nz(r, 11, 49);
    const n = int(r, 2, 5);
    return Q(`${s(a, 1)} × ${n} = ?`, num(mul(D(a, 1), F(n))), { a, n });
  }, ({ a, n }) => num(place(a * n, 1))),
  type('b-mul-tenths-tenths', 1, (r) => {
    const a = int(r, 1, 9);
    const b = int(r, 1, 9);
    return Q(`${s(a, 1)} × ${s(b, 1)} = ?`, num(mul(D(a, 1), D(b, 1))), { a, b });
  }, ({ a, b }) => num(place(a * b, 2))),
  type('b-pens', 1, (r) => {
    const [one, many, icon] = pick(r, [['pen', 'pens', '🖊️'], ['pencil', 'pencils', '✏️'], ['eraser', 'erasers', '🧽'], ['sticker', 'stickers', '⭐']]);
    const c = 5 * int(r, 2, 19);
    const n = int(r, 2, 9);
    return Q(`One ${one} costs ${cash(c)}. How much do ${n} ${many} cost?`, dollars(mul(D(c, 2), F(n))), { c, n },
      objs([[`${cash(c)} each`, icon, n]]));
  }, ({ c, n }) => dollars(place(c * n, 2))),
  type('b-laps', 1, (r) => {
    const a = int(r, 1, 9);
    const n = int(r, 2, 9);
    return Q(`One lap around the track is ${s(a, 1)} km. How far do you run in ${n} laps?`, num(mul(D(a, 1), F(n)), 'km'), { a, n });
  }, ({ a, n }) => num(place(a * n, 1), 'km')),

  // ---- 2 Long Division ----
  type('b-div-2by1', 2, (r) => {
    const q = int(r, 11, 49); // quotient first, so answers are spread out
    const d = int(r, 2, Math.floor(99 / q));
    return Q(`${q * d} ÷ ${d} = ?`, num(F(q)), { n: q * d, d });
  }, ({ n, d }) => num(F(wholeDiv(n, d)))),
  type('b-div-3by1', 2, (r) => {
    const d = int(r, 2, 9);
    const q = int(r, Math.ceil(100 / d), Math.floor(999 / d));
    return Q(`${q * d} ÷ ${d} = ?`, num(F(q)), { n: q * d, d });
  }, ({ n, d }) => num(F(wholeDiv(n, d)))),
  type('b-div-rem', 2, (r) => {
    const d = int(r, 3, 9);
    const n = int(r, 10, 99);
    if (n % d === 0) return null;
    const q = Math.floor(n / d);
    return Q(`${n} ÷ ${d} = ?`, rem(q, n - q * d), { n, d });
  }, ({ n, d }) => { const { q, r } = longDivide(String(n), d); return rem(q, r); }),
  type('b-share', 2, (r) => {
    const things = pick(r, ['stickers', 'crayons', 'cards', 'marbles', 'beads']);
    const who = pick(r, ['kid', 'friend', 'student']);
    const k = int(r, 2, 9);
    const q = int(r, 11, Math.floor(200 / k));
    return Q(`${k} ${who}s share ${q * k} ${things} equally. How many ${things} does each ${who} get?`, num(F(q), things), { n: q * k, k, things });
  }, ({ n, k, things }) => num(F(wholeDiv(n, k)), things)),

  // ---- 3 Dividing Decimals ----
  type('b-ddiv-small', 3, (r) => {
    const q = int(r, 1, 9);
    const d = int(r, 2, 9);
    if ((q * d) % 10 === 0) return null;
    return Q(`${s(q * d, 1)} ÷ ${d} = ?`, num(D(q, 1)), { n: q * d, d });
  }, ({ n, d }) => num(longDivide(s(n, 1), d).q)),
  type('b-ddiv', 3, (r) => {
    const q = nz(r, 11, 39);
    const d = int(r, 2, 9);
    if ((q * d) % 10 === 0) return null;
    return Q(`${s(q * d, 1)} ÷ ${d} = ?`, num(D(q, 1)), { n: q * d, d });
  }, ({ n, d }) => num(longDivide(s(n, 1), d).q)),
  type('b-ddiv-tenths', 3, (r) => {
    const d = int(r, 2, 9);
    const q = int(r, 2, 12);
    return Q(`${s(q * d, 1)} ÷ ${s(d, 1)} = ?`, num(F(q)), { n: q * d, d });
  }, ({ n, d }) => num(divideDecimals(s(n, 1), s(d, 1)))),
  type('b-ddiv-tenths-big', 3, (r) => {
    const d = nz(r, 11, 25);
    const q = int(r, 2, 9);
    return Q(`${s(q * d, 1)} ÷ ${s(d, 1)} = ?`, num(F(q)), { n: q * d, d });
  }, ({ n, d }) => num(divideDecimals(s(n, 1), s(d, 1)))),
  type('b-share-money', 3, (r) => {
    const k = int(r, 2, 5);
    const each = 5 * int(r, 21, 99);
    if (each % 100 === 0) return null;
    return Q(`${k} friends share ${cash(each * k)} equally. How much does each friend get?`, dollars(D(each, 2)), { c: each * k, k });
  }, ({ c, k }) => dollars(longDivide(s(c, 2), k, 2).q)),

  // ---- 4 Distributive Property ----
  type('b-dist', 4, (r) => {
    const [a, b, c] = [int(r, 2, 5), int(r, 1, 10), int(r, 1, 10)];
    return Q(`${a}(${b} + ${c}) = ?`, num(F(a * b + a * c)), { a, b, c }, amodelOf(a, [b, c], [String(b), String(c)]));
  }, ({ a, b, c }) => num(F(a * (b + c)))),
  type('b-dist-back', 4, (r) => {
    const [a, b, c] = [int(r, 2, 5), int(r, 1, 9), int(r, 1, 9)];
    if (b === c) return null;
    return Q(`Use the distributive property: ${a} × ${b} + ${a} × ${c} = ?`, num(F(a * (b + c))), { a, b, c },
      amodelOf(a, [b, c], [String(b), String(c)]));
  }, ({ a, b, c }) => num(F(a * b + a * c))),
  type('b-gcf', 4, (r) => {
    const g = int(r, 2, 10);
    const [m, n] = coprimePair(r, 2, 5);
    if (g * Math.max(m, n) > 30) return null;
    return Q(`What is the GCF of ${g * Math.min(m, n)} and ${g * Math.max(m, n)}?`, num(F(g)), { x: g * m, y: g * n });
  }, ({ x, y }) => num(F(gcd(x, y)))),
  type('b-dist-2digit', 4, (r) => {
    const a = int(r, 2, 5);
    const n = nz(r, 11, 39);
    const [t, o] = [n - (n % 10), n % 10];
    return Q(`Use the distributive property to find ${a} × ${n}.`, num(F(a * t + a * o)), { a, n },
      amodelOf(a, [t, o], [String(t), String(o)]));
  }, ({ a, n }) => num(F(a * n))),

  // ---- 5 Word Problems ----
  type('b-ribbons', 5, (r) => {
    // Names, not colours: the bars are drawn in the theme's colours.
    const [n1, n2] = pick(r, [['Maya', 'Leo'], ['Rosa', 'Omar'], ['Ana', 'Kai']]);
    const a = nz(r, 5, 50);
    const b = nz(r, 5, 50);
    return Q(`${n1}'s ribbon is ${s(a, 1)} m long. ${n2}'s ribbon is ${s(b, 1)} m long. What is their total length?`,
      num(add(D(a, 1), D(b, 1)), 'm'), { a, b }, bars([[n1, D(a, 1), `${s(a, 1)} m`], [n2, D(b, 1), `${s(b, 1)} m`]]));
  }, ({ a, b }) => num(place(a + b, 1), 'm')),
  type('b-spend', 5, (r) => {
    const w = int(r, 2, 10);
    const c = 5 * int(r, 5, 20 * w - 1);
    if (c % 100 === 0) return null;
    return Q(`You have $${w}. You spend ${cash(c)}. How much is left?`, dollars(sub(F(w), D(c, 2))), { w, c });
  }, ({ w, c }) => dollars(place(w * 100 - c, 2))),
  type('b-bottles', 5, (r) => {
    const v = int(r, 1, 9);
    const n = int(r, 2, 9);
    return Q(`A bottle holds ${s(v, 1)} L of water. How much water is in ${n} bottles?`, num(mul(D(v, 1), F(n)), 'L'), { v, n },
      objs([[`${s(v, 1)} L each`, '🧴', n]]));
  }, ({ v, n }) => num(place(v * n, 1), 'L')),
  type('b-pour', 5, (r) => {
    const q = nz(r, 2, 29);
    const k = int(r, 2, 6);
    return Q(`${s(q * k, 1)} L of water is poured equally into ${k} bottles. How much is in each bottle?`, num(D(q, 1), 'L'), { n: q * k, k });
  }, ({ n, k }) => num(longDivide(s(n, 1), k, 2).q, 'L')),
  type('b-ropes', 5, (r) => {
    const a = nz(r, 15, 60);
    const b = nz(r, 5, a - 5);
    return Q(`Rope A is ${s(a, 1)} m long. Rope B is ${s(b, 1)} m long. How much longer is Rope A?`,
      num(sub(D(a, 1), D(b, 1)), 'm'), { a, b }, bars([['Rope A', D(a, 1), `${s(a, 1)} m`], ['Rope B', D(b, 1), `${s(b, 1)} m`]]));
  }, ({ a, b }) => num(place(a - b, 1), 'm')),
  type('b-bags', 5, (r) => {
    const [stuff, unit] = pick(r, [['rice', 'kg'], ['flour', 'kg'], ['sand', 'kg'], ['juice', 'L']]);
    const holder = unit === 'L' ? 'jug' : 'bag';
    const d = int(r, 2, 9);
    const n = int(r, 2, 12);
    return Q(`Each ${holder} holds ${s(d, 1)} ${unit} of ${stuff}. How many ${holder}s do you need for ${s(d * n, 1)} ${unit}?`,
      num(div(D(d * n, 1), D(d, 1)), `${holder}s`), { t: d * n, d, holder });
  }, ({ t, d, holder }) => num(divideDecimals(s(t, 1), s(d, 1)), `${holder}s`)),
];

// =====================================================================
// Intermediate
// =====================================================================
const R = [
  // ---- 0 Add & Subtract Decimals ----
  type('r-add-hundredths-tenths', 0, (r) => {
    const h = nz(r, 101, 3999);
    const t = nz(r, 11, 499);
    if (h + 10 * t > 5000) return null;
    const [x, y] = order(r, s(h, 2), s(t, 1));
    return Q(`${x} + ${y} = ?`, num(add(D(h, 2), D(t, 1))), { h, t });
  }, ({ h, t }) => num(place(h + 10 * t, 2))),
  type('r-sub-mixed', 0, (r) => {
    const h = nz(r, 101, 4999);
    const t = nz(r, 11, 499);
    if (h === 10 * t) return null;
    const [big2, small2] = h > 10 * t ? [s(h, 2), s(t, 1)] : [s(t, 1), s(h, 2)];
    return Q(`${big2} − ${small2} = ?`, num(h > 10 * t ? sub(D(h, 2), D(t, 1)) : sub(D(t, 1), D(h, 2))), { h, t });
  }, ({ h, t }) => num(place(Math.abs(h - 10 * t), 2))),
  type('r-add-hundredths', 0, (r) => {
    const a = nz(r, 101, 2999);
    const b = nz(r, 101, 2999);
    if (a + b > 5000) return null; // sums up to 50
    return Q(`${s(a, 2)} + ${s(b, 2)} = ?`, num(add(D(a, 2), D(b, 2))), { a, b });
  }, ({ a, b }) => num(place(a + b, 2))),
  type('r-whole-minus', 0, (r) => {
    const w = int(r, 5, 50);
    const k = nz(r, 101, w * 100 - 1);
    return Q(`${w} − ${s(k, 2)} = ?`, num(sub(F(w), D(k, 2))), { w, k });
  }, ({ w, k }) => num(place(w * 100 - k, 2))),
  type('r-rope', 0, (r) => {
    const L = int(r, 10, 50);
    const c1 = nz(r, 101, L * 50);
    const c2 = nz(r, 101, L * 50);
    if (c1 + c2 > L * 100 - 50) return null;
    return Q(`A rope is ${L} m long. You cut off ${s(c1, 2)} m and then ${s(c2, 2)} m. How much rope is left?`,
      num(sub(F(L), add(D(c1, 2), D(c2, 2))), 'm'), { L, c1, c2 },
      bars([['rope', L, `${L} m`], ['cut 1', D(c1, 2), `${s(c1, 2)} m`], ['cut 2', D(c2, 2), `${s(c2, 2)} m`]]));
  }, ({ L, c1, c2 }) => num(place(L * 100 - c1 - c2, 2), 'm')),

  // ---- 1 Multiplying Decimals ----
  type('r-mul-tenths', 1, (r) => {
    const a = nz(r, 11, 99);
    const n = int(r, 2, 9);
    return Q(`${s(a, 1)} × ${n} = ?`, num(mul(D(a, 1), F(n))), { a, n });
  }, ({ a, n }) => num(place(a * n, 1))),
  type('r-mul-hundredths', 1, (r) => {
    const a = nz(r, 11, 999);
    const n = int(r, 2, 9);
    return Q(`${s(a, 2)} × ${n} = ?`, num(mul(D(a, 2), F(n))), { a, n });
  }, ({ a, n }) => num(place(a * n, 2))),
  type('r-mul-tenths-tenths', 1, (r) => {
    const a = nz(r, 1, 99);
    const b = nz(r, 1, 29);
    return Q(`${s(a, 1)} × ${s(b, 1)} = ?`, num(mul(D(a, 1), D(b, 1))), { a, b });
  }, ({ a, b }) => num(place(a * b, 2))),
  type('r-mul-hundredths-tenths', 1, (r) => {
    const a = nz(r, 11, 999);
    const b = nz(r, 1, 29);
    const [x, y] = order(r, s(a, 2), s(b, 1));
    return Q(`${x} × ${y} = ?`, num(mul(D(a, 2), D(b, 1))), { a, b });
  }, ({ a, b }) => num(place(a * b, 3))),
  type('r-plant', 1, (r) => {
    const g = nz(r, 11, 399);
    const n = int(r, 3, 9);
    return Q(`A plant grows ${s(g, 2)} cm each week. How much does it grow in ${n} weeks?`, num(mul(D(g, 2), F(n)), 'cm'), { g, n });
  }, ({ g, n }) => num(place(g * n, 2), 'cm')),

  // ---- 2 Long Division ----
  type('r-div-3by1', 2, (r) => {
    const d = int(r, 3, 9);
    const q = int(r, Math.ceil(100 / d), Math.floor(999 / d));
    return Q(`${q * d} ÷ ${d} = ?`, num(F(q)), { n: q * d, d });
  }, ({ n, d }) => num(F(wholeDiv(n, d)))),
  type('r-div-3by2', 2, (r) => {
    const d = nz(r, 11, 40);
    const q = int(r, Math.max(3, Math.ceil(100 / d)), Math.floor(999 / d));
    return Q(`${q * d} ÷ ${d} = ?`, num(F(q)), { n: q * d, d });
  }, ({ n, d }) => num(F(wholeDiv(n, d)))),
  type('r-div-rem', 2, (r) => {
    const d = int(r, 3, 9);
    const n = int(r, 100, 999);
    if (n % d === 0) return null;
    const q = Math.floor(n / d);
    return Q(`${n} ÷ ${d} = ?`, rem(q, n - q * d), { n, d });
  }, ({ n, d }) => { const { q, r } = longDivide(String(n), d); return rem(q, r); }),
  type('r-div-rem-2digit', 2, (r) => {
    const d = int(r, 11, 30);
    const n = int(r, 100, 999);
    if (n % d === 0) return null;
    const q = Math.floor(n / d);
    return Q(`${n} ÷ ${d} = ?`, rem(q, n - q * d), { n, d });
  }, ({ n, d }) => { const { q, r } = longDivide(String(n), d); return rem(q, r); }),
  type('r-bus', 2, (r) => {
    const [people, car, cars, lo, hi, caps] = pick(r, [
      ['students', 'bus', 'buses', 100, 400, [20, 25, 30, 35, 40, 45, 50]],
      ['players', 'van', 'vans', 30, 99, [7, 8, 9, 10, 12, 15]],
      ['people', 'boat', 'boats', 50, 200, [12, 15, 16, 18, 20, 24]],
    ]);
    const n = int(r, lo, hi);
    const cap = pick(r, caps);
    if (n % cap === 0) return null;
    return Q(`${n} ${people} go on a trip. Each ${car} holds ${cap} ${people}. How many ${cars} are needed?`,
      num(F(Math.ceil(n / cap)), cars), { n, cap, cars });
  }, ({ n, cap, cars }) => {
    let k = 0;
    for (let seats = 0; seats < n; seats += cap) k++; // add one more until everyone has a seat
    return num(F(k), cars);
  }),

  // ---- 3 Dividing Decimals ----
  type('r-ddiv-1digit', 3, (r) => {
    const q = nz(r, 11, 99);
    const d = int(r, 2, 9);
    if ((q * d) % 10 === 0) return null;
    return Q(`${s(q * d, 1)} ÷ ${d} = ?`, num(D(q, 1)), { n: q * d, d });
  }, ({ n, d }) => num(longDivide(s(n, 1), d).q)),
  type('r-ddiv-tenths', 3, (r) => {
    const d = nz(r, 2, 25);
    const q = int(r, 2, 60);
    return Q(`${s(q * d, 1)} ÷ ${s(d, 1)} = ?`, num(div(D(q * d, 1), D(d, 1))), { n: q * d, d });
  }, ({ n, d }) => num(divideDecimals(s(n, 1), s(d, 1)))),
  type('r-ddiv-hundredths', 3, (r) => {
    const d = nz(r, 2, 99);
    const q = int(r, 2, 60);
    return Q(`${s(q * d, 2)} ÷ ${s(d, 2)} = ?`, num(div(D(q * d, 2), D(d, 2))), { n: q * d, d });
  }, ({ n, d }) => num(divideDecimals(s(n, 2), s(d, 2)))),
  type('r-board', 3, (r) => {
    const p = 5 * int(r, 3, 19);
    if (p % 10 === 0 && r() < 0.5) return null; // mostly pieces like 0.75 m
    const k = int(r, 3, 12);
    const L = p * k;
    return Q(`A board is ${s(L, 2)} m long. You cut it into pieces ${s(p, 2)} m long. How many pieces?`,
      num(div(D(L, 2), D(p, 2)), 'pieces'), { L, p }, bars([['board', D(L, 2), `${s(L, 2)} m`], ['1 piece', D(p, 2), `${s(p, 2)} m`]]));
  }, ({ L, p }) => num(divideDecimals(s(L, 2), s(p, 2)), 'pieces')),

  // ---- 4 Distributive Property ----
  type('r-dist', 4, (r) => {
    const [a, b, c] = [int(r, 2, 9), int(r, 10, 20), int(r, 1, 9)];
    return Q(`Use the distributive property: ${a}(${b} + ${c}) = ?`, num(F(a * b + a * c)), { a, b, c },
      amodelOf(a, [b, c], [String(b), String(c)]));
  }, ({ a, b, c }) => num(F(a * (b + c)))),
  type('r-gcf', 4, (r) => {
    const g = int(r, 2, 15);
    const [m, n] = coprimePair(r, 2, 7);
    if (g * Math.max(m, n) > 60) return null;
    return Q(`What is the GCF of ${g * Math.min(m, n)} and ${g * Math.max(m, n)}?`, num(F(g)), { x: g * m, y: g * n });
  }, ({ x, y }) => num(F(gcd(x, y)))),
  type('r-dist-2digit', 4, (r) => {
    const a = int(r, 3, 9);
    const n = nz(r, 21, 99);
    const [t, o] = [n - (n % 10), n % 10];
    return Q(`Use the distributive property to find ${a} × ${n}.`, num(F(a * t + a * o)), { a, n },
      amodelOf(a, [t, o], [String(t), String(o)]));
  }, ({ a, n }) => num(F(a * n))),
  type('r-dist-back', 4, (r) => {
    const a = int(r, 3, 9);
    const b = nz(r, 11, 58);
    const c = r() < 0.7 ? 10 - (b % 10) : int(r, 2, 9); // mostly "make a ten", sometimes not
    const [x, y] = order(r, b, c);
    return Q(`Use the distributive property: ${a} × ${x} + ${a} × ${y} = ?`, num(F(a * (b + c))), { a, b, c },
      amodelOf(a, [x, y], [String(x), String(y)]));
  }, ({ a, b, c }) => num(F(a * b + a * c))),

  // ---- 5 Word Problems ----
  type('r-pencils', 5, (r) => {
    const [thing, unit] = pick(r, [['pencil', 'cm'], ['crayon', 'cm'], ['straw', 'cm'], ['stick', 'cm']]);
    const a = nz(r, 51, 199);
    const b = nz(r, 51, 199);
    return Q(`One ${thing} is ${s(a, 1)} ${unit} long. Another is ${s(b, 1)} ${unit} long. What is their total length?`,
      num(add(D(a, 1), D(b, 1)), unit), { a, b, unit },
      bars([[`${thing} 1`, D(a, 1), `${s(a, 1)} ${unit}`], [`${thing} 2`, D(b, 1), `${s(b, 1)} ${unit}`]]));
  }, ({ a, b, unit }) => num(place(a + b, 1), unit)),
  type('r-bottles', 5, (r) => {
    const v = 5 * int(r, 5, 39);
    if (v % 100 === 0) return null;
    const n = int(r, 3, 9);
    return Q(`A water bottle holds ${s(v, 2)} L. How much do ${n} bottles hold?`, num(mul(D(v, 2), F(n)), 'L'), { v, n },
      objs([[`${s(v, 2)} L each`, '🧴', n]]));
  }, ({ v, n }) => num(place(v * n, 2), 'L')),
  type('r-share-money', 5, (r) => {
    const k = int(r, 2, 6);
    const each = nz(r, 201, 1999);
    return Q(`${k} friends share ${cash(each * k)} equally. How much does each friend get?`, dollars(D(each, 2)), { c: each * k, k });
  }, ({ c, k }) => dollars(longDivide(s(c, 2), k, 2).q)),
  type('r-rice', 5, (r) => {
    const [what, icon] = pick(r, [['rice', '🛍️'], ['flour', '🛍️'], ['apples', '🍎'], ['potatoes', '🥔']]);
    const w = 5 * int(r, 21, 99);
    if (w % 100 === 0) return null;
    const n = int(r, 3, 9);
    return Q(`A bag of ${what} weighs ${s(w, 2)} kg. How much do ${n} bags weigh?`, num(mul(D(w, 2), F(n)), 'kg'), { w, n },
      objs([[`${s(w, 2)} kg each`, icon, n]]));
  }, ({ w, n }) => num(place(w * n, 2), 'kg')),
  type('r-speed', 5, (r) => {
    const [who, lo, hi] = pick(r, [['A car', 25, 65], ['A bus', 20, 50], ['A bike', 8, 15]]);
    const v = int(r, lo, hi);
    const t = nz(r, 11, 35);
    return Q(`${who} goes ${s(v * t, 1)} miles in ${s(t, 1)} hours. How many miles does it go in 1 hour?`,
      num(div(D(v * t, 1), D(t, 1)), 'miles'), { d: v * t, t });
  }, ({ d, t }) => num(divideDecimals(s(d, 1), s(t, 1)), 'miles')),
  type('r-rope-pieces', 5, (r) => {
    const p = int(r, 2, 9);
    const k = int(r, 5, 20);
    return Q(`A rope is ${s(p * k, 1)} m long. You cut it into pieces ${s(p, 1)} m long. How many pieces?`,
      num(div(D(p * k, 1), D(p, 1)), 'pieces'), { L: p * k, p },
      bars([['rope', D(p * k, 1), `${s(p * k, 1)} m`], ['1 piece', D(p, 1), `${s(p, 1)} m`]]));
  }, ({ L, p }) => num(divideDecimals(s(L, 1), s(p, 1)), 'pieces')),
];

// =====================================================================
// Expert
// =====================================================================
const H = [
  // ---- 0 Add & Subtract Decimals ----
  type('h-add-thousandths', 0, (r) => {
    const a = nz(r, 1001, 39999);
    const b = nz(r, 101, 3999);
    const [x, y] = order(r, s(a, 3), s(b, 2));
    return Q(`${x} + ${y} = ?`, num(add(D(a, 3), D(b, 2))), { a, b });
  }, ({ a, b }) => num(place(a + 10 * b, 3))),
  type('h-sub-thousandths', 0, (r) => {
    const a = nz(r, 1001, 39999);
    const b = nz(r, 101, 3999);
    if (a === 10 * b) return null;
    const bigFirst = a > 10 * b;
    return Q(bigFirst ? `${s(a, 3)} − ${s(b, 2)} = ?` : `${s(b, 2)} − ${s(a, 3)} = ?`,
      num(bigFirst ? sub(D(a, 3), D(b, 2)) : sub(D(b, 2), D(a, 3))), { a, b });
  }, ({ a, b }) => num(place(Math.abs(a - 10 * b), 3))),
  type('h-missing-addend', 0, (r) => {
    const x = nz(r, 101, 1999);
    const b = nz(r, 101, 1999);
    const total = s(x + b, 2);
    return Q(r() < 0.5 ? `? + ${s(b, 2)} = ${total}` : `${s(b, 2)} + ? = ${total}`, num(D(x, 2)), { t: x + b, b });
  }, ({ t, b }) => num(place(t - b, 2))),
  type('h-three-terms', 0, (r) => {
    const a = nz(r, 201, 699);
    const b = nz(r, 501, 10 * a - 101);
    const c = nz(r, 11, 99);
    return Q(`${s(a, 1)} − ${s(b, 2)} + ${s(c, 1)} = ?`, num(add(sub(D(a, 1), D(b, 2)), D(c, 1))), { a, b, c });
  }, ({ a, b, c }) => num(place(10 * a - b + 10 * c, 2))),
  type('h-runners', 0, (r) => {
    const t = [int(r, 1050, 1499), int(r, 1050, 1499), int(r, 1050, 1499)];
    if (new Set(t).size < 3) return null;
    const [lo, hi] = [t.reduce((x, y) => (y < x ? y : x)), t.reduce((x, y) => (y > x ? y : x))];
    return Q(`Three runners finish in ${s(t[0], 2)} s, ${s(t[1], 2)} s and ${s(t[2], 2)} s. How much faster was the fastest runner than the slowest?`,
      num(sub(D(hi, 2), D(lo, 2)), 's'), { t });
  }, ({ t }) => {
    let gap = 0; // the biggest difference between any two times
    for (const x of t) for (const y of t) if (x - y > gap) gap = x - y;
    return num(place(gap, 2), 's');
  }),

  // ---- 1 Multiplying Decimals ----
  type('h-mul-hundredths', 1, (r) => {
    const five = 10 * int(r, 0, 39) + 5;
    const even = 10 * int(r, 0, 19) + pick(r, [2, 4, 6, 8]);
    const [x, y] = order(r, five, even);
    return Q(`${s(x, 2)} × ${s(y, 2)} = ?`, num(mul(D(x, 2), D(y, 2))), { x, y });
  }, ({ x, y }) => num(place(x * y, 4))),
  type('h-mul-tenths', 1, (r) => {
    const a = nz(r, 11, 99);
    const b = nz(r, 11, 49);
    return Q(`${s(a, 1)} × ${s(b, 1)} = ?`, num(mul(D(a, 1), D(b, 1))), { a, b });
  }, ({ a, b }) => num(place(a * b, 2))),
  type('h-mul-tenths-hundredths', 1, (r) => {
    const a = nz(r, 1, 199);
    const b = nz(r, 1, 99);
    const [x, y] = order(r, s(a, 1), s(b, 2));
    return Q(`${x} × ${y} = ?`, num(mul(D(a, 1), D(b, 2))), { a, b });
  }, ({ a, b }) => num(place(a * b, 3))),
  type('h-missing-factor', 1, (r) => {
    const a = nz(r, 11, 99);
    const x = nz(r, 2, 19);
    const prod = s(a * x, 2);
    return Q(r() < 0.5 ? `${s(a, 1)} × ? = ${prod}` : `? × ${s(a, 1)} = ${prod}`, num(D(x, 1)), { prod: a * x, a });
  }, ({ prod, a }) => num(divideDecimals(s(prod, 2), s(a, 1)))),
  type('h-cut-out', 1, (r) => {
    const L = nz(r, 31, 99);
    const W = nz(r, 21, Math.min(L, 69));
    const l = nz(r, 5, L - 8);
    const w = nz(r, 5, W - 8);
    const m = (k) => `${s(k, 1)} m`;
    const [thing, piece, end] = pick(r, [
      ['A rug', `${an(s(l, 1))} ${s(l, 1)} m by ${s(w, 1)} m piece is cut out.`, 'What area is left?'],
      ['A wall', `It has a window ${s(l, 1)} m by ${s(w, 1)} m.`, 'What area of the wall is left to paint?'],
      ['A garden', `${an(s(l, 1))} ${s(l, 1)} m by ${s(w, 1)} m pond is in it.`, 'What area is left for plants?'],
    ]);
    const pic = rectShape(D(L, 1), D(W, 1), {
      lw: m(L), lh: m(W),
      hole: { x: D(Math.round((L - l) * 0.6), 1), y: D(Math.round((W - w) / 2), 1), w: D(l, 1), h: D(w, 1), lw: m(l), lh: m(w) },
    });
    return Q(`${thing} is ${s(L, 1)} m by ${s(W, 1)} m. ${piece} ${end}`,
      num(sub(mul(D(L, 1), D(W, 1)), mul(D(l, 1), D(w, 1))), 'm²'), { L, W, l, w }, pic);
  }, ({ L, W, l, w }) => num(place(L * W - l * w, 2), 'm²')),

  // ---- 2 Long Division ----
  type('h-div-4by1', 2, (r) => {
    const d = int(r, 3, 9);
    const q = int(r, Math.ceil(1000 / d), Math.floor(9999 / d));
    return Q(`${big(q * d)} ÷ ${d} = ?`, num(F(q)), { n: q * d, d });
  }, ({ n, d }) => num(F(wholeDiv(n, d)))),
  type('h-div-4by2', 2, (r) => {
    const d = int(r, 12, 48);
    if (d % 10 === 0) return null;
    const q = int(r, Math.ceil(1000 / d), Math.min(400, Math.floor(9999 / d)));
    return Q(`${big(q * d)} ÷ ${d} = ?`, num(F(q)), { n: q * d, d });
  }, ({ n, d }) => num(F(wholeDiv(n, d)))),
  type('h-div-rem', 2, (r) => {
    const d = r() < 0.4 ? int(r, 3, 9) : int(r, 11, 36);
    const n = int(r, 1000, 9999);
    if (n % d === 0) return null;
    const q = Math.floor(n / d);
    return Q(`${big(n)} ÷ ${d} = ?`, rem(q, n - q * d), { n, d });
  }, ({ n, d }) => { const { q, r } = longDivide(String(n), d); return rem(q, r); }),
  type('h-work-back', 2, (r) => {
    const d = int(r, 6, 25);
    const q = int(r, 11, 60);
    const rr = int(r, 1, d - 1);
    return Q(`? ÷ ${d} = ${q} R${rr}`, num(F(q * d + rr)), { d, q, rr });
  }, ({ d, q, rr }) => {
    let n = rr;
    for (let i = 0; i < q; i++) n += d; // q groups of d, plus what is left over
    return num(F(n));
  }),
  type('h-full-boxes', 2, (r) => {
    const [things, box] = pick(r, [['cookies', 'box'], ['crayons', 'box'], ['cupcakes', 'tray'], ['pencils', 'pack']]);
    const size = int(r, 12, 36);
    const n = int(r, 1000, 2500);
    if (n % size === 0) return null;
    return Q(`${big(n)} ${things} are packed ${size} to a ${box}. How many full ${box === 'box' ? 'boxes' : `${box}s`} are there?`,
      num(F(Math.floor(n / size)), box === 'box' ? 'boxes' : `${box}s`), { n, size, box });
  }, ({ n, size, box }) => num(F(longDivide(String(n), size).q), box === 'box' ? 'boxes' : `${box}s`)),
  type('h-left-over', 2, (r) => {
    const [things, box] = pick(r, [['cookies', 'box'], ['crayons', 'box'], ['cupcakes', 'tray'], ['pencils', 'pack']]);
    const size = int(r, 12, 36);
    const n = int(r, 1000, 2500);
    if (n % size < 2) return null; // at least 2 left, so the unit word is plural
    return Q(`${big(n)} ${things} are packed ${size} to a ${box}. Only full ${box === 'box' ? 'boxes' : `${box}s`} are sent. How many ${things} are left over?`,
      num(F(n % size), things), { n, size, things });
  }, ({ n, size, things }) => num(F(longDivide(String(n), size).r), things)),

  // ---- 3 Dividing Decimals ----
  type('h-ddiv-thousandths', 3, (r) => {
    const k = pick(r, [2, 3, 4, 5, 6, 7, 8, 9, 12, 15, 25, 45, 75, 125, 375]);
    const q = r() < 0.3 ? 100 * int(r, 1, 9) : int(r, 2, 60);
    if (q * k > 99999) return null;
    return Q(`${s(q * k, 3)} ÷ ${s(k, 3)} = ?`, num(div(D(q * k, 3), D(k, 3))), { n: q * k, k });
  }, ({ n, k }) => num(divideDecimals(s(n, 3), s(k, 3)))),
  type('h-ddiv-decimal', 3, (r) => {
    const d = nz(r, 2, 25);
    const xp = pick(r, [1, 2]);
    const x = nz(r, xp === 1 ? 11 : 1, 99);
    return Q(`${s(x * d, xp + 1)} ÷ ${s(d, 1)} = ?`, num(div(D(x * d, xp + 1), D(d, 1))), { n: x * d, np: xp + 1, d });
  }, ({ n, np, d }) => num(divideDecimals(s(n, np), s(d, 1)))),
  type('h-gas-miles', 3, (r) => {
    const [who, lo, hi] = pick(r, [['A car', 22, 40], ['A truck', 12, 24], ['A van', 16, 30]]);
    const mpg = int(r, lo, hi);
    const g1 = nz(r, 11, 59);
    const g2 = nz(r, 21, 99);
    if (g1 === g2) return null;
    return Q(`${who} uses ${s(g1, 1)} gallons of gas to go ${s(mpg * g1, 1)} miles. How far can it go on ${s(g2, 1)} gallons?`,
      num(mul(div(D(mpg * g1, 1), D(g1, 1)), D(g2, 1)), 'miles'), { d1: mpg * g1, g1, g2 });
  }, ({ d1, g1, g2 }) => {
    // miles × new gallons first (tenths × tenths = hundredths), then ÷ old gallons
    return num(divideDecimals(s(d1 * g2, 2), s(g1, 1)), 'miles');
  }),
  type('h-ddiv-hundredths', 3, (r) => {
    const d = nz(r, 12, 95);
    const q = int(r, 11, 60);
    return Q(`${s(q * d, 2)} ÷ ${s(d, 2)} = ?`, num(div(D(q * d, 2), D(d, 2))), { n: q * d, d });
  }, ({ n, d }) => num(divideDecimals(s(n, 2), s(d, 2)))),

  // ---- 4 Distributive Property ----
  type('h-dist-decimal', 4, (r) => {
    const a = int(r, 2, 9);
    const b = int(r, 2, 15);
    const c = pick(r, [1, 2, 3, 4, 5, 6, 7, 8, 9, 2.5, 7.5]) * 10; // hundredths: 0.1 ... 0.9, 0.25, 0.75
    const ct = s(c, 2);
    return Q(`${a}(${b} + ${ct}) = ?`, num(add(F(a * b), mul(F(a), D(c, 2)))), { a, b, c },
      amodelOf(a, [b, D(c, 2)], [String(b), ct]));
  }, ({ a, b, c }) => num(place(a * (100 * b + c), 2))),
  type('h-gcf', 4, (r) => {
    const g = int(r, 6, 40);
    const [m, n] = coprimePair(r, 2, 9);
    if (g * Math.max(m, n) > 120) return null;
    return Q(`What is the GCF of ${g * Math.min(m, n)} and ${g * Math.max(m, n)}?`, num(F(g)), { x: g * m, y: g * n });
  }, ({ x, y }) => num(F(gcd(x, y)))),
  type('h-gcf-three', 4, (r) => {
    const g = int(r, 2, 30);
    const ms = [int(r, 2, 9), int(r, 2, 9), int(r, 2, 9)].sort((x, y) => x - y);
    if (new Set(ms).size < 3 || gcd(gcd(ms[0], ms[1]), ms[2]) !== 1 || g * ms[2] > 120) return null;
    const [x, y, z] = ms.map((m) => g * m);
    return Q(`What is the GCF of ${x}, ${y} and ${z}?`, num(F(g)), { x, y, z });
  }, ({ x, y, z }) => num(F(gcd(gcd(x, y), z)))),
  type('h-dist-times-decimal', 4, (r) => {
    const a = int(r, 2, 9);
    const w = int(r, 2, 12);
    const f = pick(r, [10, 20, 25, 30, 40, 50, 60, 70, 75, 80, 90]); // hundredths
    const n = 100 * w + f;
    return Q(`Use the distributive property to find ${a} × ${s(n, 2)}.`, num(add(F(a * w), mul(F(a), D(f, 2)))), { a, n },
      amodelOf(a, [w, D(f, 2)], [String(w), s(f, 2)]));
  }, ({ a, n }) => num(place(a * n, 2))),
  type('h-dist-missing', 4, (r) => {
    const [a, x, c] = [int(r, 2, 12), int(r, 2, 12), int(r, 2, 12)];
    return Q(`${a}(? + ${c}) = ${a * (x + c)}`, num(F(x)), { a, c, total: a * (x + c) },
      amodelOf(a, [c + 3, c], ['?', String(c)])); // stand-in width for "?"
  }, ({ a, c, total }) => num(F(wholeDiv(total, a) - c))),

  // ---- 5 Word Problems ----
  type('h-batches', 5, (r) => {
    const [food, what, kg] = pick(r, [['muffins', 'flour', false], ['cookies', 'sugar', false], ['pancakes', 'milk', false], ['bread', 'flour', true]]);
    const per = pick(r, [25, 40, 50, 60, 75, 125, 150, 175, 250]); // hundredths
    const k = int(r, 3, 16);
    const total = per * k;
    if (total % 10) return null; // keep the amount you have to one decimal place
    const unit = (x) => (kg ? 'kg' : x > 100 ? 'cups' : 'cup');
    return Q(`One batch of ${food} uses ${s(per, 2)} ${unit(per)} of ${what}. You have ${s(total, 2)} ${unit(total)}. How many batches can you make?`,
      num(div(D(total, 2), D(per, 2)), 'batches'), { total, per });
  }, ({ total, per }) => num(divideDecimals(s(total, 2), s(per, 2)), 'batches')),
  type('h-board-pieces', 5, (r) => {
    const p = 5 * int(r, 3, 19);
    const k = int(r, 4, 16);
    const L = p * k;
    return Q(`${an(s(L, 2))} ${s(L, 2)} m board is cut into pieces ${s(p, 2)} m long. How many pieces?`,
      num(div(D(L, 2), D(p, 2)), 'pieces'), { L, p }, bars([['board', D(L, 2), `${s(L, 2)} m`], ['1 piece', D(p, 2), `${s(p, 2)} m`]]));
  }, ({ L, p }) => num(divideDecimals(s(L, 2), s(p, 2)), 'pieces')),
  type('h-gas-cost', 5, (r) => {
    const c = 5 * int(r, 60, 119);
    const g = nz(r, 51, 199);
    if ((c * g) % 10) return null; // whole cents
    return Q(`Gas costs ${cash(c)} a gallon. How much do ${s(g, 1)} gallons cost?`, dollars(mul(D(c, 2), D(g, 1))), { c, g });
  }, ({ c, g }) => dollars(place(c * g, 3))),
  type('h-average', 5, (r) => {
    const A = 10 * int(r, 50, 120); // hundredths, a tenths average
    const v = [0, 0, 0].map(() => A + 5 * int(r, -18, 18)); // like 8.6, 9.25, 7.9
    v.push(4 * A - sum(v));
    if (Math.abs(v[3] - A) > 120 || new Set(v).size < 4) return null;
    return Q(`Find the average of ${v.slice(0, 3).map((x) => s(x, 2)).join(', ')} and ${s(v[3], 2)}.`, num(D(A, 2)), { v });
  }, ({ v }) => num(longDivide(s(sum(v), 2), 4, 2).q)),
  type('h-soil', 5, (r) => {
    const [place2, stuff] = pick(r, [['garden', 'soil mix'], ['lawn', 'grass seed'], ['field', 'fertilizer']]);
    const L = 10 * int(r, 3, 9) + 5; // like 7.5
    const W = 10 * int(r, 2, Math.floor(L / 10)) + pick(r, [2, 4, 6, 8]); // like 4.2, so the area has 1 decimal place
    const k = int(r, 1, 9);
    return Q(`A ${place2} is ${s(L, 1)} m by ${s(W, 1)} m. It needs ${s(k, 1)} kg of ${stuff} for each square meter. How much ${stuff} is needed?`,
      num(mul(mul(D(L, 1), D(W, 1)), D(k, 1)), 'kg'), { L, W, k },
      rectShape(D(L, 1), D(W, 1), { lw: `${s(L, 1)} m`, lh: `${s(W, 1)} m` }));
  }, ({ L, W, k }) => num(place(L * W * k, 3), 'kg')),
  type('h-pay', 5, (r) => {
    const name = pick(r, ['Jo', 'Ana', 'Sam', 'Lee', 'Max']);
    const rate = 50 * int(r, 20, 40); // cents, $10.00 to $20.00
    const h1 = nz(r, 11, 69);
    const h2 = 10 * int(r, Math.floor(h1 / 10) + 2, 10) - h1;
    if (h2 % 10 === 0 || h2 > 69) return null;
    return Q(`${name} earns ${cash(rate)} an hour. ${name} works ${s(h1, 1)} hours on Monday and ${s(h2, 1)} hours on Tuesday. Use the distributive property to find the total pay.`,
      dollars(add(mul(D(rate, 2), D(h1, 1)), mul(D(rate, 2), D(h2, 1)))), { rate, h1, h2 },
      amodel(D(rate, 2), [D(h1, 1), D(h2, 1)], cash(rate), [`${s(h1, 1)} h`, `${s(h2, 1)} h`]));
  }, ({ rate, h1, h2 }) => dollars(place(rate * (h1 + h2), 3))),
];

export const TYPES = { b: B, r: R, h: H };
