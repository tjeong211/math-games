// Firestore rules for Math Maze. Run with: npm run test:rules (starts the emulator).
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, collection, query, where, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';

let env;
const T = '9Uk1l8bPqTWGGXX8so8V4B1b50m1'; // the teacher's uid, as in firestore.rules
const teacher = uid => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'google.com' } }).firestore();
const student = uid => env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore();
const nobody = () => env.unauthenticatedContext().firestore();
const others = () => [student('S1'), teacher('T2'), student(T), nobody()];

const expireAt = Timestamp.fromMillis(Date.now() + 24 * 3600e3);
const later = Timestamp.fromMillis(expireAt.toMillis() + 1000);
const names = [{ key: 'k1', name: 'Panda' }, { key: 'k2', name: 'Otter' }];
const game = (over = {}) => ({ host: T, status: 'playing', topicId: 'u1a', classId: 'c1', salt: 'salt', names, endsAt: expireAt, goal: 20, expireAt, ...over });
const player = (over = {}) => ({ key: 'k1', at: serverTimestamp(), expireAt, ...over });
const auth = (over = {}) => ({ key: 'k1', hash: 'a'.repeat(64), at: serverTimestamp(), expireAt, ...over });
const sub = (over = {}) => ({ uid: 'S1', key: 'k1', qn: 0, dir: 'U', text: '1.5', at: serverTimestamp(), expireAt, ...over });
const without = (o, k) => { const c = { ...o }; delete c[k]; return c };

const seed = (path, data) => env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), path), data));
const setUp = async (over) => {
  await seed('mazes/ABCD', game(over));
  await seed('mazes/ABCD/players/S1', player({ ok: true }));
  await seed('mazes/ABCD/players/S2', player({ key: 'k2' })); // not checked yet
};
const join = (uid, data) => setDoc(doc(student(uid), `mazes/ABCD/players/${uid}`), data);
const prove = (uid, data) => setDoc(doc(student(uid), `mazes/ABCD/auth/${uid}`), data);
const send = (uid, data) => addDoc(collection(student(uid), 'mazes/ABCD/subs'), data);

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-tug', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
after(() => env?.cleanup());
beforeEach(() => env.clearFirestore());

test('only the teacher can read, list and write rosters and records', async () => {
  for (const col of ['rosters', 'records']) {
    const path = `${col}/x1`;
    const h = teacher(T);
    await assertSucceeds(setDoc(doc(h, path), { name: 'Panda' }));
    await assertSucceeds(getDoc(doc(h, path)));
    await assertSucceeds(getDocs(collection(h, col)));
    await assertSucceeds(updateDoc(doc(h, path), { name: 'Otter' }));
    for (const db of others()) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(getDocs(collection(db, col)));
      await assertFails(setDoc(doc(db, `${col}/x2`), { name: 'Fox' }));
      await assertFails(updateDoc(doc(db, path), { name: 'Fox' }));
      await assertFails(deleteDoc(doc(db, path)));
    }
    await assertSucceeds(deleteDoc(doc(h, path)));
  }
});

test('only the teacher can create a maze, with a good code, own uid and expireAt', async () => {
  const h = teacher(T);
  await assertFails(setDoc(doc(h, 'mazes/abcd'), game()));
  await assertFails(setDoc(doc(h, 'mazes/ABIO'), game()));
  await assertFails(setDoc(doc(h, 'mazes/ABCD'), game({ host: 'T2' })));
  await assertFails(setDoc(doc(h, 'mazes/ABCD'), without(game(), 'expireAt')));
  await assertFails(setDoc(doc(teacher('T2'), 'mazes/ABCD'), game({ host: 'T2' })));
  await assertFails(setDoc(doc(student('S1'), 'mazes/ABCD'), game({ host: 'S1' })));
  await assertFails(setDoc(doc(nobody(), 'mazes/ABCD'), game()));
  await assertSucceeds(setDoc(doc(h, 'mazes/ABCD'), game({ status: 'lobby' })));
});

test('signed-in users get a maze; only the teacher host lists, updates or deletes it', async () => {
  await setUp();
  await assertSucceeds(getDoc(doc(student('S9'), 'mazes/ABCD')));
  await assertFails(getDoc(doc(nobody(), 'mazes/ABCD')));
  for (const db of others()) {
    await assertFails(getDocs(collection(db, 'mazes')));
    await assertFails(updateDoc(doc(db, 'mazes/ABCD'), { status: 'finished' }));
    await assertFails(deleteDoc(doc(db, 'mazes/ABCD')));
  }
  const h = teacher(T);
  await assertSucceeds(getDocs(query(collection(h, 'mazes'), where('host', '==', T))));
  await assertFails(updateDoc(doc(h, 'mazes/ABCD'), { host: 'T2' }));
  await assertSucceeds(updateDoc(doc(h, 'mazes/ABCD'), { status: 'finished' }));
  await assertSucceeds(deleteDoc(doc(h, 'mazes/ABCD')));
});

