import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ms, assignTeam, canStart, curFrom, startGame, applySub, addPlayer, removePlayer,
  skipTurn, pause, resume, winner, elapsedMs,
} from '../tug/js/game.js';
import { makeDeck, makeQuestion, qSeed } from '../tug/js/gen/index.js';
import { parseInput } from '../tug/js/answers.js';

const T0 = 1_000_000;
// Question qn for either team has the answer qn + 10.
const makeQ = (team, qn) => ({ cat: qn % 6, text: `${team}${qn}`, pic: null, answer: parseInput(String(qn + 10)) });
const answerFor = (team, qn) => makeQ(team, qn).answer;

const lobby = (order = { A: ['a1', 'a2'], B: ['b1', 'b2'] }) => ({
  host: 'h', unit: 5, level: 'b', status: 'lobby', margin: 5, limitSec: 600,
  order, expireAt: 'keep', seed: 7,
});
const apply = (game, patch) => ({ ...game, ...patch });
const playing = (order) => apply(lobby(order), startGame(lobby(order), [], makeQ, T0));
const sub = (game, team, over = {}) => ({
  uid: game.turn[team], team, qn: game.cur[team].qn, text: String(game.cur[team].qn + 10), at: T0 + 5000, ...over,
});
const send = (game, s) => applySub(game, s, answerFor, s.at, makeQ);
const wrong = (game, team, at) => sub(game, team, { text: 'nope', at });

test('ms takes numbers and Firestore timestamps', () => {
  assert.equal(ms(5), 5);
  assert.equal(ms({ toMillis: () => 9 }), 9);
  assert.equal(ms(null), null);
  assert.equal(ms(undefined), null);
});

test('assignTeam gives the smaller team, A on a tie', () => {
  assert.equal(assignTeam({ A: [], B: [] }), 'A');
  assert.equal(assignTeam({ A: ['x'], B: [] }), 'B');
  assert.equal(assignTeam({ A: ['x'], B: ['y', 'z'] }), 'A');
});

test('canStart needs a player on both teams', () => {
  assert.equal(canStart(lobby()), true);
  assert.equal(canStart(lobby({ A: ['a1'], B: [] })), false);
  assert.equal(canStart(lobby({ A: [], B: ['b1'] })), false);
  assert.equal(startGame(lobby({ A: ['a1'], B: [] }), [], makeQ, T0), null);
});

test('startGame sets the first turns and questions, without answers', () => {
  const patch = startGame(lobby(), [], makeQ, T0);
  assert.deepEqual(patch, {
    status: 'playing', startedAt: T0, pausedMs: 0, pausedAt: null, rope: 0, winner: null,
    score: { A: 0, B: 0 }, turn: { A: 'a1', B: 'b1' }, last: { A: null, B: null },
    cur: { A: { qn: 0, cat: 0, text: 'A0', pic: null }, B: { qn: 0, cat: 0, text: 'B0', pic: null } },
  });
  assert.equal(startGame(playing(), [], makeQ, T0), null, 'not while playing');
  assert.ok(startGame({ ...playing(), status: 'over' }, [], makeQ, T0), 'play again');
});

test('curFrom stores the picture as a JSON string', () => {
  const pic = { type: 'poly', pts: [[0, 0], [1, 2]] };
  const cur = curFrom({ cat: 2, text: 't', pic, answer: 'secret' }, 4);
  assert.deepEqual(cur, { qn: 4, cat: 2, text: 't', pic: JSON.stringify(pic) });
});

test('a correct answer moves the rope, the turn and the question', () => {
  const game = playing();
  const patch = send(game, sub(game, 'A'));
  assert.equal(patch.rope, 1);
  assert.deepEqual(patch.score, { A: 1, B: 0 });
  assert.deepEqual(patch.turn, { A: 'a2', B: 'b1' });
  assert.deepEqual(patch.cur.A, { qn: 1, cat: 1, text: 'A1', pic: null });
  assert.deepEqual(patch.cur.B, game.cur.B);
  assert.deepEqual(patch.last.A, { qn: 0, ok: true, at: T0 + 5000 });
  assert.equal('expireAt' in patch, false);
  assert.equal(send(game, sub(game, 'B')).rope, -1);
});

