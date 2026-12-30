// Unit 4 question types: coverage, the 2,000-run harness on every type, leak checks, and
// every answer worked out a second time from nothing but the words of the question.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isCorrect, parseInput } from '../tug/js/answers.js';
import { rng } from '../tug/js/gen/util.js';
import { TYPES } from '../tug/js/gen/u4.js';
import { checkType } from './gen-harness.mjs';

const LEVELS = ['b', 'r', 'h'];
const RUNS = 2000;
// A whole number, decimal, fraction or mixed number, read as one number.
const NUMBER = /\d+ \d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?/g;
const all = () => LEVELS.flatMap((level) => TYPES[level].map((type) => ({ level, type })));
const each = (type, fn, runs = RUNS) => {
  for (let seed = 0; seed < runs; seed++) fn(type.make(rng(seed)), seed);
};

// ---------- a second calculator (BigInt fractions, shares no code with the generators) ----------
const g = (a, b) => (b ? g(b, a % b) : a < 0n ? -a : a);
const q = (n, d = 1n) => { const k = g(n, d) * (d < 0n ? -1n : 1n); return [n / k, d / k]; };
const read = (s) => {
  const [a, b] = s.split(' ');
  if (b) return plus(read(a), read(b));
  if (a.includes('/')) return q(...a.split('/').map(BigInt));
  const [w, f = ''] = a.split('.');
  return q(BigInt(w + f), 10n ** BigInt(f.length));
};
const plus = ([a, b], [c, d]) => q(a * d + c * b, b * d);
const minus = (x, [c, d]) => plus(x, [-c, d]);
const mul = (...xs) => xs.reduce(([a, b], [c, d]) => q(a * c, b * d), [1n, 1n]);
const inv = ([n, d]) => q(d, n);
const dv = (x, y) => mul(x, inv(y));
const gt = ([a, b], [c, d]) => a * d > c * b;
const floor = ([n, d]) => [n / d, 1n];
const frac = (x) => minus(x, floor(x));
const k = (n) => q(BigInt(n));

// "? op a = b" and "a op ? = b".
function solve(text) {
  const [left, right] = text.split(' = ');
  const [x, op, y] = left.split(/ ([×÷]) /);
  const c = read(right);
  if (x === '?') return op === '×' ? dv(c, read(y)) : mul(c, read(y));
  return op === '×' ? dv(c, read(x)) : dv(read(x), c);
}
const expr = (s) => { const [x, op, y] = s.split(/ ([×÷]) /); return op === '×' ? mul(read(x), read(y)) : dv(read(x), read(y)); };

