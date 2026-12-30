// Firestore rules. Run with: npm run test:rules (starts the emulator).
import { test, before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, collection, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';

let env;
const T = '9Uk1l8bPqTWGGXX8so8V4B1b50m1'; // the teacher's uid, as in firestore.rules
const teacher = uid => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'google.com' } }).firestore();
const student = uid => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const nobody = () => env.unauthenticatedContext().firestore();

// One fixed expiry: players and subs must carry the same one as their game.
const expireAt = Timestamp.fromMillis(Date.now() + 24 * 3600e3);
const later = Timestamp.fromMillis(expireAt.toMillis() + 1000);
const game = (over = {}) => ({ host: T, status: 'playing', seed: 7, rope: 0, turn: { A: 'S1', B: 'S2' }, expireAt, ...over });
const player = (over = {}) => ({ nick: 'Seat 4', team: 'A', at: serverTimestamp(), expireAt, ...over });
const sub = (over = {}) => ({ uid: 'S1', team: 'A', qn: 0, text: '1.5', at: serverTimestamp(), expireAt, ...over });
const without = (o, k) => { const c = { ...o }; delete c[k]; return c };

// Writes test data while the rules are switched off.
const seed = (path, data) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), path), data));
const setUp = async (over) => {
  await seed('games/ABCD', game(over));
  await seed('games/ABCD/players/S1', player());
  await seed('games/ABCD/players/S2', player({ team: 'B' }));
  await seed('games/ABCD/players/S3', player());
};

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-tug', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(() => env?.cleanup());
beforeEach(() => env.clearFirestore());

test('teacher (google) can create game with host == own uid', async () => {
  await assertSucceeds(setDoc(doc(teacher(T), 'games/ABCD'), game({ status: 'lobby' })));
  await assertFails(setDoc(doc(teacher(T), 'games/BCDE'), game({ host: 'someone' })));
  await assertFails(setDoc(doc(teacher(T), 'games/abcd'), game()));
  await assertFails(setDoc(doc(teacher(T), 'games/ABIO'), game()));
});

test('anonymous user cannot create game', async () => {
  await assertFails(setDoc(doc(student('S1'), 'games/ABCD'), game({ host: 'S1' })));
  await assertFails(setDoc(doc(nobody(), 'games/ABCD'), game()));
});

test('another Google account and an anonymous user cannot create a game', async () => {
  await assertFails(setDoc(doc(teacher('T2'), 'games/ABCD'), game({ host: 'T2', status: 'lobby' })));
  await assertFails(setDoc(doc(student('S1'), 'games/ABCD'), game({ host: 'S1', status: 'lobby' })));
  await assertFails(setDoc(doc(student(T), 'games/ABCD'), game({ status: 'lobby' }))); // right uid, not Google
});

test('only the host can change a game, and only the teacher account can be a host', async () => {
  await setUp({ host: 'T2' });
  await seed('games/ABCD/subs/x', sub());
  for (const db of [teacher(T), teacher('T2')]) { // not the host; the host but not the teacher
    await assertFails(updateDoc(doc(db, 'games/ABCD'), { rope: 5 }));
    await assertFails(deleteDoc(doc(db, 'games/ABCD')));
    await assertFails(deleteDoc(doc(db, 'games/ABCD/players/S1')));
    await assertFails(getDoc(doc(db, 'games/ABCD/subs/x')));
  }
});

test('other Google account cannot update game', async () => {
  await setUp();
  await assertFails(updateDoc(doc(teacher('T2'), 'games/ABCD'), { rope: 5 }));
  await assertFails(setDoc(doc(teacher('T2'), 'games/ABCD'), game({ host: 'T2' })));
  await assertFails(deleteDoc(doc(teacher('T2'), 'games/ABCD')));
  await assertFails(updateDoc(doc(teacher(T), 'games/ABCD'), { host: 'T2' }));
  await assertSucceeds(updateDoc(doc(teacher(T), 'games/ABCD'), { rope: 1 }));
  await assertSucceeds(deleteDoc(doc(teacher(T), 'games/ABCD')));
});