test('a wrong answer changes only last', () => {
  const game = playing();
  const patch = send(game, wrong(game, 'A', T0 + 5000));
  assert.deepEqual(patch, { last: { A: { qn: 0, ok: false, at: T0 + 5000 }, B: null } });
});

test('stale qn, wrong player, unknown team and not playing are ignored', () => {
  const game = playing();
  assert.equal(send(game, sub(game, 'A', { qn: 1 })), null);
  assert.equal(send(game, sub(game, 'A', { uid: 'a2' })), null);
  assert.equal(send(game, sub(game, 'A', { team: 'C' })), null);
  for (const status of ['lobby', 'paused', 'over']) assert.equal(send({ ...game, status }, sub(game, 'A')), null);
});

test('the same sub applied again after a reload is ignored', () => {
  const game = playing();
  for (const s of [sub(game, 'A'), wrong(game, 'A', T0 + 5000)]) {
    const after = apply(game, send(game, s));
    assert.equal(send(after, s), null);
  }
});

test('a sub within 2 s after a wrong answer is ignored, with timestamps too', () => {
  const stamp = (n) => ({ toMillis: () => n });
  const game = playing();
  const locked = apply(game, send(game, wrong(game, 'A', stamp(T0 + 5000))));
  assert.equal(locked.last.A.at, T0 + 5000);
  assert.equal(send(locked, sub(locked, 'A', { at: T0 + 6999 })), null);
  assert.equal(send(locked, sub(locked, 'A', { at: stamp(T0 + 6999) })), null);
  assert.equal(send(locked, sub(locked, 'A', { at: T0 + 7000 })).rope, 1);
  assert.equal(send(locked, sub(locked, 'B', { at: T0 + 5001 })).rope, -1, 'other team is not locked');
  const stored = { ...locked, last: { ...locked.last, A: { qn: 0, ok: false, at: stamp(T0 + 5000) } } };
  assert.equal(send(stored, sub(stored, 'A', { at: T0 + 6000 })), null);
});

test('the turn wraps around the team', () => {
  let game = playing();
  for (const expected of ['a2', 'a1', 'a2']) {
    game = apply(game, send(game, sub(game, 'A')));
    assert.equal(game.turn.A, expected);
  }
});

test('reaching the margin ends the game in the same patch', () => {
  let game = { ...playing(), margin: 2 };
  game = apply(game, send(game, sub(game, 'B')));
  assert.equal(game.status, 'playing');
  game = apply(game, send(game, sub(game, 'B')));
  assert.equal(game.status, 'over');
  assert.equal(game.winner, 'B');
});

test('removing the current player passes the same question to the next teammate', () => {
  let game = playing({ A: ['a1', 'a2', 'a3'], B: ['b1'] });
  game = apply(game, send(game, wrong(game, 'A', T0 + 5000)));
  const patch = removePlayer(game, 'a1');
  assert.deepEqual(patch.order.A, ['a2', 'a3']);
  assert.equal(patch.turn.A, 'a2');
  assert.equal(patch.last.A, null, 'the new player is not locked by the old answer');
  assert.equal('cur' in patch, false);
  const last = apply(game, { turn: { A: 'a3', B: 'b1' } });
  assert.equal(removePlayer(last, 'a3').turn.A, 'a1', 'wraps');
});

test('removing someone else keeps the turn; removing the only player empties it', () => {
  const game = playing();
  assert.deepEqual(removePlayer(game, 'a2'), { order: { A: ['a1'], B: ['b1', 'b2'] } });
  assert.equal(removePlayer(game, 'nobody'), null);
  const solo = playing({ A: ['a1'], B: ['b1'] });
  assert.equal(removePlayer(solo, 'a1').turn.A, null);
});

