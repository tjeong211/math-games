// Unit 2 question types: coverage, the 2,000-run harness on every type, leak checks, and a second
// answer for every question worked out from the words alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isCorrect } from '../tug/js/answers.js';
import { rng } from '../tug/js/gen/util.js';
import { studentPic } from '../tug/js/gen/index.js';
import { TYPES } from '../tug/js/gen/u2.js';
import { checkType } from './gen-harness.mjs';

const LEVELS = ['b', 'r', 'h'];
const RUNS = 2000;
// u2 is read directly (the unit is registered in index.js separately).
const typesFor = (unit, level) => TYPES[level];

test('every (level, category) has at least 4 types, with unique ids', () => {
  for (const level of LEVELS) {
    const types = typesFor(2, level);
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
    for (const type of typesFor(2, level)) checkType(type, level, RUNS);
  });
}

test('the answer never appears as a number in the question text', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(2, level)) {
      for (let seed = 0; seed < RUNS; seed++) {
        const { text, answer } = type.make(rng(seed));
        if (answer.kind !== 'num') assert.ok(!text.includes(answer.show), `${type.id} seed ${seed}: ${text}`);
        for (const n of text.match(/\d+ \d+\/\d+|\d+\/\d+|\d+(?:,\d{3})*(?:\.\d+)?/g) || []) { // a fraction is one number
          assert.ok(!isCorrect(n, answer), `${type.id} seed ${seed}: "${n}" in "${text}" is the answer`);
        }
      }
    }
  }
});

test('every type gives many different questions', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(2, level)) {
      // text and picture together: some questions ask about the picture
      const texts = new Set(Array.from({ length: 200 }, (_, seed) => { const q = type.make(rng(seed)); return q.text + JSON.stringify(q.pic); }));
      assert.ok(texts.size >= 15, `${type.id} (${level}) only makes ${texts.size} different questions`);
    }
  }
});

test('no single answer is more than 20% of a type', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(2, level)) {
      const count = new Map();
      for (let seed = 0; seed < RUNS; seed++) {
        const key = type.make(rng(seed)).answer.show;
        count.set(key, (count.get(key) || 0) + 1);
      }
      const [show, n] = [...count].sort((x, y) => y[1] - x[1])[0];
      assert.ok(n <= RUNS * 0.2, `${type.id} (${level}): "${show}" is ${Math.round((100 * n) / RUNS)}% of answers`);
    }
  }
});

test('written the way a teacher writes it', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(2, level)) {
      for (let seed = 0; seed < RUNS; seed++) {
        const { text, pic, answer } = type.make(rng(seed));
        const where = `${type.id} seed ${seed}`;
        const writing = [text, answer.show, JSON.stringify(pic ?? '')].join(' | ');
        assert.doesNotMatch(writing, /\$[\d,]+\.00(?!\d)/, `${where}: whole dollars with .00: ${writing}`);
        assert.doesNotMatch(`${text} | ${answer.show}`, /(?<![.\d])\d{4}/, `${where}: number of 1,000 or more without a comma: ${text} => ${answer.show}`);
        assert.doesNotMatch(text, /(^|[.?] )A (8|11|18)(?![\d,])/, `${where}: "A" should be "An": ${text}`);
        assert.doesNotMatch(answer.show, /^1 \w+s$/, `${where}: plural unit after 1: ${answer.show}`);
      }
    }
  }
});


// ---------- a second answer, from the words only (never from p) ----------
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lcm = (a, b) => (a * b) / gcd(a, b);
// Every number in the text, in order: "1,200" -> 1200, "2 1/2" -> 2.5, "3/4" -> 0.75, "$2.50" -> 2.5.
const nums = (text) => (text.match(/\d+ \d+\/\d+|\d+\/\d+|\d+(?:,\d{3})*(?:\.\d+)?/g) || []).map((t) => {
  const m = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(t);
  return m ? Number(m[1] || 0) + m[2] / m[3] : Number(t.replaceAll(',', ''));
});
const R = (a, b) => {
  // smallest whole-number pair for a : b (a and b may be decimals or fractions)
  const [x, y] = [Math.round(a * 360360), Math.round(b * 360360)];
  return [x / gcd(x, y), y / gcd(x, y)];
};
const asIs = (a, b) => [a, b];


