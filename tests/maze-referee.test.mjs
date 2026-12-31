import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newPlayer, step, mazeOf, openDirs, cellKind } from '../maze/js/engine.js';
import { parseInput } from '../tug/js/answers.js';
import { applySub, joinCheck, joinPatch, qSeed, playerSeed, resultOf, alertAction, isNetwork, MAX_TRIES } from '../maze/js/referee.js';

// Fake questions: the answer of question qn is qn + 10.
const makeQ = (qn, level) => ({ text: `Q${qn} at Lv${level}`, pic: qn % 2 ? { t: 'objs', r: [['a', '🍎', 3]] } : null, answer: parseInput(String(qn + 10)) });
const answerFor = (qn, level) => makeQ(qn, level).answer;

const joined = (seed = 7, level = 1) => ({ key: 'k1', ...joinPatch({ nick: 'Panda', state: newPlayer(seed, level) }, makeQ) });
const sub = (p, over = {}) => ({ uid: 'S1', key: p.key, qn: p.q.qn, dir: openDirs(mazeOf(p.state), p.state.cell)[0], text: String(p.q.qn + 10), ...over });

test('joinPatch: ok, nick, state, view, first question (qn 0), no error', () => {
  const p = joined();
  assert.equal(p.ok, true);
  assert.equal(p.nick, 'Panda');
  assert.equal(p.err, null);
  assert.equal(p.ev, 0);
  assert.deepEqual(p.events, []);
  assert.deepEqual(p.q, { qn: 0, text: 'Q0 at Lv1', pic: null });
  assert.equal(p.view.cell, p.state.cell);
  assert.ok(!('answer' in p.q));
  assert.equal(joined(7, 3).state.level, 3);
  assert.equal(p.hadBadge, false);
  assert.equal(joinPatch({ nick: 'Panda', state: newPlayer(7, 5), hadBadge: true }, makeQ).hadBadge, true, 'carried from the record');
});

test('applySub ignores a stale qn, a wrong key, a player not ok, a closed way', () => {
  const p = joined();
  assert.equal(applySub(p, sub(p, { qn: 1 }), answerFor, makeQ), null);
  assert.equal(applySub(p, sub(p, { qn: -1 }), answerFor, makeQ), null);
  assert.equal(applySub(p, sub(p, { key: 'k2' }), answerFor, makeQ), null);
  assert.equal(applySub({ ...p, ok: false }, sub(p), answerFor, makeQ), null);
  assert.equal(applySub({ ...p, q: null }, sub(p), answerFor, makeQ), null);
  const shut = ['U', 'R', 'D', 'L'].find((d) => !openDirs(mazeOf(p.state), p.state.cell).includes(d));
  assert.equal(applySub(p, sub(p, { dir: shut }), answerFor, makeQ), null);
});

test('right and wrong answers both move the player exactly as the engine does', () => {
  for (const right of [true, false]) {
    const p = joined(11);
    const s = sub(p, right ? {} : { text: '999' });
    const out = applySub(p, s, answerFor, makeQ);
    const want = step(p.state, { dir: s.dir, right });
    assert.deepEqual(out.player.state, want.state);
    assert.deepEqual(out.events, want.events);
    assert.deepEqual(out.player.events, want.events);
    assert.equal(out.player.right, right);
    assert.equal(out.player.ev, 1);
    assert.equal(out.player.state.stats.tried, 1);
    assert.equal(out.player.state.stats.right, right ? 1 : 0);
    assert.equal(out.player.view.cell, want.state.cell);
    assert.equal(out.player.key, 'k1');
    assert.equal(p.q.qn, 0, 'input not changed');
  }
});

test('the next question (qn + 1, at the new level) comes only at an intersection', () => {
  let p = joined(3);
  for (let i = 0; i < 40; i++) {
    const out = applySub(p, sub(p), answerFor, makeQ);
    const kind = cellKind(mazeOf(out.player.state), out.player.state.cell);
    if (kind === 'intersection') {
      const q = makeQ(p.q.qn + 1, out.player.state.level);
      assert.deepEqual(out.player.q, { qn: p.q.qn + 1, text: q.text, pic: q.pic ? JSON.stringify(q.pic) : null });
    } else assert.equal(out.player.q, null);
    p = out.player;
    if (!p.q) break;
  }
  // A state that is somehow left in a corridor gets no question.
  const base = joined(3);
  const maze = mazeOf(base.state);
  const corridor = [...maze.mask].findIndex((c, i) => cellKind(maze, i) === 'corridor');
  const stuck = { ...base, state: { ...base.state, cell: corridor, from: null } };
  const out = applySub(stuck, sub(stuck), answerFor, makeQ);
  if (out && cellKind(mazeOf(out.player.state), out.player.state.cell) !== 'intersection') assert.equal(out.player.q, null);
});

test('a reload regenerates the same answer from the stored qn and level', () => {
  let p = joined(5, 2);
  p = applySub(p, sub(p), answerFor, makeQ).player;
  assert.equal(p.q.text, makeQ(p.q.qn, p.state.level).text);
  assert.equal(applySub(p, sub(p, { qn: p.q.qn - 1 }), answerFor, makeQ), null, 'the old sub again does nothing');
});