test('a late joiner goes to the smaller team, at the end of its order', () => {
  const game = playing({ A: ['a1', 'a2'], B: ['b1'] });
  assert.deepEqual(addPlayer(game, 'new'), { order: { A: ['a1', 'a2'], B: ['b1', 'new'] } });
  assert.deepEqual(addPlayer(game, 'new', 'A').order.A, ['a1', 'a2', 'new']);
  assert.equal(addPlayer(game, 'b1'), null, 'already in');
  const empty = apply(game, removePlayer(game, 'b1'));
  assert.deepEqual(addPlayer(empty, 'new').turn, { A: 'a1', B: 'new' });
  assert.equal('turn' in addPlayer(lobby({ A: [], B: [] }), 'new'), false);
});

test('skipTurn gives the next teammate the same question', () => {
  const game = playing();
  assert.deepEqual(skipTurn(game, 'A'), { turn: { A: 'a2', B: 'b1' }, last: { A: null, B: null } });
  assert.equal(skipTurn(apply(game, skipTurn(game, 'A')), 'A').turn.A, 'a1');
  assert.equal(skipTurn(lobby(), 'A'), null);
  assert.equal(skipTurn(playing({ A: ['a1'], B: ['b1'] }), 'A').turn.A, 'a1');
});

test('paused time does not count', () => {
  let game = playing();
  assert.equal(elapsedMs(lobby(), T0), 0);
  assert.equal(elapsedMs(game, T0 + 1000), 1000);
  game = apply(game, pause(game, T0 + 1000));
  assert.equal(game.status, 'paused');
  assert.equal(elapsedMs(game, T0 + 9000), 1000);
  assert.equal(pause(game, T0 + 2000), null);
  game = apply(game, resume(game, T0 + 9000));
  assert.equal(game.status, 'playing');
  assert.equal(game.pausedAt, null);
  assert.equal(elapsedMs(game, T0 + 10_000), 2000);
  assert.equal(resume(game, T0), null);
  game = apply(game, pause(game, T0 + 10_000));
  game = apply(game, resume(game, T0 + 13_000));
  assert.equal(game.pausedMs, 11_000);
  assert.equal(elapsedMs(game, T0 + 14_000), 3000);
});

test('a sub processed after time is up is ignored, by the host clock', () => {
  const game = playing();
  const end = T0 + 600_000;
  const s = sub(game, 'A'); // server time says early; only 'now' counts
  assert.equal(applySub(game, s, answerFor, end, makeQ), null);
  assert.equal(applySub(game, s, answerFor, 9e9, makeQ), null);
  assert.equal(applySub(game, s, answerFor, end - 1, makeQ).rope, 1);
});

test('winner: margin, time out by rope sign, tie', () => {
  const game = playing();
  assert.equal(winner(lobby(), T0), null);
  assert.equal(winner(game, T0 + 1000), null);
  assert.equal(winner({ ...game, rope: 4 }, T0 + 1000), null);
  assert.equal(winner({ ...game, rope: 5 }, T0 + 1000), 'A');
  assert.equal(winner({ ...game, rope: -5 }, T0 + 1000), 'B');
  const end = T0 + 600_000;
  assert.equal(winner(game, end - 1), null);
  assert.equal(winner({ ...game, rope: 1 }, end), 'A');
  assert.equal(winner({ ...game, rope: -1 }, end), 'B');
  assert.equal(winner(game, end), 'tie');
  assert.equal(winner({ ...game, pausedMs: 5000 }, end), null);
});

test('works with the real generators', () => {
  const deck = makeDeck(5, 'b', 7);
  const answers = {};
  const realQ = (team, qn) => {
    const q = makeQuestion(5, 'b', deck[qn], qSeed(7, team, qn));
    answers[`${team}:${qn}`] = q;
    return q;
  };
  const game = apply(lobby(), startGame(lobby(), deck, realQ, T0));
  const q = answers['A:0'];
  const patch = applySub(game, sub(game, 'A', { text: q.answer.show }), () => q.answer, T0 + 5000, realQ);
  assert.equal(patch.rope, 1);
  assert.equal(patch.cur.A.qn, 1);
});