const groupRatio = (t) => {
  const [a, b] = nums(t);
  const first = t.match(/There are \d+ (\w+)/)[1];
  return t.match(/ratio of (\w+) to/)[1] === first ? asIs(a, b) : asIs(b, a);
};
const toAll = (t) => {
  const [a, b] = nums(t);
  const first = t.match(/There are \d+ (\w+)/)[1];
  return asIs(t.match(/ratio of (\w+) to ALL/)[1] === first ? a : b, a + b);
};
const gcf = (t) => nums(t).reduce(gcd);
const lcmAll = (t) => nums(t).reduce(lcm);
const eqSecond = (t) => { const [a, b, c] = nums(t); return (b * c) / a; };
const eqFirst = (t) => { const [a, b, d] = nums(t); return (a * d) / b; };
const simplestOf = (t) => R(...nums(t));
// "A ratio table shows 1 → k and 2 → 2k. What goes with m?"
const arrows = (t) => { const [x, y, , , m] = nums(t); return (y / x) * m; };
// "n things cost $c. How much do m things cost?" (also cakes/cups)
const scale = (t) => { const [n, c, m] = nums(t); return (c / n) * m; };
const unit = (t) => { const [n, c] = nums(t); return c / n; };
const perOne = (t) => { const [total, n] = nums(t); return total / n; };
// "a things for $x or b things for $y" -> price of one at the lower price
const cheaper = (t) => { const [a, x, b, y] = nums(t); return Math.min(x / a, y / b); };
const tapeSide = (t) => {
  const [a, b, total] = nums(t);
  return (total / (a + b)) * (/larger/.test(t) ? Math.max(a, b) : Math.min(a, b));
};
const tapeNamed = (t) => {
  const [a, b, total] = nums(t);
  const first = t.match(/ratio of (\w+) to/)[1];
  return (total / (a + b)) * (t.match(/How many are (\w+)\?/)[1] === first ? a : b);
};