test('seeds: same inputs give the same seed, different students and questions differ', () => {
  assert.equal(playerSeed(42, 'abc'), playerSeed(42, 'abc'));
  assert.notEqual(playerSeed(42, 'abc'), playerSeed(42, 'abd'));
  assert.notEqual(playerSeed(42, 'abc'), playerSeed(43, 'abc'));
  assert.notEqual(qSeed(42, 'abc', 0), qSeed(42, 'abc', 1));
  for (const s of [playerSeed(1, 'x'), qSeed(1, 'x', 9)]) assert.ok(Number.isInteger(s) && s >= 0 && s < 2 ** 31);
});

test('joinCheck cases', () => {
  const roster = [{ key: 'k1', name: 'Panda', hash: 'h1' }, { key: 'k2', name: 'Otter', hash: 'h2' }];
  const a = (over = {}) => ({ uid: 'S1', key: 'k1', hash: 'h1', ...over });
  const pl = { S1: { key: 'k1' } };
  assert.equal(joinCheck(a(), roster, pl), 'ok');
  assert.equal(joinCheck(a({ hash: 'h2' }), roster, pl), 'wrongId');
  assert.equal(joinCheck(a({ key: 'k9' }), roster, { S1: { key: 'k9' } }), 'wrongId');
  assert.equal(joinCheck(a(), roster, {}), 'wait');
  assert.equal(joinCheck(a(), roster, { S1: { key: 'k2' } }), 'mismatch');
  assert.equal(joinCheck(a(), roster, { S1: { key: 'k1', ok: true } }), 'ok');
  assert.equal(joinCheck(a(), roster, { ...pl, S2: { key: 'k1', ok: true } }), 'taken');
  assert.equal(joinCheck(a(), roster, { ...pl, S2: { key: 'k1' } }), 'ok', 'a second device not yet checked does not block');
  assert.equal(joinCheck(a({ hash: 'h2' }), roster, { ...pl, S2: { key: 'k1', ok: true } }), 'wrongId', 'a wrong ID is not told the name is taken');
  assert.equal(joinCheck(a(), roster, pl, MAX_TRIES - 1), 'ok');
  assert.equal(joinCheck(a(), roster, pl, MAX_TRIES), 'locked', 'locked even with the right ID');
});

test('alerts: 5 wrong IDs for a name already playing can only be dismissed; Move here only for the right ID', () => {
  const players = { S1: { key: 'k1', ok: true }, S2: { key: 'k1', err: 'locked' }, S3: { key: 'k2', err: 'locked' }, S4: { key: 'k1', err: 'taken' } };
  // A classmate guessing Panda's ID on S2 while Panda plays on S1: never let in from the alert.
  assert.equal(alertAction('k1', { uid: 'S2', why: 'locked' }, players), 'dismiss');
  // Locked, but nobody plays this name: the teacher can approve.
  assert.equal(alertAction('k2', { uid: 'S3', why: 'locked' }, players), 'approve');
  // The right ID on a second device: the teacher can move the student on purpose.
  assert.equal(alertAction('k1', { uid: 'S4', why: 'taken' }, players), 'move');
  // The waiting device itself does not count as "already playing".
  assert.equal(alertAction('k1', { uid: 'S1', why: 'locked' }, { S1: { key: 'k1', ok: true } }), 'approve');
  // Once the real student has left (their doc is gone), Approve is offered again.
  const { S1, ...gone } = players;
  assert.equal(alertAction('k1', { uid: 'S2', why: 'locked' }, gone), 'approve');
  // A doc of that name that is not admitted yet does not block.
  assert.equal(alertAction('k1', { uid: 'S2', why: 'locked' }, { ...gone, S5: { key: 'k1' } }), 'approve');
});

test('isNetwork: only connection errors are tried again without a limit', () => {
  for (const code of ['unavailable', 'deadline-exceeded', 'aborted', 'cancelled']) assert.equal(isNetwork({ code }), true, code);
  for (const e of [{ code: 'not-found' }, { code: 'permission-denied' }, { code: 'invalid-argument' }, { code: 'resource-exhausted' }, new TypeError('x'), null]) {
    assert.equal(isNetwork(e), false, String(e?.code ?? e));
  }
});

test('resultOf: one finished game for records and the end table', () => {
  let p = joined(9, 2);
  for (let i = 0; i < 6 && p.q; i++) p = applySub(p, sub(p, i % 3 ? {} : { text: 'x' }), answerFor, makeQ).player;
  const r = resultOf(p, { topicId: 'u2b', goal: 4 }, '2027-01-05');
  const st = p.state.stats;
  assert.deepEqual(r, { topicId: 'u2b', date: '2027-01-05', right: st.right, tried: st.tried, escaped: st.escaped, stars: st.stars, level: p.state.level, best: st.best, goal: 4, grade: Math.min(100, Math.round((100 * st.right) / 4)) });
});

test('backoff: 1 s, 2 s, 4 s … up to the cap; a success starts again; give up after the limit', async () => {
  const { backoff } = await import('../maze/js/referee.js');
  const b = backoff({ base: 1000, cap: 30000, limit: 4 });
  assert.equal(b.fails, 0);
  assert.deepEqual([1, 2, 3].map(() => b.fail()), [1000, 2000, 4000]);
  assert.equal(b.gaveUp, false);
  assert.equal(b.fail(), 8000);
  assert.equal(b.gaveUp, true, 'four failures in a row');
  b.ok();
  assert.equal(b.fails, 0);
  assert.equal(b.gaveUp, false);
  const c = backoff({ base: 1000, cap: 30000 });
  assert.deepEqual(Array.from({ length: 8 }, () => c.fail()), [1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
  assert.equal(c.gaveUp, false, 'no limit: never gives up');
});
