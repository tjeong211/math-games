// Teacher screen (tug/index.html): the referee. It makes the questions, keeps the answers in
// memory only, checks every submission and writes the game to Firestore. Drawing is in host-view.js.
import {
  initFirebase, signInTeacher, signInWithCredential, GoogleAuthProvider,
  doc, collection, query, where, orderBy, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot,
  runTransaction, writeBatch, serverTimestamp, Timestamp,
} from './fb.js';
import { canStart, startGame, applySub, addPlayer, removePlayer, skipTurn, pause, resume, winner } from './game.js';
import { UNITS_READY, makeDeck, makeQuestion, qSeed } from './gen/index.js';
import qrcode from '../vendor/qrcode.js';
import * as view from './host-view.js';

const { $, msg, other } = view;
const params = new URLSearchParams(location.search);
const EMU = location.hostname === 'localhost' || params.get('emu') === '1';
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O
const SAVED = 'tug-host-game'; // the open game's code, to resume after a reload
const DAY = 24 * 3600e3;
const TEAMS = ['A', 'B'];

let db, auth;
let code = null, game = null, players = {}, stops = [], finishing = false;
const setup = { unit: null, level: 'r', margin: 5, minutes: 10 };

// ---------- questions and answers (memory only, rebuilt from the seed) ----------
let qs = {};
function questions(g) {
  if (qs.seed !== g.seed || qs.unit !== g.unit || qs.level !== g.level) {
    qs = { seed: g.seed, unit: g.unit, level: g.level, deck: makeDeck(g.unit, g.level, g.seed), cache: new Map() };
  }
  const { deck, cache } = qs;
  const makeQ = (team, qn) => {
    const key = `${team}:${qn}`;
    if (!cache.has(key)) cache.set(key, makeQuestion(g.unit, g.level, deck[qn % deck.length], qSeed(g.seed, team, qn)));
    return cache.get(key);
  };
  return { deck, makeQ, answerFor: (team, qn) => makeQ(team, qn).answer };
}

const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1; // a positive 31-bit integer
const leader = (rope) => (rope > 0 ? 'A' : rope < 0 ? 'B' : 'tie');
const teamOf = (g, uid) => TEAMS.find((t) => g.order[t].includes(uid));
const gameRef = () => doc(db, 'games', code);
const playerRef = (uid) => doc(db, 'games', code, 'players', uid);
// A problem message stays until the next write that works.
let problem = false;
const warn = (text) => { problem = true; msg(text) };
const okAgain = () => { if (problem) { problem = false; msg('') } };
const report = (e) => { console.warn(e); warn(`Something went wrong: ${e.code || e.message}. Check the internet connection.`) };

// Read the game fresh, change it, write it, all in one transaction.
// fn(game, now, tx) -> patch | null (may be async; any tx.get must come before its tx writes).
async function mutate(fn) {
  const patch = await runTransaction(db, async (tx) => {
    const snap = await tx.get(gameRef());
    if (!snap.exists()) return null;
    const patch = await fn(snap.data(), Date.now(), tx);
    if (patch && Object.keys(patch).length) tx.update(gameRef(), patch);
    return patch;
  });
  okAgain();
  return patch;
}

// What every new round starts from.
const blank = () => ({
  status: 'lobby', rope: 0, score: { A: 0, B: 0 }, turn: { A: null, B: null }, cur: { A: null, B: null },
  last: { A: null, B: null }, winner: null, startedAt: null, pausedMs: 0, pausedAt: null,
});

// ---------- sign in ----------
async function boot() {
  window.teamColours();
  try {
    ({ db, auth } = initFirebase({ emulator: EMU }));
  } catch (e) {
    view.show('signin');
    $('bSignIn').hidden = true;
    msg(e.message === 'NO_CONFIG' ? 'Not set up yet: the Firebase settings are missing (tug/js/firebase-config.js).' : `Could not start: ${e.message}`);
    return;
  }
  await auth.authStateReady();
  if (auth.currentUser?.providerData.some((p) => p.providerId === 'google.com')) return signedIn();
  view.show('signin');
}

