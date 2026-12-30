// Teacher screen only: the game rules. Pure: no Firebase and no clock ('now' is passed in, in ms).
// Each function takes the game doc and returns a patch for it (top-level fields only, each map
// complete), or null when there is nothing to do. No patch touches expireAt.
import { isCorrect } from './answers.js';

const TEAMS = ['A', 'B'];
const LOCK_MS = 2000; // after a wrong answer

// Milliseconds from a number or a Firestore Timestamp; null if there is no time yet.
export function ms(x) {
  if (typeof x === 'number') return x;
  return x?.toMillis?.() ?? null;
}

export function assignTeam(order) {
  return order.B.length < order.A.length ? 'B' : 'A';
}

export function canStart(game) {
  return TEAMS.every((t) => game.order[t].length >= 1);
}

// What the game doc holds for a team's question: never the answer. Firestore rejects nested
// arrays, so the picture goes in as a JSON string.
export function curFrom(q, qn) {
  return { qn, cat: q.cat, text: q.text, pic: q.pic ? JSON.stringify(q.pic) : null };
}

// makeQ(team, qn) -> {cat, text, pic, answer} draws from the deck. Also used for "Play again".
export function startGame(game, deck, makeQ, now) {
  if (!['lobby', 'over'].includes(game.status) || !canStart(game)) return null;
  return {
    status: 'playing', startedAt: now, pausedMs: 0, pausedAt: null, rope: 0, winner: null,
    score: { A: 0, B: 0 },
    turn: { A: game.order.A[0], B: game.order.B[0] },
    cur: { A: curFrom(makeQ('A', 0), 0), B: curFrom(makeQ('B', 0), 0) },
    last: { A: null, B: null },
  };
}

// sub = {uid, team, qn, text, at}. null means the sub does not count.
export function applySub(game, sub, answerFor, now, makeQ) {
  const { team, qn, uid } = sub;
  if (game.status !== 'playing' || !TEAMS.includes(team)) return null;
  // Time is up. 'now', not sub.at: startedAt is on the host's clock, sub.at on the server's.
  if (winner(game, now)) return null;
  if (qn !== game.cur[team].qn || uid !== game.turn[team]) return null;

  const at = ms(sub.at) ?? now;
  const last = game.last[team];
  // Also drops a wrong sub that is applied a second time (at - last.at is then 0 or less).
  if (last && !last.ok && at - ms(last.at) < LOCK_MS) return null;

  const ok = isCorrect(sub.text, answerFor(team, qn));
  const patch = { last: { ...game.last, [team]: { qn, ok, at } } };
  if (!ok) return patch;

  patch.rope = game.rope + (team === 'A' ? 1 : -1);
  patch.score = { ...game.score, [team]: game.score[team] + 1 };
  patch.turn = { ...game.turn, [team]: nextUid(game.order[team], uid) };
  patch.cur = { ...game.cur, [team]: curFrom(makeQ(team, qn + 1), qn + 1) };
  if (Math.abs(patch.rope) >= game.margin) {
    patch.status = 'over';
    patch.winner = leader(patch.rope);
  }
  return patch;
}

// Late joiners (and anyone else) go to the end of their team's order.
export function addPlayer(game, uid, team = assignTeam(game.order)) {
  if (TEAMS.some((t) => game.order[t].includes(uid))) return null;
  const patch = { order: { ...game.order, [team]: [...game.order[team], uid] } };
  // A team that lost all its players mid-game gets its turn back.
  if (['playing', 'paused'].includes(game.status) && !game.turn[team]) {
    patch.turn = { ...game.turn, [team]: uid };
  }
  return patch;
}

export function removePlayer(game, uid) {
  const team = TEAMS.find((t) => game.order[t].includes(uid));
  if (!team) return null;
  const rest = game.order[team].filter((id) => id !== uid);
  const order = { ...game.order, [team]: rest };
  if (game.turn?.[team] !== uid) return { order };
  const next = rest.length ? nextUid(game.order[team], uid) : null;
  return { order, ...passTurn(game, team, next) };
}

export function skipTurn(game, team) {
  if (!['playing', 'paused'].includes(game.status) || !game.order[team].length) return null;
  return passTurn(game, team, nextUid(game.order[team], game.turn[team]));
}

export function pause(game, now) {
  return game.status === 'playing' ? { status: 'paused', pausedAt: now } : null;
}

export function resume(game, now) {
  if (game.status !== 'paused') return null;
  return { status: 'playing', pausedMs: game.pausedMs + now - ms(game.pausedAt), pausedAt: null };
}

// Playing time so far, without pauses.
export function elapsedMs(game, now) {
  const start = ms(game.startedAt);
  if (start === null) return 0;
  return (ms(game.pausedAt) ?? now) - start - (game.pausedMs || 0);
}

// 'A' | 'B' | 'tie' once the rope is at an end or the time is up, else null.
export function winner(game, now) {
  if (game.status === 'lobby') return null;
  const done = Math.abs(game.rope) >= game.margin || elapsedMs(game, now) >= game.limitSec * 1000;
  return done ? leader(game.rope) : null;
}

function leader(rope) {
  if (rope === 0) return 'tie';
  return rope > 0 ? 'A' : 'B';
}

// The player after uid, wrapping around; the first player if uid is not in the list.
function nextUid(order, uid) {
  return order[(order.indexOf(uid) + 1) % order.length];
}

// Same question, new player, who must not inherit the last player's "wrong" or lock.
function passTurn(game, team, uid) {
  return { turn: { ...game.turn, [team]: uid }, last: { ...game.last, [team]: null } };
}
