import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoster, hashId, studentKey, gradeFor, mergeGame, summary, mergeRoster, recordsTable, tableText } from '../maze/js/records.js';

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

test('ID hashes ignore letter case; leading zeros still count', async () => {
  const a = await hashId('salt1', 'AB0123');
  assert.equal(await hashId('salt1', 'ab0123'), a);
  assert.equal(await hashId('salt1', ' Ab0123 '), a);
  const { createHash } = await import('node:crypto');
  assert.equal(a, createHash('sha256').update('salt1:ab0123').digest('hex'), 'what maze/join.js sends: salt:id lower-cased');
  assert.notEqual(await hashId('salt1', '123'), await hashId('salt1', '000123'));
  // The same ID in another case is a repeated ID.
  assert.deepEqual(parseRoster('Panda, AB0123\nKoala, ab0123').errors, [{ line: 2, msg: 'This ID is already on line 1.' }]);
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

const keys = () => { let n = 0; return () => `k${n++}` };

test('mergeRoster adds new students, keeps keys, renames by ID and changes an ID by name', () => {
  const old = [{ key: 'a', name: 'Panda', hash: 'h1' }, { key: 'b', name: 'Koala', hash: 'h2' }];
  const out = mergeRoster(old, [
    { name: 'panda', hash: 'h9' }, // same name, new ID
    { name: 'Koala Bear', hash: 'h2' }, // same ID, new name
    { name: 'Otter', hash: 'h3' },
  ], keys());
  assert.deepEqual(out.errors, []);
  assert.deepEqual(out.students, [
    { key: 'a', name: 'panda', hash: 'h9' },
    { key: 'b', name: 'Koala Bear', hash: 'h2' },
    { key: 'k0', name: 'Otter', hash: 'h3' },
  ]);
  assert.equal(out.added, 1);
  assert.equal(out.updated, 2);
  assert.equal(old[0].name, 'Panda', 'the input is not changed');
  const again = mergeRoster(out.students, [{ name: 'Otter', hash: 'h3' }]);
  assert.deepEqual([again.added, again.updated], [0, 0]);
});

test('mergeRoster refuses a line that fits two students, and more than 50 students', () => {
  const old = [{ key: 'a', name: 'Panda', hash: 'h1' }, { key: 'b', name: 'Koala', hash: 'h2' }];
  const clash = mergeRoster(old, [{ name: 'Panda', hash: 'h2' }]);
  assert.deepEqual(clash.errors, ['Panda: that ID belongs to Koala.']);
  // A reused ID never moves a record: Panda keeps her key in either line order.
  const lines = [{ name: 'Lynx', hash: 'h1' }, { name: 'Panda', hash: 'h7' }];
  for (const pasted of [lines, [...lines].reverse()]) {
    const out = mergeRoster(old, pasted, keys());
    assert.deepEqual(out.errors, []);
    assert.deepEqual(out.students.map((s) => [s.key, s.name, s.hash]), [['a', 'Panda', 'h7'], ['b', 'Koala', 'h2'], ['k0', 'Lynx', 'h1']]);
  }
  const many = (n) => Array.from({ length: n }, (_, i) => ({ name: `S${i}`, hash: `x${i}` }));
  assert.deepEqual(mergeRoster(old, many(48)).errors, []);
  assert.deepEqual(mergeRoster(old, many(49)).errors, ['A class can have at most 50 students. This would make 51.']);
});

test('recordsTable lists roster students and leftover records by name, with played topics only', () => {
  const topics = [{ id: 'u1a', unit: 1, name: 'Grids' }, { id: 'u1b', unit: 1, name: 'Triangles' }, { id: 'u2a', unit: 2, name: 'Ratios' }];
  const game = (topicId, over) => ({ topicId, date: '2027-01-05', right: 10, tried: 12, escaped: 1, stars: 3, level: 2, goal: 20, best: { 1: 3 }, ...over });
  const panda = mergeGame(mergeGame({ key: 'a', name: 'Old Name' }, game('u2a')), game('u1a', { level: 6, best: { 5: 2 } }));
  const gone = mergeGame({ key: 'z', name: 'Zebra' }, game('u1a'));
  const table = recordsTable([{ key: 'b', name: 'Koala' }, { key: 'a', name: 'Panda' }], [panda, gone], topics);
  assert.deepEqual(table.topics.map((t) => t.id), ['u1a', 'u2a']);
  assert.deepEqual(table.rows.map((r) => [r.name, r.onRoster]), [['Koala', true], ['Panda', true], ['Zebra', false]]);
  assert.deepEqual(table.rows[1].cells.u1a, { level: 6, stars: 2, badge: true, bestGrade: 50 });
  assert.equal(table.rows[0].cells.u1a, undefined);
  const lines = tableText(table).split('\n').map((l) => l.split('\t'));
  assert.deepEqual(lines[0].slice(0, 5), ['Name', 'Unit 1 · Grids: Level', 'Unit 1 · Grids: Stars', 'Unit 1 · Grids: Badge', 'Unit 1 · Grids: Best grade']);
  assert.deepEqual(lines[1], ['Koala', '', '', '', '', '', '', '', '']);
  assert.deepEqual(lines[2], ['Panda', '6', '2', 'Yes', '50', '2', '3', 'No', '50']);
  assert.equal(lines.length, 4);
});

test('tableText keeps a name from becoming a spreadsheet formula', () => {
  assert.equal(tableText({ topics: [], rows: [{ name: '=1+1\tx', cells: {} }] }), "Name\n'=1+1 x");
});

test('mergeRoster reports every rename by ID, and only those', () => {
  const old = [{ key: 'a', name: 'Panda', hash: 'h1' }, { key: 'b', name: 'Koala', hash: 'h2' }];
  const out = mergeRoster(old, [{ name: 'Otter', hash: 'h1' }, { name: 'KOALA', hash: 'h2' }, { name: 'Lynx', hash: 'h3' }], keys());
  assert.deepEqual(out.renames, [{ from: 'Panda', to: 'Otter' }]);
  assert.deepEqual(mergeRoster(old, [{ name: 'Panda', hash: 'h9' }]).renames, []);
});

test('a line with no digit in the ID has no student ID', () => {
  const { students, errors } = parseRoster('Lee, Annie\nPanda, AB12');
  assert.deepEqual(students, [{ name: 'Panda', id: 'AB12' }]);
  assert.deepEqual(errors, [{ line: 1, msg: 'No student ID on this line.' }]);
});

test('gradeFor uses a goal of 20 when the goal is not above 0', () => {
  for (const goal of [0, -5, NaN, null]) assert.equal(gradeFor(10, goal), 50);
});