$('bSignIn').onclick = async () => {
  msg('');
  try {
    // Test-only sign-in (a fake Google account). It needs EMU and testSignIn=1, and EMU points the page at the
    // local emulator, which alone accepts this fake credential, so it can't be used on the real site.
    if (EMU && params.get('testSignIn') === '1') {
      await signInWithCredential(auth, GoogleAuthProvider.credential('{"sub":"teacher1","email":"t@example.com","email_verified":true}'));
    } else await signInTeacher();
    await signedIn();
  } catch (e) { report(e) }
};

async function signedIn() {
  cleanOldGames().catch(console.warn); // in the background
  const saved = localStorage.getItem(SAVED);
  if (saved) {
    try {
      const snap = await getDoc(doc(db, 'games', saved));
      if (snap.exists() && snap.data().host === auth.currentUser.uid && !expired(snap.data())) return openGame(saved);
    } catch (e) { console.warn(e) }
    localStorage.removeItem(SAVED);
  }
  showSetup();
}

// ---------- old games ----------
const expired = (g) => g.expireAt?.toMillis() < Date.now();

// The free plan has no automatic deletion (TTL), so day-old games are deleted here.
// expireAt is checked here, not in the query: that would need a composite index.
async function cleanOldGames() {
  const snap = await getDocs(query(collection(db, 'games'), where('host', '==', auth.currentUser.uid)));
  for (const d of snap.docs) {
    if (expired(d.data())) await deleteGame(d.id).catch(console.warn); // tried again at the next sign-in
  }
}

// ---------- set up ----------
function showSetup() {
  const ready = UNITS.filter((u) => UNITS_READY[u.n]);
  if (setup.unit === null) setup.unit = ready.at(-1)?.n ?? null;
  view.renderSetup(setup, UNITS, UNITS_READY);
  view.show('setup');
}
$('units').onclick = (e) => { const b = e.target.closest('.unit'); if (b && !b.disabled) { setup.unit = +b.dataset.u; showSetup() } };
$('levels').onclick = (e) => { const b = e.target.closest('.lvl'); if (b) { setup.level = b.dataset.l; showSetup() } };
$('times').onclick = (e) => { const b = e.target.closest('button'); if (b) { setup.minutes = +b.dataset.m; showSetup() } };
$('mDown').onclick = () => { setup.margin = Math.max(3, setup.margin - 1); showSetup() };
$('mUp').onclick = () => { setup.margin = Math.min(10, setup.margin + 1); showSetup() };

$('bCreate').onclick = async () => {
  $('bCreate').disabled = true;
  msg('');
  try { await createGame() } catch (e) { report(e) } finally { $('bCreate').disabled = false }
};

async function createGame() {
  const { unit, level, margin, minutes } = setup;
  const g = GAMES[`u${unit}${level === 'r' ? '' : level}`];
  for (let tries = 0; tries < 20; tries++) {
    const c = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');
    if ((await getDoc(doc(db, 'games', c))).exists()) continue;
    try {
      await setDoc(doc(db, 'games', c), {
        host: auth.currentUser.uid, unit, level, margin, limitSec: minutes * 60, seed: newSeed(),
        cats: g ? g.cats.map((cat) => cat.name) : [], order: { A: [], B: [] }, ...blank(),
        createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + DAY),
      });
    } catch (e) {
      // Another teacher may have taken the code just now; otherwise this account may not create games.
      if (e.code === 'permission-denied' && (await getDoc(doc(db, 'games', c))).exists()) continue;
      if (e.code === 'permission-denied') {
        console.warn(e);
        return warn('This Google account is not allowed to create games (permission denied).');
      }
      throw e;
    }
    return openGame(c);
  }
  throw new Error('no free game code');
}

// ---------- the open game ----------
function openGame(c) {
  code = c;
  finishing = false;
  localStorage.setItem(SAVED, c);
  const url = new URL('join.html', location.href);
  url.searchParams.set('g', c);
  if (EMU) url.searchParams.set('emu', '1');
  view.renderQr(qrcode, url.href);
  $('code').textContent = c;
  stops.push(
    onSnapshot(gameRef(), onGame, report),
    onSnapshot(collection(db, 'games', c, 'players'), (snap) => {
      players = {};
      snap.forEach((d) => { players[d.id] = d.data() });
      render();
      syncPlayers();
    }, report),
    onSnapshot(query(collection(db, 'games', c, 'subs'), orderBy('at')), onSubs, report),
  );
}

