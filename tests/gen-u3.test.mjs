// Unit 3 question types: coverage, the 2,000-run harness on every type, leak checks,
// and answers worked out again from the question text alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isCorrect } from '../tug/js/answers.js';
import { rng } from '../tug/js/gen/util.js';
import { TYPES } from '../tug/js/gen/u3.js';
import { checkType } from './gen-harness.mjs';

const LEVELS = ['b', 'r', 'h'];
const RUNS = 2000;
const each = (fn) => {
  for (const level of LEVELS) for (const type of TYPES[level]) fn(type, level);
};
const runs = (type, fn) => {
  for (let seed = 0; seed < RUNS; seed++) fn(type.make(rng(seed)), `${type.id} seed ${seed}`);
};

test('every (level, category) has at least 4 types, with unique ids', () => {
  for (const level of LEVELS) {
    const types = TYPES[level];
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

test('the answer never appears as a number in the question text', () => {
  each((type) => runs(type, ({ text, answer }, where) => {
    for (const n of text.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) || []) assert.ok(!isCorrect(n, answer), `${where}: "${n}" in "${text}" is the answer`);
  }));
});

test('every type gives many different questions', () => {
  each((type, level) => {
    // the picture is part of the question ("What percent is shaded?")
    const seen = new Set(Array.from({ length: 200 }, (_, seed) => {
      const q = type.make(rng(seed));
      return q.text + JSON.stringify(q.pic);
    }));
    assert.ok(seen.size >= 15, `${type.id} (${level}) only makes ${seen.size} different questions`);
  });
});

test('no single answer is more than 20% of a type', () => {
  each((type, level) => {
    const count = new Map();
    runs(type, ({ answer }) => count.set(answer.show, (count.get(answer.show) || 0) + 1));
    const [show, n] = [...count].sort((x, y) => y[1] - x[1])[0];
    assert.ok(n <= RUNS * 0.2, `${type.id} (${level}): "${show}" is ${Math.round((100 * n) / RUNS)}% of answers`);
  });
});

test('written the way a teacher writes it', () => {
  each((type) => runs(type, ({ text, pic, answer }, where) => {
    const writing = [text, answer.show, JSON.stringify(pic ?? '')].join(' | ');
    assert.doesNotMatch(writing, /\$[\d,]+\.00(?!\d)/, `${where}: whole dollars with .00: ${writing}`);
    assert.doesNotMatch(writing, /\b(red|blue|green|yellow|pink|purple|orange|black|white|gr[ae]y|brown|gold)\b/i, `${where}: colour word`);
    assert.doesNotMatch(`${text} | ${answer.show}`, /(?<![.\d])\d{4}/, `${where}: number of 1,000 or more without a comma: ${text} => ${answer.show}`);
    assert.doesNotMatch(text, /(^|[.?] )A \$?(8|11|18)(?![\d,])/, `${where}: "A" should be "An": ${text}`);
    assert.doesNotMatch(text, / a (8|11|18)(?![\d,])/, `${where}: "a" should be "an": ${text}`);
    assert.doesNotMatch(`${text} | ${answer.show}`, /(?<![\d.,/])1 (hours|minutes|feet|inches|yards|gallons|quarts|pints|pounds|cups|miles|days|weeks|seconds)\b/, `${where}: plural after 1: ${text} => ${answer.show}`);
  }));
});

// ---------- worked out again from the text alone ----------
const n = (t) => Number(t.replace(/[$,]/g, ''));
// Correct US customary and metric sizes, typed here separately from u3.js.
const INCHES = { inch: 1, foot: 12, yard: 36, mile: 5280 * 12 };
const SIZES = [
  INCHES,
  { second: 1, minute: 60, hour: 3600, day: 24 * 3600, week: 7 * 24 * 3600 },
  { cup: 1, pint: 2, quart: 2 * 2, gallon: 4 * 2 * 2 },
  { ounce: 1, pound: 16, ton: 2000 * 16 },
  { mm: 1, cm: 10, m: 1000, km: 1000 * 1000 },
  { g: 1, kg: 1000 },
  { mL: 1, L: 1000 },
];
const one = (u) => ({ feet: 'foot', inches: 'inch' }[u] ?? (u.length > 2 && u.endsWith('s') ? u.slice(0, -1) : u));
function size(u) {
  const t = SIZES.find((s) => u in s);
  assert.ok(t, `unknown unit ${u}`);
  return t[u];
}
const N = '([\\d,]+(?:\\.\\d+)?)';
const RULES = [
  [new RegExp(`^${N} (\\w+) = \\? (\\w+)$`), ([, a, u, v]) => (n(a) * size(one(u))) / size(one(v))],
  [new RegExp(`^${N} (\\w+) ${N} (\\w+) = \\? (\\w+)$`), ([, a, u, b, v, w]) => (n(a) * size(one(u)) + n(b) * size(one(v))) / size(one(w))],
  [new RegExp(`^${N} cm \\+ ${N} m = \\? m$`), ([, a, b]) => n(a) / 100 + n(b)],
  [new RegExp(`^What is ${N}% of ${N}\\?$`), ([, p, w]) => (n(p) * n(w)) / 100],
  [new RegExp(`${N} is what percent of ${N}\\?$`), ([, x, w]) => (100 * n(x)) / n(w)],
  [new RegExp(`${N} out of ${N}`), ([, x, w]) => (100 * n(x)) / n(w)],
  [new RegExp(`^${N}% of a number is ${N}\\.`), ([, p, x]) => (100 * n(x)) / n(p)],
  [/^Write (\d+)\/(\d+) as a percent/, ([, a, b]) => (100 * a) / b],
  [new RegExp(`^A \\w+ goes ${N} miles in ${N} hours\\. What is its speed`), ([, d, t]) => n(d) / n(t)],
  [/won ([\d,]+) of its ([\d,]+) games/, ([, x, w]) => (100 * n(x)) / n(w)],
  [/from \$(\d+) to \$(\d+)\./, ([, a, b]) => (100 * Math.abs(b - a)) / a],
  [/\$(\d+) \w+ is on sale for \$(\d+)/, ([, a, b]) => (100 * (a - b)) / a],
  [/\$(\d+) \w+ is (\d+)% off\. Then you get (\d+)% off/, ([, c, p, q]) => (c * (100 - p) * (100 - q)) / 10000],
  [/costs \$(\d+) after (\d+)% off/, ([, c, p]) => (100 * c) / (100 - p)],
];

test('answers worked out again from the question text', () => {
  let checked = 0;
  each((type) => runs(type, ({ text, answer }, where) => {
    for (const [re, work] of RULES) {
      const m = re.exec(text);
      if (!m) continue;
      const got = answer.v.n / answer.v.d;
      assert.ok(Math.abs(work(m) - got) < 1e-9, `${where}: "${text}" => ${answer.show}, text gives ${work(m)}`);
      checked++;
      return;
    }
  }));
  assert.ok(checked > RUNS * 30, `only ${checked} questions matched a rule`);
});

test('write 3 samples per type to tests/out/u3-samples.txt', () => {
  const lines = [];
  for (const level of LEVELS) {
    lines.push(`===== level ${level} =====`);
    for (const type of TYPES[level]) {
      lines.push(`--- ${type.id} (cat ${type.cat})`);
      for (const seed of [11, 2222, 333333]) {
        const q = type.make(rng(seed));
        lines.push(`  ${q.text}  =>  ${q.answer.show}${q.pic ? `   [pic ${JSON.stringify(q.pic)}]` : ''}`);
      }
    }
  }
  mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
  writeFileSync(new URL('./out/u3-samples.txt', import.meta.url), lines.join('\n') + '\n');
});
