// Unit 1 question types: coverage, the 2,000-run harness on every type, and leak checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isCorrect } from '../tug/js/answers.js';
import { rng } from '../tug/js/gen/util.js';
import { typesFor, makeQuestion } from '../tug/js/gen/index.js';
import { solid, pyramidNet, prismNet } from '../tug/js/gen/u1-pics.js';
import { checkType, checkPic } from './gen-harness.mjs';

const LEVELS = ['b', 'r', 'h'];
const RUNS = 2000;

test('every (level, category) has at least 4 types, with unique ids', () => {
  for (const level of LEVELS) {
    const types = typesFor(1, level);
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
    for (const type of typesFor(1, level)) checkType(type, level, RUNS);
  });
}

test('the answer never appears as a number in the question text', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(1, level)) {
      for (let seed = 0; seed < RUNS; seed++) {
        const { text, answer } = type.make(rng(seed));
        if (answer.kind !== 'num') assert.ok(!text.includes(answer.show), `${type.id} seed ${seed}: ${text}`);
        for (const n of text.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) || []) {
          assert.ok(!isCorrect(n, answer), `${type.id} seed ${seed}: "${n}" in "${text}" is the answer`);
        }
      }
    }
  }
});

// Counting a drawn base of 3-6 sides (Beginner) or 3-8 (above) leaves only 8 or 12 solids, so these repeat more.
const FEW = ['b-solid-faces', 'b-solid-edges', 'b-net-faces', 'r-vertices', 'h-total-parts'];

test('every type gives many different questions', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(1, level)) {
      // Picture questions often share their words, so the picture counts too.
      const texts = new Set(Array.from({ length: 200 }, (_, seed) => { const q = type.make(rng(seed)); return q.text + JSON.stringify(q.pic); }));
      assert.ok(texts.size >= (FEW.includes(type.id) ? 8 : 15), `${type.id} (${level}) only makes ${texts.size} different questions`);
    }
  }
});

test('no single answer is more than 20% of a type', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(1, level)) {
      const count = new Map();
      for (let seed = 0; seed < RUNS; seed++) {
        const key = type.make(rng(seed)).answer.show;
        count.set(key, (count.get(key) || 0) + 1);
      }
      const [show, n] = [...count].sort((x, y) => y[1] - x[1])[0];
      assert.ok(n <= RUNS * (FEW.includes(type.id) ? 0.3 : 0.2), `${type.id} (${level}): "${show}" is ${Math.round((100 * n) / RUNS)}% of answers`);
    }
  }
});

test('written the way a teacher writes it', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(1, level)) {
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

// Types that ask for the area of exactly what is drawn.
const AREA_OF_PICTURE = [
  'b-grid-rect', 'b-grid-steps', 'b-grid-halves', 'b-para', 'b-para-grid', 'b-tri', 'b-tri-right', 'b-tri-grid',
  'b-comp-ell', 'b-comp-hole', 'b-comp-house', 'b-comp-poster', 'b-net-sa',
  'r-grid-halves', 'r-grid-ell', 'r-grid-surround', 'r-para', 'r-para-slant', 'r-tri', 'r-tri-right',
  'r-comp-ell', 'r-comp-notch', 'r-comp-house', 'r-comp-trap', 'r-net-sa', 'r-pyr-sa',
  'h-grid-decimal', 'h-grid-surround', 'h-grid-para-box', 'h-para-decimal', 'h-para-mixed', 'h-tri-decimal', 'h-tri-mixed', 'h-tri-shared',
  'h-comp-tri-cut', 'h-comp-path', 'h-comp-plus', 'h-comp-trap', 'h-comp-stage', 'h-wedge',
];

test('where the question asks for the area drawn, areaCheck is the answer', () => {
  const found = new Set();
  for (const level of LEVELS) {
    for (const type of typesFor(1, level)) {
      if (!AREA_OF_PICTURE.includes(type.id)) continue;
      found.add(type.id);
      let checked = 0;
      for (let seed = 0; seed < RUNS; seed++) {
        const { pic, answer } = type.make(rng(seed));
        if (pic.areaCheck === undefined) continue; // drawn out of proportion, so not to scale
        checked++;
        assert.ok(Math.abs(pic.areaCheck - answer.v.n / answer.v.d) < 1e-9, `${type.id} seed ${seed}: ${pic.areaCheck} vs ${answer.show}`);
      }
      assert.ok(checked > RUNS / 4, `${type.id}: only ${checked} pictures to scale`);
    }
  }
  assert.equal(found.size, AREA_OF_PICTURE.length, 'a listed type is missing');
});

test('drawn solids have the right faces, edges and corners, and no face is too thin to see', () => {
  const sizes = { prism: (n) => [n + 2, 3 * n, 2 * n], pyramid: (n) => [n + 1, 2 * n, n + 1] };
  for (const [kind, expected] of Object.entries(sizes)) {
    for (let n = 3; n <= 10; n++) {
      const pic = solid(kind, n);
      checkPic(pic, `${kind} ${n}`);
      const edges = new Set();
      const addEdge = (a, b) => edges.add([String(a), String(b)].sort().join('|'));
      for (const [pts] of pic.s) pts.forEach((q, i) => addEdge(q, pts[(i + 1) % pts.length]));
      for (const [a, b] of pic.d) addEdge(a, b);
      const corners = new Set([...pic.s.flatMap((x) => x[0]), ...pic.d.flat()].map(String));
      assert.deepEqual([edges.size - corners.size + 2, edges.size, corners.size], expected(n), `${kind} ${n}`);
      for (const [pts] of pic.s) {
        const xs = pts.map((q) => q[0]);
        assert.ok(Math.max(...xs) - Math.min(...xs) > 0.08, `${kind} ${n}: a face is edge-on`);
      }
    }
  }
  for (let n = 3; n <= 10; n++) {
    assert.equal(pyramidNet(n).s.length, n + 1);
    assert.equal(prismNet(n, 0, n - 1).s.length, n + 2);
    checkPic(pyramidNet(n));
    checkPic(prismNet(n, 0, n - 1));
  }
});

test('makeQuestion never hands a picture with areaCheck to students', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(1, level)) {
      for (let seed = 0; seed < 50; seed++) {
        const q = makeQuestion(1, level, type.id, seed);
        assert.ok(!JSON.stringify(q.pic ?? {}).includes('areaCheck'), `${type.id} seed ${seed}`);
      }
    }
  }
});