// n = the numbers written in the question, in order.
const quotient = (n) => dv(n[0], n[1]);
const swapped = (n) => dv(n[1], n[0]);
const product = (n) => mul(...n);
const recip = (n) => inv(n[0]);
const straight = (n, t) => expr(t.replace(' = ?', ''));
const missing = (n, t) => solve(t);
const twice = (n, t) => { assert.match(t, /^\(.* ÷ .*\) ÷ /); return dv(dv(n[0], n[1]), n[2]); };
const edge = (n) => dv(n[0], mul(n[1], n[2]));
const SOLVE = {
  'b-name-part': (n, t) => (t.startsWith('The dividend') ? quotient(n) : product(n)),
  'b-share': swapped,
  'b-groups': quotient,
  'b-unit-in-whole': swapped,
  'b-cups': quotient,
  'b-recip-whole': recip,
  'b-recip-unit': recip,
  'b-recip': recip,
  'b-whole-div-unit': straight,
  'b-frac-div-unit': straight,
  'b-count-parts': (n, t) => {
    const den = { halves: 2, thirds: 3, fourths: 4, fifths: 5 }[t.split(' ')[2]];
    return mul(n[0], k(den));
  },
  'b-mixed-whole': ([top]) => floor(top),
  'b-mixed-div-whole': straight,
  'b-mixed-div-unit': straight,
  'b-whole-div-mixed': straight,
  'b-miss-factor': missing,
  'b-miss-dividend': missing,
  'b-miss-divisor': missing,
  'b-miss-unit-factor': missing,
  'b-miss-small-dividend': missing,
  'b-times-numbers': swapped,
  'b-ropes': quotient,
  'b-times-half': swapped,
  'b-times-parts': swapped,
  'b-pets': quotient,
  'b-volume': product,
  'b-cube': ([e]) => mul(e, e, e),
  'b-volume-half': product,
  'b-height': edge,
  'b-row-cubes': swapped,

  'r-count-parts': swapped,
  'r-servings': quotient,
  'r-share': quotient,
  'r-ribbon': quotient,
  'r-cut-equal': quotient,
  'r-recip': recip,
  'r-rewrite': (n) => inv(n[1]),
  'r-frac-div-frac': straight,
  'r-frac-div-whole': straight,
  'r-whole-div-frac': straight,
  'r-mixed-div-frac': straight,
  'r-mixed-div-whole': straight,
  'r-mixed-div-mixed': straight,
  'r-board': quotient,
  'r-miss-dividend': missing,
  'r-miss-factor-unit': missing,
  'r-miss-divisor': missing,
  'r-miss-factor': missing,
  'r-miss-frac-divisor': missing,
  'r-heavy': quotient,
  'r-ran': swapped,
  'r-fraction-of': quotient,
  'r-frac-lengths': quotient,
  'r-plant-tree': swapped,
  'r-walked': quotient,
  'r-volume-half': product,
  'r-volume-mixed': product,
  'r-missing-edge': edge,
  'r-height-mixed': edge,
  'r-row-cubes': swapped,

  'h-unit-in-mixed': swapped,
  'h-full-bag': ([part, amount]) => dv(amount, part),
  'h-jug': quotient,
  'h-shift-left': ([shift, day]) => mul(frac(dv(day, shift)), shift),
  'h-batch-part': ([cup, have]) => frac(dv(have, cup)),
  'h-recip-mixed': recip,
  'h-recip-decimal': recip,
  'h-greater-value': (n, t) => {
    const [a, b] = t.slice(t.indexOf(', ') + 2, t.indexOf('?')).split(' or ').map(expr);
    return gt(a, b) ? a : b;
  },
  'h-frac-div': straight,
  'h-parens': twice,
  'h-mixed-div-mixed': straight,
  'h-mixed-less': straight,
  'h-trail': quotient,
  'h-mixed-parens': twice,
  'h-miss-dividend': missing,
  'h-miss-divisor': missing,
  'h-miss-factor': missing,
  'h-miss-mixed-factor': missing,
  'h-miss-mixed-divisor': missing,
  'h-same-number': ([f, part, want]) => mul(dv(part, f), want),
  'h-turtle': swapped,
  'h-backpack': quotient,
  'h-what-fraction': quotient,
  'h-find-a': product,
  'h-reading': product,
  'h-cube-fraction': ([e]) => mul(e, e, e),
  'h-volume-fractions': product,
  'h-cubes-fill': ([cube, l, w, h]) => dv(mul(l, w, h), mul(cube, cube, cube)),
  'h-missing-edge': edge,
  'h-water': product,
  'h-buckets': ([l, w, h, bucket]) => dv(mul(l, w, h), bucket),
};
// Mixed number <-> improper fraction questions.
for (const id of ['r-to-improper', 'h-to-improper']) SOLVE[id] = ([x, den]) => mul(x, den);
for (const id of ['b-mixed-top', 'r-mixed-top']) {
  SOLVE[id] = ([top, whole, den]) => mul(minus(top, whole), den); // top/den = whole + ?/den
}

test('every (level, category) has at least 4 types, 25-34 per level, with unique ids', () => {
  for (const level of LEVELS) {
    const types = TYPES[level];
    assert.ok(types.length >= 25 && types.length <= 34, `level ${level} has ${types.length} types`);
    for (let cat = 0; cat < 6; cat++) {
      const n = types.filter((t) => t.cat === cat).length;
      assert.ok(n >= 4, `level ${level} category ${cat} has ${n} types`);
    }
    assert.ok(types.every((t) => Number.isInteger(t.cat) && t.cat >= 0 && t.cat <= 5));
    assert.equal(new Set(types.map((t) => t.id)).size, types.length, `duplicate id in level ${level}`);
  }
});

for (const level of LEVELS) {
  test(`level ${level}: every type passes the harness ${RUNS} times`, () => {
    for (const type of TYPES[level]) checkType(type, level, RUNS);
  });
}