function closeGame() {
  stops.forEach((stop) => stop());
  stops = [];
  code = game = null;
  players = {};
  lastSubs = null;
  taken.clear();
  localStorage.removeItem(SAVED);
}

function onGame(snap) {
  if (!snap.exists()) {
    if (!finishing) { closeGame(); showSetup(); msg('That game is closed.') }
    return;
  }
  game = snap.data();
  render();
  syncPlayers();
}

function render() {
  if (!game) return;
  const ok = canStart(game);
  $('topSub').textContent = `Unit ${game.unit} · ${view.LEVELS[game.level]} · Game ${code}`;
  if (game.status === 'lobby') { view.renderLobby(game, players, ok); view.show('lobby') }
  else if (game.status === 'over') { view.renderEnd(game, ok); view.show('end') }
  else { view.renderPlay(game, players); view.renderClock(game, Date.now()); view.show('play') }
}

// ---------- players: the host decides the teams ----------
const adding = new Set();
function syncPlayers() {
  if (!game || finishing) return;
  for (const [uid, p] of Object.entries(players)) {
    if (adding.has(uid)) continue;
    const team = teamOf(game, uid);
    if (team && p.team === team) continue;
    adding.add(uid);
    // Snapshots can be out of date (a student just moved or removed), so decide on fresh reads.
    mutate(async (g, now, tx) => {
      const ps = await tx.get(playerRef(uid));
      if (!ps.exists()) return null; // just removed
      const t = teamOf(g, uid);
      if (t) {
        if (ps.data().team !== t) tx.update(playerRef(uid), { team: t }); // keep the doc equal to the order
        return null;
      }
      const patch = addPlayer(g, uid);
      if (patch) tx.update(playerRef(uid), { team: teamOf(patch, uid) });
      return patch;
    }).catch(report).finally(() => adding.delete(uid));
  }
}

function movePlayer(uid) {
  return mutate((g, now, tx) => {
    const from = teamOf(g, uid);
    if (!from) return null;
    const out = removePlayer(g, uid);
    const into = addPlayer({ ...g, ...out }, uid, other(from));
    tx.update(playerRef(uid), { team: other(from) });
    return { ...out, ...into };
  });
}

function dropPlayer(uid) {
  return mutate((g, now, tx) => {
    tx.delete(playerRef(uid));
    return removePlayer(g, uid);
  });
}

function reorder(team, ids) {
  return mutate((g) => {
    const now = g.order[team];
    const same = ids.length === now.length && ids.every((id) => now.includes(id));
    return same ? { order: { ...g.order, [team]: ids } } : null;
  });
}

for (const id of ['teamA', 'teamB', 'playA', 'playB']) {
  const ol = $(id);
  ol.addEventListener('click', (e) => {
    const b = e.target.closest('button'), uid = b?.closest('li')?.dataset.uid;
    if (!uid) return;
    (b.classList.contains('mv') ? movePlayer(uid) : dropPlayer(uid)).catch(report);
  });
  view.enableDrag(ol, (team, ids) => reorder(team, ids).catch(report));
}

// ---------- submissions ----------
// Each sub is checked once, in a transaction that also marks it seen, so a reload never counts it twice.
const taken = new Set();
let queue = Promise.resolve(), lastSubs = null, subFails = 0;
function onSubs(snap) {
  lastSubs = snap;
  for (const d of snap.docs) {
    if (d.data().seen === true || taken.has(d.id)) continue;
    taken.add(d.id);
    queue = queue.then(() => checkSub(d.ref)).then(() => {
      subFails = 0;
      okAgain();
    }, (e) => {
      taken.delete(d.id); // try again shortly
      console.warn(e);
      if (++subFails >= 2) warn('Answers are not getting through. Check the internet connection.');
      const snapNow = lastSubs;
      setTimeout(() => lastSubs === snapNow && code && onSubs(snapNow), 1000);
    });
  }
}

