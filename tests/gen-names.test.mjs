// No question may use two names that look alike (Ana and Ava, Lia and Mia).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rng } from '../tug/js/gen/util.js';
import { typesFor } from '../tug/js/gen/index.js';

const NAMES = ['Ana', 'Ann', 'Ava', 'Ben', 'Diego', 'Eli', 'Eva', 'Jo', 'Kai', 'Kim', 'Lee', 'Leo', 'Lia', 'Max', 'Maya', 'Mia', 'Omar', 'Rosa', 'Sam', 'Zoe'];
// Alike = one letter changed, added or removed.
const alike = (a, b) => {
  if (a.length < b.length) [a, b] = [b, a];
  for (let i = 0; i < a.length; i++) {
    if (a.slice(0, i) + a.slice(i + 1) === b || (a.length === b.length && a.slice(0, i) + b[i] + a.slice(i + 1) === b)) return true;
  }
  return false;
};

test('no question has two look-alike names', () => {
  assert.ok(alike('Ana', 'Ava') && alike('Lia', 'Mia') && alike('Ann', 'Ana') && !alike('Leo', 'Sam'));
  const word = new RegExp(`\\b(${NAMES.join('|')})\\b`, 'g');
  for (const unit of [1, 2, 3, 4, 5]) {
    for (const level of ['b', 'r', 'h']) {
      for (const type of typesFor(unit, level)) {
        for (let seed = 0; seed < 500; seed++) {
          const { text, pic } = type.make(rng(seed));
          const used = [...new Set(`${text} ${JSON.stringify(pic)}`.match(word))];
          used.forEach((a, i) => used.slice(i + 1).forEach((b) => assert.ok(!alike(a, b), `${type.id} seed ${seed}: ${a} and ${b}: ${text}`)));
        }
      }
    }
  }
});
