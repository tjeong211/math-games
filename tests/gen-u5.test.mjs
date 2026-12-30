// Unit 5 question types: coverage, the 2,000-run harness on every type, and leak checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { isCorrect } from '../tug/js/answers.js';
import { rng } from '../tug/js/gen/util.js';
import { typesFor, makeQuestion } from '../tug/js/gen/index.js';
import { checkType } from './gen-harness.mjs';

const LEVELS = ['b', 'r', 'h'];
const RUNS = 2000;

test('every (level, category) has at least 4 types, with unique ids', () => {
  for (const level of LEVELS) {
    const types = typesFor(5, level);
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
    for (const type of typesFor(5, level)) checkType(type, level, RUNS);
  });
}

test('the answer never appears as a number in the question text', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(5, level)) {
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

test('every type gives many different questions', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(5, level)) {
      const texts = new Set(Array.from({ length: 200 }, (_, seed) => type.make(rng(seed)).text));
      assert.ok(texts.size >= 15, `${type.id} (${level}) only makes ${texts.size} different questions`);
    }
  }
});

test('makeQuestion never hands a picture with areaCheck to students', () => {
  for (const level of LEVELS) {
    for (const type of typesFor(5, level)) {
      for (let seed = 0; seed < 50; seed++) {
        const q = makeQuestion(5, level, type.id, seed);
        assert.ok(!JSON.stringify(q.pic ?? {}).includes('areaCheck'), `${type.id} seed ${seed}`);
      }
    }
  }
});

test('write 3 samples per type to tests/out/u5-samples.txt', () => {
  const lines = [];
  for (const level of LEVELS) {
    lines.push(`===== level ${level} =====`);
    for (const type of typesFor(5, level)) {
      lines.push(`--- ${type.id} (cat ${type.cat})`);
      for (const seed of [11, 2222, 333333]) {
        const q = makeQuestion(5, level, type.id, seed);
        lines.push(`  ${q.text}  =>  ${q.answer.show}${q.pic ? `   [pic ${JSON.stringify(q.pic)}]` : ''}`);
      }
    }
  }
  mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
  writeFileSync(new URL('./out/u5-samples.txt', import.meta.url), lines.join('\n') + '\n');
});
