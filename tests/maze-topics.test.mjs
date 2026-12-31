import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOPICS, MIX, topicLabel, pickQuestion } from '../maze/js/topics.js';
import { typesFor } from '../tug/js/gen/index.js';

const LEVELS = ['b', 'r', 'h'];
const topic = (id) => TOPICS.find((t) => t.id === id);

test('14 topics; each unit\'s lessons 0-5 are covered once', () => {
  assert.deepEqual(TOPICS.map((t) => t.id),
    ['u1a', 'u1b', 'u1c', 'u2a', 'u2b', 'u2c', 'u3a', 'u3b', 'u4a', 'u4b', 'u4c', 'u5a', 'u5b', 'u5c']);
  for (let unit = 1; unit <= 5; unit++) {
    const mine = TOPICS.filter((t) => t.unit === unit);
    assert.ok(mine.every((t) => t.id.startsWith(`u${unit}`)));
    assert.deepEqual(mine.flatMap((t) => t.cats), [0, 1, 2, 3, 4, 5]);
  }
  assert.equal(topicLabel(topic('u2b')), 'Unit 2 · Equivalent Ratios & Ratio Tables');
  assert.deepEqual(topic('u3a').cats, [0, 1, 2]);
});

// No fallback is needed today: every topic has its own types at all three difficulties.
test('every topic has question types at each difficulty', () => {
  for (const t of TOPICS) {
    for (const level of LEVELS) {
      assert.ok(typesFor(t.unit, level).some((q) => t.cats.includes(q.cat)), `${t.id} ${level}`);
    }
  }
});

test('the difficulty mix follows the maze level, and questions stay in the topic', () => {
  assert.deepEqual(MIX, { 1: [70, 30, 0], 2: [45, 45, 10], 3: [25, 50, 25], 4: [10, 45, 45], 5: [5, 30, 65] });
  const N = 3000;
  for (const level of [1, 5]) {
    for (const t of [topic('u1a'), topic('u3b')]) {
      const count = { b: 0, r: 0, h: 0 };
      for (let seed = 1; seed <= N; seed++) {
        const q = pickQuestion(t.id, level, seed);
        count[q.diff]++;
        assert.ok(t.cats.includes(q.cat), `${t.id}: cat ${q.cat}`);
      }
      LEVELS.forEach((d, i) => {
        const share = (100 * count[d]) / N;
        assert.ok(Math.abs(share - MIX[level][i]) <= 4, `${t.id} level ${level} ${d}: ${share}`);
      });
    }
  }
});

test('every topic and level gives a whole question without the answer in the picture', () => {
  let pictures = 0;
  for (const t of TOPICS) {
    for (let level = 1; level <= 5; level++) {
      for (let seed = 1; seed <= 60; seed++) {
        const q = pickQuestion(t.id, level, seed);
        assert.ok(q.text && q.answer.show && LEVELS.includes(q.diff));
        assert.ok(t.cats.includes(q.cat));
        if (q.pic) pictures++;
        assert.ok(!JSON.stringify(q.pic ?? null).includes('areaCheck'));
      }
    }
  }
  assert.ok(pictures > 100);
});

test('the same seed gives the same question', () => {
  assert.deepEqual(pickQuestion('u4b', 3, 99), pickQuestion('u4b', 3, 99));
  assert.notDeepEqual(pickQuestion('u4b', 3, 99), pickQuestion('u4b', 3, 100));
});

test('an unknown topic or level is refused', () => {
  assert.throws(() => pickQuestion('u9z', 1, 1), RangeError);
  assert.throws(() => pickQuestion('u1a', 6, 1), RangeError);
});
