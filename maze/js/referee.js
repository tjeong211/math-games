// Math Maze referee: pure rules for the teacher screen (no Firebase, no UI). The student page never loads it.
//
// A player doc (mazes/{code}/players/{uid}) as the host writes it:
//   { key, at, expireAt,                      written by the student when joining
//     ok: true, nick, state (engine state), view (engine view(state)), events (last step's events),
//     ev (counts steps, 0 at join), right (last answer was right, null at join),
//     q: { qn, text, pic (JSON string or null) } | null, err: null,
//     hadBadge (the record already had this topic's badge before the game) }
// While not admitted: { key, at, expireAt, err: 'wrongId' | 'locked' | 'taken', tries }.
import { step, view, mazeOf, cellKind } from './engine.js';
import { gradeFor } from './records.js';
import { isCorrect } from '../../tug/js/answers.js';

export const MAX_TRIES = 5; // wrong IDs before only the teacher can let the student in

// Firestore cannot hold nested arrays, so the picture goes in as a JSON string.
const qDoc = (qn, q) => ({ qn, text: q.text, pic: q.pic ? JSON.stringify(q.pic) : null });

// FNV-1a over the text, mixed with a number: a positive 31-bit seed.
function hash(n, text) {
  let h = 0x811c9dc5 ^ (n >>> 0);
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 12)) >>> 0) >>> 1;
}
// Seeds come from the game seed and the student's key, so a reload or a new device gets the same ones.
export const playerSeed = (gameSeed, key) => hash(gameSeed, `p:${key}`);
export const qSeed = (gameSeed, key, qn) => hash(gameSeed, `q:${key}:${qn}`);

// What the host adds to an admitted player. makeQ(qn, level) -> { text, pic, answer }.
export function joinPatch({ nick, state, hadBadge = false }, makeQ) {
  return { ok: true, nick, state, view: view(state), events: [], ev: 0, right: null, q: qDoc(0, makeQ(0, state.level)), err: null, hadBadge };
}

// One answer. Returns { player, events } or null when the sub must be ignored (an old qn, so a
// reload never applies it twice; another name; a way that is closed).
// answerFor(qn, level) -> answer; the question was made at the level of the state it was asked in.
export function applySub(player, sub, answerFor, makeQ) {
  if (!player?.ok || !player.q || !player.state || sub.qn !== player.q.qn || sub.key !== player.key) return null;
  const right = isCorrect(sub.text, answerFor(player.q.qn, player.state.level));
  let out;
  try {
    out = step(player.state, { dir: sub.dir, right });
  } catch (e) {
    if (e instanceof RangeError) return null;
    throw e;
  }
  const { state, events } = out;
  const qn = player.q.qn + 1;
  const q = cellKind(mazeOf(state), state.cell) === 'intersection' ? qDoc(qn, makeQ(qn, state.level)) : null;
  return { player: { ...player, state, view: view(state), events, ev: (player.ev ?? 0) + 1, right, q }, events };
}

// auth: { uid, key, hash } from mazes/{code}/auth/{uid}. roster: the class's students { key, hash }.
// players: uid -> player doc. tries: wrong IDs so far for this name.
//   'wait'     the player doc has not arrived yet: check again later
//   'mismatch' the player doc names someone else: the host deletes it, so the student can pick again
//   'locked'   too many wrong IDs: only the teacher can approve
//   'wrongId'  the ID does not match the name
//   'taken'    right ID, but the name is already playing on another device: the teacher can move it
//   'ok'
export function joinCheck(auth, roster, players, tries = 0) {
  const student = roster.find((s) => s.key === auth.key);
  const player = players[auth.uid];
  if (!student) return 'wrongId';
  if (!player) return 'wait';
  if (player.key !== auth.key) return 'mismatch';
  if (player.ok) return 'ok';
  if (tries >= MAX_TRIES) return 'locked';
  if (auth.hash !== student.hash) return 'wrongId';
  if (Object.entries(players).some(([uid, p]) => uid !== auth.uid && p.ok && p.key === auth.key)) return 'taken';
  return 'ok';
}

// What the teacher can do about a waiting device (game.waiting[key] = w):
//   'move'     right ID, name playing elsewhere: Move here (the teacher deliberately moves the student)
//   'approve'  too many wrong IDs, name not playing: Approve lets this device in
//   'dismiss'  too many wrong IDs for a name that is already playing: only Dismiss, so a classmate
//              guessing IDs can never be handed the real student's game. A real move needs the right ID.
export function alertAction(key, w, players) {
  if (w.why === 'taken') return 'move';
  return Object.entries(players).some(([uid, p]) => uid !== w.uid && p.ok && p.key === key) ? 'dismiss' : 'approve';
}

// Firestore errors worth trying again (the network); anything else is a bug or a refusal.
const NETWORK = new Set(['unavailable', 'deadline-exceeded', 'aborted', 'cancelled']);
export const isNetwork = (e) => NETWORK.has(e?.code);

// One student's finished game, as records.js mergeGame wants it, plus the grade.
export function resultOf(player, { topicId, goal }, date) {
  const { right, tried, escaped, stars, best } = player.state.stats;
  return { topicId, date, right, tried, escaped, stars, level: player.state.level, best, goal, grade: gradeFor(right, goal) };
}

// Waits between tries after failures: base, 2 × base, 4 × base … up to cap. ok() starts again.
// gaveUp: limit failures in a row (never, without a limit).
export function backoff({ base = 1000, cap = 30000, limit = Infinity } = {}) {
  let fails = 0;
  return {
    get fails() { return fails },
    get gaveUp() { return fails >= limit },
    fail() { fails++; return Math.min(cap, base * 2 ** (fails - 1)) },
    ok() { fails = 0 },
  };
}