test('student creates only own player doc with key, at, expireAt, and a name from the list', async () => {
  await assertFails(join('S1', player())); // no maze
  for (const [status, ok] of [['lobby', true], ['playing', true], ['finished', false]]) {
    await seed('mazes/ABCD', game({ status }));
    await (ok ? assertSucceeds : assertFails)(join('new_' + status, player()));
  }
  await seed('mazes/ABCD', game({ status: 'lobby' }));
  await assertFails(join('N1', player({ key: 'nope' })));
  await assertFails(join('N1', player({ key: 1 })));
  await assertFails(join('N1', without(player(), 'key')));
  await assertFails(join('N1', player({ ok: true })));
  await assertFails(join('N1', player({ state: {} })));
  await assertFails(join('N1', player({ nick: 'Panda' })));
  await assertFails(join('N1', player({ at: Timestamp.fromMillis(Date.now() - 60000) })));
  await assertFails(join('N1', player({ expireAt: later })));
  await assertFails(setDoc(doc(student('N1'), 'mazes/ABCD/players/N9'), player()));
  await assertFails(setDoc(doc(nobody(), 'mazes/ABCD/players/N1'), player()));
  await assertSucceeds(join('N1', player({ key: 'k2' })));
});

test('every name of a 50 student class can join', async () => {
  const many = Array.from({ length: 50 }, (_, i) => ({ key: 'key' + i, name: 'Panda ' + i }));
  await seed('mazes/ABCD', game({ names: many }));
  for (const i of [0, 9, 10, 37, 49]) {
    await assertSucceeds(join('N' + i, player({ key: 'key' + i })));
    await assertSucceeds(prove('N' + i, auth({ key: 'key' + i })));
  }
  await assertFails(join('N50', player({ key: 'key50' })));
});

test('student cannot set ok or state; only the host updates or deletes players', async () => {
  await setUp();
  for (const patch of [{ ok: true }, { state: {} }, { q: { qn: 0 } }, { key: 'k1' }]) {
    await assertFails(updateDoc(doc(student('S2'), 'mazes/ABCD/players/S2'), patch));
  }
  await assertFails(deleteDoc(doc(student('S2'), 'mazes/ABCD/players/S2')));
  await assertFails(updateDoc(doc(teacher('T2'), 'mazes/ABCD/players/S2'), { ok: true }));
  const h = teacher(T);
  await assertSucceeds(updateDoc(doc(h, 'mazes/ABCD/players/S2'), { ok: true, nick: 'Otter', state: { level: 1 }, q: { qn: 0, text: '1+1', pic: null } }));
  await assertSucceeds(getDoc(doc(h, 'mazes/ABCD/players/S2')));
  await assertSucceeds(getDocs(collection(h, 'mazes/ABCD/players')));
  await assertSucceeds(deleteDoc(doc(h, 'mazes/ABCD/players/S2')));
});

test('a student reads only their own player doc; only the host reads the others or lists them', async () => {
  await setUp();
  await assertSucceeds(getDoc(doc(student('S1'), 'mazes/ABCD/players/S1')));
  await assertSucceeds(getDoc(doc(student('S2'), 'mazes/ABCD/players/S2')));
  await assertSucceeds(getDoc(doc(student('S9'), 'mazes/ABCD/players/S9')), 'own doc that does not exist yet');
  await assertFails(getDoc(doc(student('S1'), 'mazes/ABCD/players/S2')));
  await assertFails(getDoc(doc(student('S9'), 'mazes/ABCD/players/S1')));
  for (const db of others()) await assertFails(getDocs(collection(db, 'mazes/ABCD/players')));
  await assertFails(getDocs(collection(student('S1'), 'mazes/ABCD/players')));
  await assertFails(getDoc(doc(teacher('T2'), 'mazes/ABCD/players/S1')));
  await assertFails(getDoc(doc(nobody(), 'mazes/ABCD/players/S1')));
  const h = teacher(T);
  await assertSucceeds(getDoc(doc(h, 'mazes/ABCD/players/S1')));
  assert.equal((await getDocs(collection(h, 'mazes/ABCD/players'))).size, 2);
});