function checkSub(ref) {
  const gref = ref.parent.parent; // the sub's own game, even if the host has moved on
  return runTransaction(db, async (tx) => {
    const gs = await tx.get(gref), ss = await tx.get(ref);
    if (!gs.exists() || !ss.exists() || ss.data().seen === true) return;
    const g = gs.data(), { makeQ, answerFor } = questions(g);
    const patch = applySub(g, ss.data(), answerFor, Date.now(), makeQ);
    if (patch) tx.update(gref, patch);
    tx.update(ref, { seen: true });
  });
}

// ---------- play controls ----------
$('bStart').onclick = () => mutate((g, now) => {
  const { deck, makeQ } = questions(g);
  return startGame(g, deck, makeQ, now);
}).catch(report);

$('bPause').onclick = () => mutate((g, now) => pause(g, now) || resume(g, now)).catch(report);
$('bSkipA').onclick = () => mutate((g) => skipTurn(g, 'A')).catch(report);
$('bSkipB').onclick = () => mutate((g) => skipTurn(g, 'B')).catch(report);

// Tap twice, so a stray tap does not end or cancel a game.
function twoTap(id, again, action) {
  const b = $(id), label = b.textContent;
  let armed = null;
  const disarm = () => {
    clearTimeout(armed);
    armed = null;
    b.textContent = label;
    b.classList.remove('armed');
  };
  b.onclick = () => {
    if (armed) { disarm(); return action() }
    b.textContent = again;
    b.classList.add('armed');
    armed = setTimeout(disarm, 3000);
  };
}

twoTap('bEnd', 'Tap again to end', () => {
  mutate((g) => (['playing', 'paused'].includes(g.status) ? { status: 'over', winner: leader(g.rope) } : null)).catch(report);
});

// The clock. The host also ends the game when the time is up (a margin win comes from applySub).
let ending = false;
setInterval(() => {
  if (!game || !['playing', 'paused'].includes(game.status)) return;
  view.renderClock(game, Date.now());
  if (game.status !== 'playing' || ending || !winner(game, Date.now())) return;
  ending = true;
  mutate((g, now) => {
    const w = g.status === 'playing' && winner(g, now);
    return w ? { status: 'over', winner: w } : null;
  }).catch(report).finally(() => { ending = false });
}, 500);

// ---------- end ----------
async function deleteAll(id, name) {
  const snap = await getDocs(collection(db, 'games', id, name));
  for (let i = 0; i < snap.docs.length; i += 400) {
    const batch = writeBatch(db);
    snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

// Mark the game over first, so the rules refuse new students and answers while its data is deleted.
async function deleteGame(id) {
  const ref = doc(db, 'games', id);
  await updateDoc(ref, { status: 'over' });
  await deleteAll(id, 'subs');
  await deleteAll(id, 'players');
  await deleteDoc(ref);
}

$('bAgain').onclick = async () => {
  $('bAgain').disabled = true;
  try {
    await deleteAll(code, 'subs');
    const seed = newSeed();
    await mutate((g, now) => {
      if (g.status !== 'over') return null;
      const next = { ...g, seed }, { deck, makeQ } = questions(next);
      const patch = startGame(next, deck, makeQ, now);
      return patch ? { ...patch, seed } : { ...blank(), seed }; // a team is empty: back to the lobby
    });
  } catch (e) { report(e) } finally { $('bAgain').disabled = false }
};

// Delete the game's data and go back to set up. Used by Finish (end screen) and Cancel game (lobby).
async function finishGame(button) {
  button.disabled = true;
  finishing = true;
  try {
    stops.forEach((stop) => stop());
    stops = [];
    await deleteGame(code);
    closeGame();
    showSetup();
  } catch (e) {
    report(e);
    const c = code; // listen again, so the screen keeps working
    closeGame();
    openGame(c);
  } finally { button.disabled = false }
}
$('bFinish').onclick = () => finishGame($('bFinish'));
twoTap('bCancel', 'Tap again to cancel', () => finishGame($('bCancel')));

boot().catch(report);