const SOLVE = {
  'b-ratio-first': groupRatio,
  'b-ratio-reverse': groupRatio,
  'b-ratio-picture': null, // read from the picture below
  'b-ratio-all': toAll,
  'b-ratio-fraction': (t) => { const [a, b] = nums(t); return a / b; },
  'b-multiple': (t) => { const [n, , k] = nums(t); return n * k; },
  'b-big-factor': (t) => { const [n] = nums(t); for (let f = n - 1; ; f--) if (n % f === 0) return f; },
  'b-gcf': gcf,
  'b-lcm': lcmAll,
  'b-packs': lcmAll,
  'b-eq-second': eqSecond,
  'b-eq-first': eqFirst,
  'b-eq-times': (t) => { const [a, , c] = nums(t); return c / a; },
  'b-eq-simplest': simplestOf,
  'b-eq-groups': eqSecond,
  'b-table-next': arrows,
  'b-table-skip': (t) => { const [x, y, , , m] = nums(t); return (y / x) * m; },
  'b-table-pack': (t) => { const [, k, n] = nums(t); return k * n; },
  'b-table-cost': scale,
  'b-table-cakes': scale,
  'b-table-back': (t) => { const [n, c, total] = nums(t); return total / (c / n); },
  'b-rate-price': unit,
  'b-rate-speed': perOne,
  'b-rate-per-day': perOne,
  'b-rate-each': (t) => { const [n, total] = nums(t); return total / n; },
  'b-rate-cheaper': cheaper,
  'b-tape-boxes': (t) => { const [a, b] = nums(t); return a + b; },
  'b-tape-smaller': tapeSide,
  'b-tape-larger': tapeSide,
  'b-tape-box': (t) => { const [a, b, total] = nums(t); return total / (a + b); },
  'b-tape-group': tapeNamed,
  'b-tape-recipe': (t) => { const [, b, u] = nums(t); return b * u; },

  'r-ratio-reverse': groupRatio,
  'r-ratio-all': toAll,
  'r-ratio-simplest': (t) => {
    const [a, b] = nums(t);
    const first = t.match(/There are \d+ (\w+)/)[1];
    return t.match(/ratio of (\w+) to/)[1] === first ? R(a, b) : R(b, a);
  },
  'r-ratio-wins': (t) => { const [w, l] = nums(t); return R(/of losses/.test(t) ? l : w, w + l); },
  'r-ratio-rest': (t) => { const [all, a] = nums(t); return asIs(a, all - a); },
  'r-gcf': gcf,
  'r-lcm': lcmAll,
  'r-packs': lcmAll,
  'r-kits': gcf,
  'r-kits-each': (t) => { const [a, b] = nums(t); return a / gcd(a, b); },
  'r-eq-second': eqSecond,
  'r-eq-first': eqFirst,
  'r-eq-simplest': simplestOf,
  'r-eq-mix': (t) => { const [a, b, d] = nums(t); return (a / b) * d; },
  'r-eq-two-step': eqSecond,
  'r-table-next': arrows,
  'r-table-servings': (t) => { const [a, , , b] = nums(t); return 3 * a * (b / a); },
  'r-table-tickets': scale,
  'r-table-laps': (t) => { const [a, , , v, , , m] = nums(t); return (m / a) * v; },
  'r-table-pies': (t) => { const [a, n, b] = nums(t); return b / (a / n); },
  'r-table-cookies': (t) => { const [c, x, y] = nums(t); return y / (x / c); },
  'r-rate-price': unit,
  'r-rate-speed': perOne,
  'r-rate-words': perOne,
  'r-rate-cents': unit,
  'r-rate-better': (t) => cheaper(t.replace(/Type the price of 1.*/, '')),
  'r-tape-larger': tapeSide,
  'r-tape-group': tapeNamed,
  'r-tape-other': (t) => { const [a, b, y] = nums(t); return (y / b) * a; },
  'r-tape-total': (t) => { const [a, b, x] = nums(t); return (x / a) * (a + b); },
  'r-tape-more': (t) => { const [a, b, extra] = nums(t); return (extra / (a - b)) * a; },

  'h-ratio-rest': (t) => { const [all, a] = nums(t); return R(a, all - a); },
  'h-ratio-fraction': (t) => {
    const [a, b] = nums(t);
    const first = t.match(/ratio of (\w+) to/)[1];
    return (t.match(/are (\w+)\?$/)[1] === first ? a : b) / (a + b);
  },
  'h-ratio-shelter': (t) => { const [part] = nums(t); return R(part, 1 - part); },
  'h-ratio-possible': (t) => { const [a, b, low] = nums(t); let n = low + 1; while (n % (a + b)) n++; return n; },
  'h-ratio-unwhole': (t) => simplestOf(t),
  'h-ratio-join': (t) => { const [a, b, join] = nums(t); return (join / (b - a)) * b; },
  'h-gcf-three': gcf,
  'h-lcm-three': lcmAll,
  'h-bus': lcmAll,
  'h-gcf-lcm-other': (t) => { const [g, l, x] = nums(t); return (g * l) / x; },
  'h-tiles': (t) => { const [w, h] = nums(t); return (w / gcd(w, h)) * (h / gcd(w, h)); },
  'h-eq-first': eqFirst,
  'h-eq-decimal': eqSecond,
  'h-eq-scoops': (t) => { const [a, b, c] = nums(t); return (a / b) * c; },
  'h-eq-middle': (t) => { const [a, c] = nums(t); return Math.sqrt(a * c); },
  'h-eq-sum': (t) => { const [a, b, s] = nums(t); return (s / (a + b)) * (/What is b\?/.test(t) ? b : a); },
  'h-table-decimal': (t) => { const [a, v, b] = nums(t); return (v / a) * b; },
  'h-table-swim': (t) => { const [n, m, u] = nums(t); return (n / m) * u; },
  'h-table-missing-x': (t) => { const [x1, , y1, , y3] = nums(t); return (x1 / y1) * y3; },
  'h-table-flour': (t) => { const [c, n, m] = nums(t); return (c / n) * m; },
  'h-table-copier': (t) => { const [pages, a, b] = nums(t); return (pages / a) * b; },
  'h-rate-mph': (t) => { const [d, time] = nums(t); return d / time; },
  'h-rate-better': (t) => cheaper(t.replace(/Type the price for 1.*/, '').replace(/ oz/g, '')),
  'h-rate-earn': (t) => { const [total, h, k] = nums(t); return (total / h) * k; },
  'h-rate-gas': (t) => { const [d, g, e] = nums(t); return e / (d / g); },
  'h-rate-batch': (t) => { const [used, part] = nums(t); return used / part; },
  'h-rate-runners': (t) => { const [a, s, b, min] = nums(t); return Math.max(a / s, b / (min * 60)); },
  'h-tape-diff-total': (t) => { const [a, b, diff] = nums(t); return (diff / (a - b)) * (a + b); },
  'h-tape-three': (t) => {
    const [, total, ...parts] = nums(t);
    const [x, y, z] = parts;
    const want = /smallest/.test(t) ? x : /middle/.test(t) ? y : z;
    return (total / (x + y + z)) * want;
  },
  'h-tape-roses': (t) => { const [a, b, diff] = nums(t); return (diff / (b - a)) * (a + b); },
  'h-tape-most': (t) => { const [a, b, x, y] = nums(t); return Math.min(x / a, y / b) * (a + b); },
  'h-tape-gain': (t) => { const [a, b, gain] = nums(t); return (gain / (b - a)) * b; },
  'h-tape-give': (t) => { const [a, b, give] = nums(t); return ((2 * give) / (a - b)) * a; },
};