test('student creates own auth doc; only the host reads or deletes it', async () => {
  await setUp({ status: 'lobby' });
  await assertFails(prove('S1', auth({ hash: 5 })));
  await assertFails(prove('S1', auth({ hash: 'a'.repeat(65) })));
  for (const hash of ['a'.repeat(63), 'A'.repeat(64), 'g'.repeat(64), ' '.repeat(64), '', 'a'.repeat(63) + '\n', '0123456789abcdef'.repeat(3)]) {
    await assertFails(prove('S1', auth({ hash })), `hash ${JSON.stringify(hash)}`);
  }
  await assertSucceeds(prove('S9', auth({ hash: '0123456789abcdef'.repeat(4) })));
  await env.withSecurityRulesDisabled((c) => deleteDoc(doc(c.firestore(), 'mazes/ABCD/auth/S9')));
  await assertFails(prove('S1', auth({ id: '000123' }))); // the plain ID is never sent
  await assertFails(prove('S1', auth({ key: 'nope' })));
  await assertFails(prove('S1', without(auth(), 'hash')));
  await assertFails(prove('S1', auth({ at: 1 })));
  await assertFails(prove('S1', auth({ expireAt: later })));
  await assertFails(setDoc(doc(student('S1'), 'mazes/ABCD/auth/S2'), auth()));
  await assertSucceeds(prove('S1', auth()));
  for (const db of others()) {
    await assertFails(getDoc(doc(db, 'mazes/ABCD/auth/S1')));
    await assertFails(getDocs(collection(db, 'mazes/ABCD/auth')));
    await assertFails(updateDoc(doc(db, 'mazes/ABCD/auth/S1'), { hash: 'b' }));
    await assertFails(deleteDoc(doc(db, 'mazes/ABCD/auth/S1')));
  }
  const h = teacher(T);
  await assertSucceeds(getDocs(collection(h, 'mazes/ABCD/auth')));
  await assertSucceeds(deleteDoc(doc(h, 'mazes/ABCD/auth/S1')));
  await assertSucceeds(prove('S1', auth())); // another try after the host cleared it
  await seed('mazes/ABCD', game({ status: 'finished' }));
  await assertFails(prove('S2', auth({ key: 'k2' })));
});

test('sub needs ok, status playing, a good direction and the own name', async () => {
  await assertFails(send('S1', sub())); // no maze
  await setUp();
  for (const dir of ['U', 'R', 'D', 'L']) await assertSucceeds(send('S1', sub({ dir })));
  await assertFails(send('S2', sub({ uid: 'S2', key: 'k2' })));   // not ok yet
  await assertFails(send('S3', sub({ uid: 'S3' })));              // no player doc
  await assertFails(send('S3', sub()));                           // someone else's uid
  await assertFails(send('S1', sub({ key: 'k2' })));              // someone else's name
  for (const bad of [{ dir: 'N' }, { dir: 'u' }, { dir: 1 }, { qn: '0' }, { qn: 0.5 },
    { text: 5 }, { text: 'x'.repeat(41) }, { right: true }, { at: 1 }, { expireAt: later }]) {
    await assertFails(send('S1', sub(bad)));
  }
  for (const k of Object.keys(sub())) await assertFails(send('S1', without(sub(), k)));
  await seed('mazes/ABCD/players/S2', player({ key: 'k2', ok: false }));
  await assertFails(send('S2', sub({ uid: 'S2', key: 'k2' })));
  for (const status of ['lobby', 'finished']) {
    await setUp({ status });
    await assertFails(send('S1', sub()));
  }
});

test('only the host reads or deletes subs; nobody changes them', async () => {
  await setUp();
  await seed('mazes/ABCD/subs/x', sub());
  for (const db of others()) { // S1 is the sender: not even they can read it back
    await assertFails(getDoc(doc(db, 'mazes/ABCD/subs/x')));
    await assertFails(getDocs(collection(db, 'mazes/ABCD/subs')));
    await assertFails(updateDoc(doc(db, 'mazes/ABCD/subs/x'), { text: '2' }));
    await assertFails(deleteDoc(doc(db, 'mazes/ABCD/subs/x')));
  }
  const h = teacher(T);
  await assertSucceeds(getDocs(collection(h, 'mazes/ABCD/subs')));
  await assertFails(updateDoc(doc(h, 'mazes/ABCD/subs/x'), { text: '2' }));
  await assertSucceeds(deleteDoc(doc(h, 'mazes/ABCD/subs/x')));
});