test('every answer matches a second working-out from the words of the question', () => {
  for (const { type } of all()) {
    const solver = SOLVE[type.id];
    assert.ok(solver, `no second solver for ${type.id}`);
    each(type, ({ text, answer }, seed) => {
      // "1/4s" and "3 1/2" are read as single numbers.
      const n = (text.match(NUMBER) || []).map(read);
      const [num, den] = solver(n, text);
      assert.deepEqual([BigInt(answer.v.n), BigInt(answer.v.d)], [num, den], `${type.id} seed ${seed}: ${text} => ${answer.show}`);
    });
  }
});

test('the answer is never written in the question', () => {
  for (const { type } of all()) {
    each(type, ({ text, answer }, seed) => {
      for (const n of text.match(NUMBER) || []) {
        assert.ok(!isCorrect(n, answer), `${type.id} seed ${seed}: "${n}" in "${text}" is the answer`);
      }
    });
  }
});

test('answers are friendly and can be typed in any equal form', () => {
  for (const { type } of all()) {
    each(type, ({ answer }, seed) => {
      const { n, d } = answer.v;
      assert.ok(n > 0 && d <= 64 && n / d <= 1000, `${type.id} seed ${seed}: ${answer.show}`);
      assert.ok(isCorrect(`${n}/${d}`, answer), `${type.id} seed ${seed}: improper form`);
      assert.ok(isCorrect(`${n * 2}/${d * 2}`, answer), `${type.id} seed ${seed}: unsimplified form`);
      assert.ok(!isCorrect(`${n + d}/${d}`, answer), `${type.id} seed ${seed}: wrong value accepted`);
      assert.equal(parseInput(answer.show)?.kind, 'num');
    });
  }
});

test('denominators written in questions are 12 or less', () => {
  // Reciprocals of 1/n go to 20 so there are enough different questions.
  for (const { type } of all()) {
    const max = type.id === 'b-recip-unit' ? 20 : 12;
    each(type, ({ text }, seed) => {
      for (const [, den] of text.matchAll(/\d\/(\d+)/g)) assert.ok(Number(den) <= max, `${type.id} seed ${seed}: ${text}`);
    });
  }
});

test('every type gives many different questions', () => {
  for (const { level, type } of all()) {
    const texts = new Set();
    each(type, ({ text }) => texts.add(text), 200);
    assert.ok(texts.size >= 15, `${type.id} (${level}) only makes ${texts.size} different questions`);
  }
});

test('no single answer is more than 20% of a type', () => {
  for (const { level, type } of all()) {
    const count = new Map();
    each(type, ({ answer }) => count.set(answer.show, (count.get(answer.show) || 0) + 1));
    const [show, n] = [...count].sort((x, y) => y[1] - x[1])[0];
    assert.ok(n <= RUNS * 0.2, `${type.id} (${level}): "${show}" is ${Math.round((100 * n) / RUNS)}% of answers`);
  }
});

test('written the way a teacher writes it', () => {
  const colours = /\b(red|blue|green|yellow|purple|pink|orange|black|white|brown)\b/i;
  for (const { type } of all()) {
    each(type, ({ text, pic, answer }, seed) => {
      const where = `${type.id} seed ${seed}: ${text} => ${answer.show}`;
      assert.doesNotMatch(`${text} | ${JSON.stringify(pic ?? '')}`, colours, where);
      assert.doesNotMatch(text, /(^|[.?] )A (8|11|18)(?!\d)/, where);
      assert.doesNotMatch(`${text} | ${answer.show}`, /(?<![.\d])\d{4}/, where);
      assert.doesNotMatch(`${text} | ${answer.show}`, /(?<![\d/ ])1 (cups|miles|hours|pounds|gallons|units|feet|meters|inches)\b/, where);
      assert.doesNotMatch(answer.show, /^(1|\d+\/\d+) \w+s$/, where);
      assert.doesNotMatch(`${text} | ${answer.show}`, /(?<!\d )\b\d+\/1\b/, where);
    });
  }
});

test('write 3 samples per type to tests/out/u4-samples.txt', () => {
  const lines = [];
  for (const level of LEVELS) {
    lines.push(`===== level ${level} =====`);
    for (const type of TYPES[level]) {
      lines.push(`--- ${type.id} (cat ${type.cat})`);
      for (const seed of [11, 2222, 333333]) {
        const x = type.make(rng(seed));
        lines.push(`  ${x.text}  =>  ${x.answer.show}${x.pic ? `   [pic ${JSON.stringify(x.pic)}]` : ''}`);
      }
    }
  }
  mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
  writeFileSync(new URL('./out/u4-samples.txt', import.meta.url), lines.join('\n') + '\n');
});