test("student can create own player doc only while status == 'lobby' or 'playing'; nick length 1..24", async () => {
  const mine = (uid, data) => setDoc(doc(student(uid), `games/ABCD/players/${uid}`), data);
  await assertFails(mine('N0', player())); // no game
  for (const [status, ok] of [['lobby', true], ['playing', true], ['paused', false], ['over', false]]) {
    await seed('games/ABCD', game({ status }));
    await (ok ? assertSucceeds : assertFails)(mine('new_' + status, player()));
  }
  await seed('games/ABCD', game({ status: 'lobby' }));
  await assertSucceeds(mine('N1', player({ nick: '123456789012345678901234' })));
  await assertFails(mine('N2', player({ nick: '1234567890123456789012345' })));
  await assertFails(mine('N3', player({ nick: '' })));
  await assertFails(mine('N4', player({ nick: 7 })));
  await assertFails(mine('N5', player({ team: 'C' })));
  await assertFails(mine('N6', player({ realName: 'x' })));
  await assertFails(mine('N7', without(player(), 'team')));
  await assertFails(updateDoc(doc(student('N1'), 'games/ABCD/players/N1'), { team: 'B' }));
  await assertFails(deleteDoc(doc(student('N1'), 'games/ABCD/players/N1')));
  await assertSucceeds(updateDoc(doc(teacher(T), 'games/ABCD/players/N1'), { team: 'B' }));
  await assertFails(updateDoc(doc(teacher('T2'), 'games/ABCD/players/N1'), { team: 'A' }));
  await assertFails(deleteDoc(doc(teacher('T2'), 'games/ABCD/players/N1')));
  await assertSucceeds(deleteDoc(doc(teacher(T), 'games/ABCD/players/N1')));
});

test('student cannot create player doc for another uid', async () => {
  await seed('games/ABCD', game({ status: 'lobby' }));
  await assertFails(setDoc(doc(student('S1'), 'games/ABCD/players/S9'), player()));
  await assertFails(setDoc(doc(nobody(), 'games/ABCD/players/S9'), player()));
});

test("student can create sub only when game.turn[team] == own uid and status == 'playing'", async () => {
  const send = (uid, data) => addDoc(collection(student(uid), 'games/ABCD/subs'), data);
  await setUp();
  await assertSucceeds(send('S1', sub()));
  await assertSucceeds(send('S2', sub({ uid: 'S2', team: 'B' })));
  await assertFails(send('S3', sub({ uid: 'S3' })));          // teammate, not their turn
  await assertFails(send('S1', sub({ team: 'B' })));          // not own team
  await assertFails(send('S2', sub()));                       // someone else's uid
  await assertFails(send('S1', sub({ seen: true })));         // only the host marks seen
  await assertFails(send('S1', sub({ text: 'x'.repeat(41) })));
  await assertFails(send('S1', sub({ text: 5 })));
  await seed('games/ABCD/players/S1', player({ team: 'B' })); // moved to B, but turn.A is stale
  await assertFails(send('S1', sub()));
  for (const status of ['lobby', 'paused', 'over']) {
    await setUp({ status });
    await assertFails(send('S1', sub()));
  }
});

test('student cannot update or delete subs or game', async () => {
  await setUp();
  await seed('games/ABCD/subs/x', sub());
  const s = student('S1');
  await assertFails(updateDoc(doc(s, 'games/ABCD/subs/x'), { text: '2' }));
  await assertFails(updateDoc(doc(s, 'games/ABCD/subs/x'), { seen: true }));
  await assertFails(deleteDoc(doc(s, 'games/ABCD/subs/x')));
  await assertFails(updateDoc(doc(s, 'games/ABCD'), { rope: 5 }));
  await assertFails(updateDoc(doc(s, 'games/ABCD'), { cur: { A: { text: '<img>' } } }));
  await assertFails(deleteDoc(doc(s, 'games/ABCD')));
});