test('a second answer worked out from the words agrees, 2,000 times per type', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(2, level)) {
      assert.ok(type.id in SOLVE, `no solver for ${type.id}`);
      for (let seed = 0; seed < RUNS; seed++) {
        const { text, pic, answer } = type.make(rng(seed));
        const got = SOLVE[type.id] ? SOLVE[type.id](text) : [pic.r[0][2], pic.r[1][2]];
        const where = `${type.id} seed ${seed}: ${text} => ${answer.show}, words give ${got}`;
        if (answer.kind === 'ratio') assert.deepEqual(got, answer.v, where);
        else assert.ok(Math.abs(got - answer.v.n / answer.v.d) < 1e-9, where);
      }
    }
  }
});

test('every ratio table has exactly one missing number', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(2, level)) {
      for (let seed = 0; seed < 200; seed++) {
        const { pic } = type.make(rng(seed));
        if (pic?.t === 'table') assert.equal(pic.r.flat().filter((c) => c === '?').length, 1, `${type.id} seed ${seed}`);
      }
    }
  }
});

test('students never get areaCheck', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(2, level)) {
      for (let seed = 0; seed < 50; seed++) {
        const pic = studentPic(type.make(rng(seed)).pic);
        assert.ok(!JSON.stringify(pic ?? {}).includes('areaCheck'), `${type.id} seed ${seed}`);
      }
    }
  }
});

test('no colour words, and no "1 cats"', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(2, level)) {
      for (let seed = 0; seed < RUNS; seed++) {
        const { text, pic, answer } = type.make(rng(seed));
        const writing = `${text} | ${answer.show} | ${JSON.stringify(pic ?? '')}`;
        assert.doesNotMatch(writing, /\b(red|blue|green|yellow|white|black|pink|purple|orange|brown|gr[ae]y)s?\b/i, `${type.id} seed ${seed}: ${writing}`);
        assert.doesNotMatch(`${text} | ${answer.show}`, /(?<![\d./:] ?)\b1 (?!cup\b|whole\b|box\b|oz\b|pack\b|bag\b|carton\b|team\b)\w+s\b/, `${type.id} seed ${seed}: ${writing}`);
      }
    }
  }
});

test('write 3 samples per type to tests/out/u2-samples.txt', () => {
  const lines = [];
  for (const level of LEVELS) {
    lines.push(`===== level ${level} =====`);
    for (const type of typesFor(2, level)) {
      lines.push(`--- ${type.id} (cat ${type.cat})`);
      for (const seed of [11, 2222, 333333]) {
        const q = type.make(rng(seed));
        q.pic = studentPic(q.pic);
        lines.push(`  ${q.text}  =>  ${q.answer.show}${q.pic ? `   [pic ${JSON.stringify(q.pic)}]` : ''}`);
      }
    }
  }
  mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
  writeFileSync(new URL('./out/u2-samples.txt', import.meta.url), lines.join('\n') + '\n');
});