test('write 3 samples per type to tests/out/u1-samples.txt', () => {
  const lines = [];
  for (const level of LEVELS) {
    lines.push(`===== level ${level} =====`);
    for (const type of typesFor(1, level)) {
      lines.push(`--- ${type.id} (cat ${type.cat})`);
      for (const seed of [11, 2222, 333333]) {
        const q = makeQuestion(1, level, type.id, seed);
        lines.push(`  ${q.text}  =>  ${q.answer.show}${q.pic ? `   [pic ${JSON.stringify(q.pic)}]` : ''}`);
      }
    }
  }
  mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
  writeFileSync(new URL('./out/u1-samples.txt', import.meta.url), lines.join('\n') + '\n');
});

test('no corner of a drawn solid sits straight above or below another one in the base', () => {
  for (const kind of ['prism', 'pyramid']) {
    for (let n = 3; n <= 8; n++) {
      const pic = solid(kind, n);
      const all = [...pic.s.flatMap((x) => x[0]), ...pic.d.flat()];
      const base = [...new Map(all.filter((q) => q[1] < 1).map((q) => [String(q), q])).values()];
      assert.equal(base.length, n, `${kind} ${n}`);
      const xs = base.map((q) => q[0]).sort((x, y) => x - y);
      xs.slice(1).forEach((x, i) => assert.ok(x - xs[i] > 0.1, `${kind} ${n}: a back edge hides behind a front edge`));
    }
  }
});

test('solids counted from the picture have few enough sides to count', () => {
  const drawn = new Map();
  for (let n = 3; n <= 20; n++) {
    for (const [kind, pic] of [['prism', solid('prism', n)], ['pyramid', solid('pyramid', n)], ['pyramid', pyramidNet(n)]]) drawn.set(JSON.stringify(pic), { kind, n });
  }
  const found = new Set();
  for (const level of LEVELS) {
    const max = level === 'b' ? 6 : 8;
    for (const type of typesFor(1, level)) {
      for (let seed = 0; seed < 500; seed++) {
        const { text, pic } = type.make(rng(seed));
        if (!pic || !/this (solid|net)\b/i.test(text)) continue;
        // Prism nets put their two bases in random places, so count the rectangles.
        const n = drawn.get(JSON.stringify(pic))?.n ?? (/this net folds into a solid/i.test(text) ? pic.s.length - 2 : undefined);
        if (n === undefined) continue;
        found.add(type.id);
        assert.ok(n <= max, `${type.id} seed ${seed}: ${n}-sided base to count`);
      }
    }
  }
  assert.deepEqual([...found].sort(), ['b-net-faces', 'b-solid-edges', 'b-solid-faces', 'h-total-parts', 'r-net-edges', 'r-vertices']);
  for (let seed = 0; seed < 500; seed++) {
    const { p } = typesFor(1, 'b').find((t) => t.id === 'b-base-sides').make(rng(seed));
    assert.ok(p.f - (p.kind === 'prism' ? 2 : 1) <= 10, `b-base-sides seed ${seed}: more than 10 sides`);
  }
});