test('host can set seen on a sub; host cannot change other sub fields', async () => {
  await setUp();
  await seed('games/ABCD/subs/x', sub());
  const h = teacher(T), x = () => doc(h, 'games/ABCD/subs/x');
  await assertFails(updateDoc(x(), { text: '2' }));
  await assertFails(updateDoc(x(), { seen: true, qn: 1 }));
  await assertFails(updateDoc(x(), { seen: false }));
  await assertFails(updateDoc(doc(teacher('T2'), 'games/ABCD/subs/x'), { seen: true }));
  // The host's real write: apply the sub and mark it in one transaction.
  await assertSucceeds(runTransaction(h, async t => {
    await t.get(x());
    t.update(doc(h, 'games/ABCD'), { rope: 1 });
    t.update(x(), { seen: true });
  }));
});

test('anyone signed in can read game and players; only host can read subs', async () => {
  await setUp();
  await seed('games/ABCD/subs/x', sub());
  for (const db of [student('S9'), teacher('T2')]) {
    await assertSucceeds(getDoc(doc(db, 'games/ABCD')));
    await assertSucceeds(getDoc(doc(db, 'games/ABCD/players/S1')));
    await assertSucceeds(getDocs(collection(db, 'games/ABCD/players')));
    await assertFails(getDocs(collection(db, 'games'))); // no browsing other games
    await assertFails(getDoc(doc(db, 'games/ABCD/subs/x')));
    await assertFails(getDocs(collection(db, 'games/ABCD/subs')));
  }
  await assertFails(getDoc(doc(nobody(), 'games/ABCD')));
  await assertFails(getDocs(collection(nobody(), 'games/ABCD/players')));
  const h = teacher(T);
  await assertSucceeds(getDocs(collection(h, 'games/ABCD/subs')));
  await assertSucceeds(deleteDoc(doc(h, 'games/ABCD/subs/x'))); // "Finish" cleans up
});

test('user can write pings/{own uid} only', async () => {
  await assertSucceeds(setDoc(doc(student('S1'), 'pings/S1'), { at: serverTimestamp() }));
  await assertSucceeds(getDoc(doc(student('S1'), 'pings/S1')));
  await assertSucceeds(setDoc(doc(teacher(T), `pings/${T}`), { at: 1 }));
  await assertFails(setDoc(doc(student('S1'), 'pings/S2'), { at: 1 }));
  await assertFails(getDoc(doc(student('S2'), 'pings/S1')));
  await assertFails(setDoc(doc(student('S1'), 'pings/S1'), { at: 1, junk: 'x' }));
  await assertFails(setDoc(doc(nobody(), 'pings/S1'), { at: 1 }));
});

test('game, player and sub creates need expireAt; player and sub must match the game', async () => {
  const g = doc(teacher(T), 'games/BCDE');
  await assertFails(setDoc(g, without(game(), 'expireAt')));
  await assertFails(setDoc(g, game({ expireAt: Date.now() })));
  await assertSucceeds(setDoc(g, game()));
  await setUp();
  const join = data => setDoc(doc(student('N1'), 'games/ABCD/players/N1'), data);
  const send = data => addDoc(collection(student('S1'), 'games/ABCD/subs'), data);
  for (const [create, make] of [[join, player], [send, sub]]) {
    await assertFails(create(without(make(), 'expireAt')));
    await assertFails(create(make({ expireAt: 'tomorrow' })));
    await assertFails(create(make({ expireAt: later })));
    await assertSucceeds(create(make()));
  }
});

test('player and sub at must be the server time; sub qn must be an integer', async () => {
  await setUp();
  const join = data => setDoc(doc(student('N1'), 'games/ABCD/players/N1'), data);
  const send = data => addDoc(collection(student('S1'), 'games/ABCD/subs'), data);
  await assertFails(join(player({ at: 1 })));
  await assertFails(join(player({ at: Timestamp.fromMillis(Date.now() - 60000) })));
  await assertFails(send(sub({ at: 1 })));
  await assertFails(send(sub({ at: Timestamp.fromMillis(Date.now() - 60000) })));
  await assertFails(send(sub({ qn: '0' })));
  await assertFails(send(sub({ qn: 0.5 })));
  await assertSucceeds(send(sub({ qn: 3 })));
  await assertSucceeds(join(player()));
});
