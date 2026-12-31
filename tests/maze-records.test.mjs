import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoster, hashId, studentKey, gradeFor, mergeGame, summary } from '../maze/js/records.js';

test('a messy roster paste gives the students and one clear error per bad line', () => {
  const text = [
    '',
    'Panda, 000123',
    '  Red   Fox \t 000124  ',
    '   ',
    'Lee, Ann, 000125',
    '"Koi, Blue",000126\r',
    'Otter\t000127\t',
    'Just A Name',
    ', 000128',
    'A Very Long Made Up Name Here, 000129',
    'Yak, 12',
    'Emu, 00-130',
    'panda, 000131',
    'Gecko, 000123',
  ].join('\n');
  const { students, errors } = parseRoster(text);
  assert.deepEqual(students, [
    { name: 'Panda', id: '000123' },
    { name: 'Red Fox', id: '000124' },
    { name: 'Lee, Ann', id: '000125' },
    { name: 'Koi, Blue', id: '000126' },
    { name: 'Otter', id: '000127' },
  ]);
  assert.deepEqual(errors, [
    { line: 8, msg: 'Use "Name, ID" (a comma or a tab between them).' },
    { line: 9, msg: 'The name must be 1-24 characters.' },
    { line: 10, msg: 'The name must be 1-24 characters.' },
    { line: 11, msg: 'The ID must be 3-12 letters or numbers.' },
    { line: 12, msg: 'The ID must be 3-12 letters or numbers.' },
    { line: 13, msg: 'This name is already on line 2.' },
    { line: 14, msg: 'This ID is already on line 2.' },
  ]);
  assert.deepEqual(parseRoster('\n  \n'), { students: [], errors: [] });
});

test('an ID hash is stable, ignores spaces around the ID and differs by salt', async () => {
  const a = await hashId('salt1', '000123');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(await hashId('salt1', ' 000123 '), a);
  assert.notEqual(await hashId('salt2', '000123'), a);
  assert.notEqual(await hashId('salt1', '000124'), a);
  // SHA-256 of "salt1:000123"
  const { createHash } = await import('node:crypto');
  assert.equal(a, createHash('sha256').update('salt1:000123').digest('hex'));
});

test('student keys are random 12-character ids', () => {
  const keys = Array.from({ length: 200 }, studentKey);
  assert.ok(keys.every((k) => /^[a-z0-9]{12}$/.test(k)));
  assert.equal(new Set(keys).size, 200);
});

test('grade is right answers toward the goal, at most 100', () => {
  assert.equal(gradeFor(18, 20), 90);
  assert.equal(gradeFor(25, 20), 100);
  assert.equal(gradeFor(0, 20), 0);
  assert.equal(gradeFor(2, 3), 67);
  assert.equal(gradeFor(10), 50);
});

const game = (over) => ({
  topicId: 'u1a', date: '2026-01-05', right: 18, tried: 22, escaped: 2, stars: 5,
  best: { 1: 3, 2: 2 }, level: 3, goal: 20, ...over,
});
const empty = { key: 'abc123def456', name: 'Panda', topics: {}, history: [] };

test('a game is added to the record without changing the old one', () => {
  const before = JSON.stringify(empty);
  const r = mergeGame(empty, game());
  assert.equal(JSON.stringify(empty), before);
  assert.deepEqual(r, {
    key: 'abc123def456',
    name: 'Panda',
    topics: { u1a: { level: 3, best: { 1: 3, 2: 2 }, badge: false, right: 18, tried: 22, escaped: 2, games: 1 } },
    history: [{ date: '2026-01-05', topicId: 'u1a', right: 18, tried: 22, escaped: 2, stars: 5, level: 3, grade: 90 }],
  });
});

test('level, best stars and badge only go up; totals add', () => {
  let r = mergeGame(empty, game({ level: 5, best: { 4: 2, 5: 1 } }));
  assert.equal(r.topics.u1a.badge, true);
  const old = JSON.stringify(r);
  r = mergeGame(r, game({ level: 1, best: { 4: 1 }, right: 2, tried: 9, escaped: 0, stars: 0 }));
  assert.deepEqual(r.topics.u1a, { level: 5, best: { 4: 2, 5: 1 }, badge: true, right: 20, tried: 31, escaped: 2, games: 2 });
  assert.equal(JSON.parse(old).history.length, 1);
  assert.equal(r.history.length, 2);
  r = mergeGame(r, game({ best: { 4: 3 } }));
  assert.equal(r.topics.u1a.best[4], 3);
});

test('a new student record needs no topics or history yet, and history keeps the last 300', () => {
  let r = mergeGame({ key: 'abc123def456', name: 'Panda' }, game({ date: 'first' }));
  for (let i = 1; i <= 300; i++) r = mergeGame(r, game({ date: `game ${i}` }));
  assert.equal(r.history.length, 300);
  assert.equal(r.history[0].date, 'game 1');
  assert.equal(r.history.at(-1).date, 'game 300');
  assert.equal(r.topics.u1a.games, 301);
});

test('the summary gives level, stars, badge and best grade per topic', () => {
  let r = mergeGame(empty, game());
  r = mergeGame(r, game({ right: 4, best: { 3: 1 } }));
  r = mergeGame(r, game({ topicId: 'u3b', right: 30, level: 5, best: { 5: 2 }, goal: 40 }));
  assert.deepEqual(summary(r), {
    u1a: { level: 3, stars: 6, badge: false, bestGrade: 90 },
    u3b: { level: 5, stars: 2, badge: true, bestGrade: 75 },
  });
  assert.deepEqual(summary({ key: 'x', name: 'Panda' }), {});
});
