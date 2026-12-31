// Math Maze game on the teacher screen: set up (#setup), then the open game (#game): lobby, board, end.
// The teacher page is the referee. It makes the questions, keeps the answers in memory only (made again
// from the seed after a reload), checks student IDs and answers, and writes each player's state.
//
// mazes/{code}: { host, status: 'lobby' | 'playing' | 'finished', topicId, classId, className, salt,
//   names: [{ key, name }], goal, minutes, seed, endsAt (null until Start), tries: { key: wrong IDs },
//   waiting: { key: { uid, why: 'locked' | 'taken' } | null }, saved, createdAt, expireAt }
// Each student's answers and ID checks go one at a time (a chain per student key); different students
// are handled at the same time, so a class that answers together is not queued behind one connection.
// Player docs: see referee.js. Students create auth/{uid} { key, hash } to be checked; the host deletes
// it after every check (so they can try again) and writes the result on players/{uid} (err, chk).
import {
  doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, onSnapshot, runTransaction, writeBatch,
  serverTimestamp, Timestamp, query, where,
} from '../../tug/js/fb.js';
import qrcode from '../../tug/vendor/qrcode.js';
import { newPlayer } from './engine.js';
import { TOPICS, topicLabel, pickQuestion } from './topics.js';
import { mergeGame, MAX_CLASS } from './records.js';
import { applySub, joinCheck, joinPatch, playerSeed, qSeed, resultOf, backoff, alertAction, isNetwork, MAX_TRIES } from './referee.js';
import { $, el, msg, report, twoTap, isQuota, QUOTA_MSG } from './ui.js';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O
const SAVED = 'maze-host-game'; // the open game's code, to come back to it after a reload
const SETUP = 'maze-setup'; // the last topic, class, time and goal (no student data)
const DAY = 24 * 3600e3;
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` };

export function initGame({ db, auth, show, emu }) {
  const setup = { topicId: null, classId: null, minutes: 40, goal: 20, ...JSON.parse(localStorage.getItem(SETUP) || '{}') };
  let classes = [];
  let code = null, game = null, roster = [], players = {}, auths = {}, stops = [];
  let finishing = false, lastEnd = null, subsOn = false;

  const mazeRef = (c = code) => doc(db, 'mazes', c);
  const sub = (name, c = code) => collection(db, 'mazes', c, name);
  const pRef = (uid) => doc(db, 'mazes', code, 'players', uid);
  const aRef = (uid) => doc(db, 'mazes', code, 'auth', uid);
  const nameOf = (key) => game?.names.find((n) => n.key === key)?.name ?? '?';

  // ---------- Firebase use (free plan: 20,000 writes and 20,000 deletes a day) ----------
  // Counted for the open game: the teacher screen's own writes and deletes, plus the student writes it
  // sees arrive (joins, ID checks, answers). Kept in this browser (COST + code) so a reload keeps counting.
  // Shown on the end screen.
  const COST = 'mazeCost:';
  let cost = { writes: 0, deletes: 0 }, costTimer = null;
  const saveCost = () => { if (code) try { localStorage.setItem(COST + code, JSON.stringify(cost)) } catch {} };
  const loadCost = (c) => {
    try { const v = JSON.parse(localStorage.getItem(COST + c)); if (v && v.writes >= 0 && v.deletes >= 0) return v } catch {}
    return { writes: 0, deletes: 0 };
  };
  addEventListener('pagehide', saveCost);
  const batchOf = () => {
    const b = writeBatch(db);
    let w = 0, d = 0;
    return {
      set(...a) { w++; b.set(...a); return this },
      update(...a) { w++; b.update(...a); return this },
      delete(...a) { d++; b.delete(...a); return this },
      async commit() { await b.commit(); cost.writes += w; cost.deletes += d },
    };
  };
  const upd = async (ref, data) => { await updateDoc(ref, data); cost.writes++ };
  const del = async (ref) => { await deleteDoc(ref); cost.deletes++ };

  // Today's free limit is used up: say so once, and stop trying again (it cannot work until tomorrow).
  let outOfQuota = false;
  function quotaHit(e) {
    if (!isQuota(e)) return false;
    console.warn(e);
    outOfQuota = true;
    msg(QUOTA_MSG);
    return true;
  }

  // ---------- questions (memory only) ----------
  const qCache = new Map();
  const makeQ = (key) => (qn, level) => {
    const id = `${code}:${key}:${qn}:${level}`;
    if (!qCache.has(id)) qCache.set(id, pickQuestion(game.topicId, level, qSeed(game.seed, key, qn)));
    return qCache.get(id);
  };
  const answerFor = (key) => (qn, level) => makeQ(key)(qn, level).answer;
  // Emulator only: lets the tests read the answer a player is looking at.
  if (emu) window.__mazeTest = { answer: (uid) => { const p = players[uid]; return p?.q ? makeQ(p.key)(p.q.qn, p.state.level).answer.show : null }, cost: () => ({ ...cost }) };

  // ---------- set up ----------
  async function showSetup() {
    if (code) { location.hash = 'game'; return }
    classes = (await getDocs(collection(db, 'rosters'))).docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!classes.some((c) => c.id === setup.classId)) setup.classId = classes.find((c) => c.students.length)?.id ?? null;
    if (!TOPICS.some((t) => t.id === setup.topicId)) setup.topicId = null;
    renderSetup();
    show('setup', 'New game');
  }

  function renderSetup() {
    const units = [...new Set(TOPICS.map((t) => t.unit))];
    $('topics').replaceChildren(...units.map((u) => el('div', { className: 'unitcol' },
      el('h3', {}, `Unit ${u}`),
      ...TOPICS.filter((t) => t.unit === u).map((t) => {
        const b = el('button', { type: 'button', className: 'topic' }, t.name);
        b.dataset.t = t.id;
        b.setAttribute('aria-pressed', String(t.id === setup.topicId));
        return b;
      }))));
    $('classPick').replaceChildren(...classes.map((c) => {
      const b = el('button', { type: 'button', disabled: !c.students.length }, c.name,
        el('small', {}, c.students.length === 1 ? '1 student' : `${c.students.length} students`));
      b.dataset.c = c.id;
      b.setAttribute('aria-pressed', String(c.id === setup.classId));
      return b;
    }));
    if (!classes.length) $('classPick').replaceChildren(el('p', { className: 'hint' }, 'No classes yet. ', el('a', { href: '#classes' }, 'Add a class'), ' with its students first.'));
    $('tVal').textContent = setup.minutes;
    $('gVal').textContent = setup.goal;
    $('tDown').disabled = setup.minutes <= 35;
    $('tUp').disabled = setup.minutes >= 45;
    $('gDown').disabled = setup.goal <= 5;
    $('gUp').disabled = setup.goal >= 60;
    $('bCreate').disabled = !setup.topicId || !setup.classId;
    localStorage.setItem(SETUP, JSON.stringify(setup));
  }

  $('topics').onclick = (e) => { const b = e.target.closest('.topic'); if (b) { setup.topicId = b.dataset.t; renderSetup() } };
  $('classPick').onclick = (e) => { const b = e.target.closest('button'); if (b && !b.disabled) { setup.classId = b.dataset.c; renderSetup() } };
  const nudge = (k, d, lo, hi) => () => { setup[k] = Math.min(hi, Math.max(lo, setup[k] + d)); renderSetup() };
  $('tDown').onclick = nudge('minutes', -1, 35, 45);
  $('tUp').onclick = nudge('minutes', 1, 35, 45);
  $('gDown').onclick = nudge('goal', -1, 5, 60);
  $('gUp').onclick = nudge('goal', 1, 5, 60);

  $('bCreate').onclick = async () => {
    $('bCreate').disabled = true;
    msg('');
    try { await createGame() } catch (e) { report(e) } finally { $('bCreate').disabled = false }
  };

  async function createGame() {
    const klass = (await getDoc(doc(db, 'rosters', setup.classId))).data();
    if (!klass?.students.length) return msg('That class has no students. Add them under Classes.');
    if (klass.students.length > MAX_CLASS) return msg(`A game can have at most ${MAX_CLASS} students.`);
    for (let tries = 0; tries < 20; tries++) {
      const c = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTERS[n % LETTERS.length]).join('');
      if ((await getDoc(mazeRef(c))).exists()) continue;
      await setDoc(mazeRef(c), {
        host: auth.currentUser.uid, status: 'lobby', topicId: setup.topicId, classId: setup.classId, className: klass.name,
        salt: klass.salt, names: klass.students.map(({ key, name }) => ({ key, name })), goal: setup.goal, minutes: setup.minutes,
        seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1, endsAt: null, tries: {}, waiting: {}, saved: false,
        createdAt: serverTimestamp(), expireAt: Timestamp.fromMillis(Date.now() + DAY),
      });
      await openGame(c);
      location.hash = 'game';
      return;
    }
    throw new Error('no free game code');
  }

  // ---------- the open game ----------
  async function openGame(c) {
    closeGame();
    const g = (await getDoc(mazeRef(c))).data();
    roster = (await getDoc(doc(db, 'rosters', g.classId))).data()?.students ?? [];
    code = c;
    cost = loadCost(c);
    clearInterval(costTimer);
    costTimer = setInterval(saveCost, 5000);
    outOfQuota = false;
    game = g;
    finishing = false;
    subsOn = false;
    lastEnd = null;
    localStorage.setItem(SAVED, c);
    const url = new URL('join.html', location.href);
    url.searchParams.set('g', c);
    if (emu) url.searchParams.set('emu', '1');
    const qr = qrcode(0, 'M');
    qr.addData(url.href);
    qr.make();
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true, alt: 'QR code to join the game' });
    // Shown without the query (the QR has it), broken after the host so each part stays whole.
    $('link').replaceChildren(el('span', {}, url.host), el('span', {}, url.pathname));
    $('code').textContent = c;
    let firstPlayers = true;
    stops.push(
      onSnapshot(mazeRef(c), onGame, report),
      // A "New ID" or a student added under Classes during the game counts at once.
      onSnapshot(doc(db, 'rosters', g.classId), (snap) => { if (code === c && snap.exists()) { roster = snap.data().students ?? []; checkAuths() } }, report),
      onSnapshot(sub('players', c), (snap) => {
        snap.docChanges().forEach((ch) => {
          if (ch.type === 'removed') delete players[ch.doc.id];
          else players[ch.doc.id] = ch.doc.data();
          if (ch.type === 'added' && !firstPlayers && !ch.doc.metadata.hasPendingWrites) cost.writes++; // a student joined
        });
        firstPlayers = false;
        render();
        checkAuths();
        // Answers only once the players are known, so none is dropped as "no such player" after a reload.
        if (!subsOn) {
          subsOn = true;
          stops.push(onSnapshot(sub('subs', c), (s2) => {
            s2.docChanges().forEach((ch) => { if (ch.type === 'added') { cost.writes++; queueSub(ch.doc) } }); // each one a student's write
          }, report));
        }
      }, report),
      onSnapshot(sub('auth', c), (snap) => {
        auths = {};
        snap.forEach((d) => { auths[d.id] = d.data() });
        snap.docChanges().forEach((ch) => { if (ch.type === 'added') cost.writes++ }); // a student's ID check
        checkAuths();
      }, report),
    );
  }

  function closeGame() {
    stops.forEach((stop) => stop());
    stops = [];
    code = game = null;
    players = {};
    auths = {};
    roster = [];
    qCache.clear();
    checking.clear();
    done.clear();
    clearTimeout(authTimer);
    authPause = 0;
    authRetry.ok();
    chains.clear();
    subFails.clear();
    $('finFail').hidden = true;
    localStorage.removeItem(SAVED);
  }

  function onGame(snap) {
    if (!snap.exists()) {
      if (!finishing) { closeGame(); location.hash = 'home'; setTimeout(() => msg('That game is closed.'), 300) }
      return;
    }
    game = snap.data();
    // Finished but not cleaned up (the page closed or failed while ending it): do the rest now.
    if (game.status === 'finished' && !finishing) return void finish(game.endsAt && Date.now() >= game.endsAt.toMillis() ? 'Time’s up!' : 'Game over');
    render();
  }

  // One chain per student key: that student's ID checks, admits and answers run in order, so two never
  // race each other (a move between devices included). Different students run at the same time.
  const chains = new Map(); // student key -> the end of that student's chain
  function inTurn(key, fn) {
    const run = (chains.get(key) ?? Promise.resolve()).then(fn);
    const tail = run.catch(() => {});
    chains.set(key, tail);
    tail.then(() => { if (chains.get(key) === tail) chains.delete(key) });
    return run;
  }
  const allDone = () => Promise.all([...chains.values()]);

  // ---------- joining ----------
  const checking = new Set();
  // uid -> time of the auth doc already checked. Its deletion can arrive after a new try from the same
  // page, so a doc is told apart by its time, not by the uid.
  const done = new Map();
  const stamp = (a) => a.at?.toMillis?.() ?? 0;
  // After a failed check, wait (1 s, 2 s, 4 s … 30 s) before checking again; warn after 3 in a row.
  const authRetry = backoff({ base: 1000, cap: 30000 });
  let authPause = 0, authTimer = null, authWarned = false;
  function checkAuths() {
    if (!game || finishing || outOfQuota || game.status === 'finished' || Date.now() < authPause) return;
    for (const [uid, a] of Object.entries(auths)) {
      if (checking.has(uid) || !players[uid] || done.get(uid) === stamp(a)) continue; // no player doc yet: checked when it arrives
      checking.add(uid);
      inTurn(a.key, () => checkOne(uid, a)).then(() => {
        authRetry.ok();
        if (authWarned) { authWarned = false; msg('') }
        checking.delete(uid);
        checkAuths(); // a newer try may have come meanwhile
      }, (e) => {
        checking.delete(uid);
        if (quotaHit(e)) return; // no more tries today
        console.warn(e);
        const wait = authRetry.fail();
        authPause = Date.now() + wait;
        if (authRetry.fails >= 3 && !authWarned) {
          authWarned = true;
          msg('Some students cannot be let in right now. Check the internet connection. Trying again…');
        }
        clearTimeout(authTimer);
        authTimer = setTimeout(() => { authPause = 0; checkAuths() }, wait); // timers can fire a little early
      });
    }
  }

  async function checkOne(uid, a) {
    if (!code || !auths[uid] || done.get(uid) === stamp(a)) return;
    const tries = game.tries?.[a.key] ?? 0;
    const result = joinCheck({ uid, ...a }, roster, players, tries);
    if (result === 'wait') return;
    const batch = batchOf();
    batch.delete(aRef(uid));
    const p = players[uid];
    if (result === 'mismatch') batch.delete(pRef(uid)); // the student picks their name again
    else if (result === 'ok') {
      if (!p.ok) { await admit(uid, batch, true); done.set(uid, stamp(a)); return }
      players[uid] = { ...p, chk: (p.chk ?? 0) + 1 };
      batch.update(pRef(uid), { chk: players[uid].chk }); // already in: answer the page that is waiting on chk
    } else {
      const n = result === 'wrongId' ? tries + 1 : tries;
      const err = n >= MAX_TRIES ? 'locked' : result;
      const patch0 = { err, tries: n, chk: (p.chk ?? 0) + 1 };
      batch.update(pRef(uid), patch0);
      players[uid] = { ...p, ...patch0 }; // before the snapshot comes back, so a quick retry counts on
      const patch = {};
      if (n !== tries) patch[`tries.${a.key}`] = n;
      if (err !== 'wrongId') patch[`waiting.${a.key}`] = { uid, why: err };
      if (Object.keys(patch).length) batch.update(mazeRef(), patch);
    }
    await batch.commit();
    done.set(uid, stamp(a));
  }

  // Let a student in: their saved level of this topic, or the state of the device they move from.
  async function admit(uid, batch = batchOf(), authGone = false) {
    const p = players[uid];
    if (!p || finishing) return;
    const key = p.key;
    const old = Object.entries(players).find(([u, q]) => u !== uid && q.ok && q.key === key);
    let patch;
    if (old) {
      const { ok, nick, state, view, events, ev, right, q, hadBadge = false } = old[1];
      patch = { ok, nick, state, view, events, ev, right, q, err: null, hadBadge };
      batch.delete(pRef(old[0]));
    } else {
      const record = (await getDoc(doc(db, 'records', key))).data();
      const level = record?.topics?.[game.topicId]?.level || 1;
      const hadBadge = !!record?.topics?.[game.topicId]?.badge; // so the badge message is only for a new badge
      patch = joinPatch({ nick: nameOf(key), state: newPlayer(playerSeed(game.seed, key), level), hadBadge }, makeQ(key));
    }
    patch.chk = (p.chk ?? 0) + 1;
    batch.update(pRef(uid), patch);
    if (auths[uid] && !authGone) batch.delete(aRef(uid));
    // Only when there is something to clear: each game doc write reaches every student's screen.
    if (game.tries?.[key] || game.waiting?.[key]) batch.update(mazeRef(), { [`tries.${key}`]: 0, [`waiting.${key}`]: null });
    await batch.commit();
    players[uid] = { ...p, ...patch };
    if (old) delete players[old[0]];
    if (auths[uid]) done.set(uid, stamp(auths[uid]));
  }

  // Approve (after too many wrong IDs), Move here (the name is playing on another device) and Dismiss
  // (too many wrong IDs for a name that is already playing: that device is never let in from here).
  function onAlert(e) {
    const b = e.target.closest('button[data-key]');
    if (!b || !game || finishing) return;
    const key = b.dataset.key;
    const w = game.waiting?.[key];
    b.disabled = true;
    inTurn(key, async () => {
      if (finishing || !code) return;
      // Checked again now: the name may have started playing since the button was drawn.
      if (!w || !players[w.uid] || players[w.uid].key !== key || alertAction(key, w, players) === 'dismiss') {
        await upd(mazeRef(), { [`waiting.${key}`]: null }); // dismissed, or that device left
        return;
      }
      await admit(w.uid);
    }).catch((err) => { if (!quotaHit(err)) report(err) });
  }
  $('alertsL').onclick = onAlert;
  $('alertsB').onclick = onAlert;

  // ---------- answers ----------
  // A sub that fails for a reason other than the network (a bug, a refusal, a player doc that is gone)
  // is tried 3 times, then deleted, so it never blocks that student or keeps the warning up.
  const subFails = new Map(); // sub id -> failures that were not the network
  let subWarned = false;
  function queueSub(d, c = code) {
    const s = d.data();
    inTurn(s.key, async () => {
      if (!code || code !== c || finishing) return;
      const p = players[s.uid];
      // After the time is up an answer is not counted (the page may have been away at time-up): finish runs.
      const open = game.status === 'playing' && !!game.endsAt && Date.now() < game.endsAt.toMillis();
      const out = open && p ? applySub(p, s, answerFor(p.key), makeQ(p.key)) : null;
      const batch = batchOf();
      if (out) {
        const { state, view, events, ev, right, q } = out.player;
        batch.update(pRef(s.uid), { state, view, events, ev, right, q });
      }
      batch.delete(d.ref);
      await batch.commit();
      subFails.delete(d.id);
      if (subWarned) { subWarned = false; msg('') }
      if (out) {
        players[s.uid] = out.player;
        if (out.events.some((x) => x.t === 'escaped')) cheer.set(s.uid, Date.now());
        render();
      }
    }).catch((e) => {
      if (quotaHit(e)) return; // the sub stays; it cannot be written today
      console.warn(e);
      if (!isNetwork(e)) {
        const n = (subFails.get(d.id) ?? 0) + 1;
        subFails.set(d.id, n);
        if (n >= 3) {
          subFails.delete(d.id);
          console.warn(`Gave up on answer ${d.id} after 3 failures; deleted it.`, e);
          del(d.ref).catch(console.warn);
          return;
        }
      } else {
        subWarned = true;
        msg('Answers are not getting through. Check the internet connection.');
      }
      setTimeout(() => queueSub(d, c), 1500); // the sub is still there: try again
    });
  }

  // ---------- drawing ----------
  const cheer = new Map(); // uid -> when they last escaped, for a short glow on their tile
  const playing = () => Object.entries(players).filter(([, p]) => p.ok && p.state)
    .map(([uid, p]) => ({ uid, ...p, name: p.nick })).sort(byName);

  function render() {
    if (!game || !location.hash.startsWith('#game')) return;
    const t = TOPICS.find((x) => x.id === game.topicId);
    if (game.status === 'lobby') { renderLobby(); show('lobby', 'Math Maze') }
    else if (game.status === 'playing') { renderBoard(); renderClock(); show('board', 'Math Maze') }
    else return;
    $('topSub').textContent = `${t ? topicLabel(t) : game.topicId} · ${game.className} · Game ${code}`;
  }

  function renderAlerts(box) {
    const list = Object.entries(game.waiting ?? {}).filter(([, w]) => w && players[w.uid]);
    const text = {
      move: () => 'wants to join on another device',
      approve: () => `typed a wrong ID ${MAX_TRIES} times`,
      dismiss: () => `is already playing. Someone else typed a wrong ID ${MAX_TRIES} times for this name.`,
    };
    const label = { move: 'Move here', approve: 'Approve', dismiss: 'Dismiss' };
    box.replaceChildren(...list.map(([key, w]) => {
      const act = alertAction(key, w, players);
      return el('div', { className: 'alert' }, el('b', {}, nameOf(key)), el('span', {}, text[act]()), button(key, label[act], act !== 'dismiss'));
    }));
    box.hidden = !list.length;
  }

  function button(key, label, primary = true) {
    const b = el('button', { type: 'button', className: primary ? 'btn primary' : 'btn' }, label);
    b.dataset.key = key;
    return b;
  }

  function renderLobby() {
    const inGame = new Set(playing().map((p) => p.key));
    const trying = new Set(Object.values(players).filter((p) => !p.ok).map((p) => p.key));
    $('joinCount').textContent = `${inGame.size} of ${game.names.length}`;
    renderAlerts($('alertsL'));
    $('chips').replaceChildren(...[...game.names].sort(byName).map((n) => el('li', {
      className: inGame.has(n.key) ? 'in' : trying.has(n.key) ? 'try' : '',
    }, n.name)));
    $('bStart').disabled = !inGame.size;
  }

  const hearts = (n) => el('span', { className: 'hearts', title: `${n} lives`, ariaLabel: `${n} of 3 lives` },
    ...[0, 1, 2].map((i) => el('i', { className: i < n ? 'on' : '' })));

  function renderBoard() {
    const ps = playing();
    const sum = (k) => ps.reduce((s, p) => s + p.state.stats[k], 0);
    totals($('totals'), [['Playing', ps.length], ['Escapes', sum('escaped')], ['Stars', sum('stars')], ['Right answers', sum('right')]]);
    renderAlerts($('alertsB'));
    const tiles = $('tiles');
    const old = new Map([...tiles.children].map((t) => [t.dataset.uid, t]));
    const want = ps.map((p) => {
      let tile = old.get(p.uid);
      if (!tile) {
        tile = el('article', { className: 'tile' }, el('canvas', { width: 200, height: 200, ariaHidden: 'true' }), el('div', { className: 'who' }));
        tile.dataset.uid = p.uid;
      }
      if (tile.dataset.ev !== `${p.ev}:${p.state.n}`) {
        tile.dataset.ev = `${p.ev}:${p.state.n}`;
        drawMaze(tile.querySelector('canvas'), p.view);
        tile.querySelector('.who').replaceChildren(
          el('b', { className: 'nm' }, p.name),
          el('div', { className: 'facts' }, el('span', { className: 'lv' }, `Lv ${p.state.level}`), hearts(p.state.lives),
            el('span', { className: 'st' }, `★ ${p.state.stats.stars}`)));
      }
      tile.classList.toggle('cheer', Date.now() - (cheer.get(p.uid) ?? 0) < 4000);
      return tile;
    });
    tiles.classList.toggle('dense', ps.length > 20);
    tiles.replaceChildren(...want);
    if (!ps.length) tiles.replaceChildren(el('p', { className: 'hint' }, 'Nobody has joined yet.'));
  }

  function totals(box, list) {
    box.replaceChildren(...list.map(([label, n]) => el('div', { className: 'tot' }, el('b', {}, String(n)), el('span', {}, label))));
  }

  // Colours of the theme, resolved (canvas cannot read light-dark()).
  function colour(v) {
    const probe = el('i', { hidden: false });
    probe.style.cssText = `color:var(${v});position:absolute;visibility:hidden`;
    document.body.append(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  }

  // The shape, the walked part (fog elsewhere), the exit and where the student is.
  function drawMaze(cv, v) {
    if (!v) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, s = Math.floor((W - 12) / Math.max(v.w, v.h));
    const ox = Math.floor((W - s * v.w) / 2), oy = Math.floor((W - s * v.h) / 2);
    const [fog, walk, wall, me] = ['--soft', '--wash', '--line', '--blue'].map(colour);
    ctx.clearRect(0, 0, W, W);
    const xy = (c) => [ox + (c % v.w) * s, oy + Math.floor(c / v.w) * s];
    ctx.fillStyle = fog;
    for (let c = 0; c < v.mask.length; c++) if (v.mask[c] === '1') { const [x, y] = xy(c); ctx.fillRect(x, y, s, s) }
    ctx.fillStyle = walk;
    for (const c of Object.keys(v.cells)) { const [x, y] = xy(+c); ctx.fillRect(x, y, s, s) }
    // Walls around walked cells: bits U 1, R 2, D 4, L 8 are openings.
    ctx.strokeStyle = wall;
    ctx.lineWidth = Math.max(2, s / 5);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [c, bits] of Object.entries(v.cells)) {
      const [x, y] = xy(+c);
      if (!(bits & 1)) { ctx.moveTo(x, y); ctx.lineTo(x + s, y) }
      if (!(bits & 2)) { ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s) }
      if (!(bits & 4)) { ctx.moveTo(x, y + s); ctx.lineTo(x + s, y + s) }
      if (!(bits & 8)) { ctx.moveTo(x, y); ctx.lineTo(x, y + s) }
    }
    ctx.stroke();
    const dot = (c, r, fill, ring) => {
      const [x, y] = xy(c);
      ctx.beginPath();
      ctx.arc(x + s / 2, y + s / 2, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (ring) { ctx.lineWidth = 3; ctx.strokeStyle = ring; ctx.stroke() }
    };
    dot(v.exit, Math.max(7, s * 0.5), '#f2b705', '#7a5800');
    dot(v.cell, Math.max(8, s * 0.55), me, '#fff');
  }

  // The maps are drawn with resolved colours: draw them again when the screen turns dark or light.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    for (const t of $('tiles').children) delete t.dataset.ev;
    render();
  });

  function renderClock() {
    if (!game?.endsAt) return;
    const left = Math.max(0, game.endsAt.toMillis() - Date.now());
    const s = Math.ceil(left / 1000);
    $('timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $('clock').classList.toggle('low', s <= 60);
  }

  setInterval(() => {
    if (game?.status !== 'playing' || !code) return;
    renderClock();
    if ([...cheer.values()].some((t) => Date.now() - t < 4500)) render();
    if (!finishing && Date.now() >= game.endsAt.toMillis()) finish('Time’s up!');
  }, 500);

  // ---------- controls ----------
  $('bStart').onclick = async () => {
    if (game?.status !== 'lobby') return;
    try {
      await upd(mazeRef(), { status: 'playing', endsAt: Timestamp.fromMillis(Date.now() + game.minutes * 60e3) });
    } catch (e) { if (!quotaHit(e)) report(e) }
  };
  twoTap($('bEnd'), 'Tap again to end', () => finish('Game over'));
  twoTap($('bCancel'), 'Tap again to cancel', () => finish());

  // ---------- finish ----------
  // Saves every admitted player to records once (the saved flag), then deletes the game's data.
  // Each step can be done again, so a failure anywhere is retried from where it stopped: 2, 4, 8 s,
  // then one message with Try again. A reload that finds status 'finished' runs the same steps.
  // title: the end screen's heading; none for Cancel game (back to set up).
  const finRetry = backoff({ base: 2000, cap: 30000, limit: 4 });
  let fin = null; // { code, title, started, rows } while finishing
  async function finish(title = 'Game over') {
    if (!code || finishing) return;
    finishing = true;
    fin = { code, title, started: !!game.endsAt, rows: null };
    finRetry.ok();
    await allDone(); // let answers already being written land first
    return runFinish();
  }

  async function runFinish() {
    const f = fin;
    if (!f) return;
    $('finFail').hidden = true;
    try {
      await finishMaze(f.code, f);
    } catch (e) {
      if (quotaHit(e)) { $('finFail').hidden = false; return } // records are saved at the next sign-in
      console.warn(e);
      const wait = finRetry.fail();
      if (!finRetry.gaveUp) { setTimeout(() => fin === f && runFinish(), wait); return }
      $('finFail').hidden = false;
      return;
    }
    fin = null;
    const used = { ...cost };
    clearInterval(costTimer);
    try { localStorage.removeItem(COST + f.code) } catch {}
    console.info(`Math Maze game ${f.code}: about ${used.writes} Firebase writes and ${used.deletes} deletes (free plan: 20,000 of each a day).`);
    closeGame();
    if (!f.started) { location.hash = 'setup'; return }
    lastEnd = { title: f.title, rows: f.rows ?? [], cost: used };
    location.hash = 'game';
    showEnd();
  }
  $('bFinRetry').onclick = () => { finRetry.ok(); runFinish() };

  // f: { started, rows } kept between tries, so the end table survives a try that already deleted players.
  async function finishMaze(c, f = {}) {
    const ref = mazeRef(c);
    const snap = await getDoc(ref);
    if (!snap.exists()) return f.rows ?? [];
    const g = snap.data();
    f.started ??= !!g.endsAt;
    if (g.status !== 'finished') await upd(ref, { status: 'finished' });
    if (!f.rows) {
      const docs = (await getDocs(sub('players', c))).docs.map((d) => d.data()).filter((p) => p.ok && p.state);
      const best = new Map(); // one row per student, even if a move left two docs
      for (const p of docs) if (!best.has(p.key) || (best.get(p.key).ev ?? 0) < (p.ev ?? 0)) best.set(p.key, p);
      const date = today();
      f.rows = [...best.values()].map((p) => ({ key: p.key, name: p.nick, ...resultOf(p, g, date) })).sort(byName);
      f.rows.topicId = g.topicId;
      f.rows.goal = g.goal;
    }
    if (g.endsAt && !g.saved) await saveRecords(ref, g, f.rows);
    for (const name of ['subs', 'auth', 'players']) await deleteAll(c, name);
    await del(ref);
    return f.rows;
  }

  // All records and the saved flag in one transaction, so a second finish never adds a game twice.
  async function saveRecords(ref, g, rows) {
    await runTransaction(db, async (tx) => {
      const gs = await tx.get(ref);
      if (!gs.exists() || gs.data().saved) return;
      const recs = await Promise.all(rows.map((r) => tx.get(doc(db, 'records', r.key))));
      rows.forEach((r, i) => {
        const old = recs[i].exists() ? recs[i].data() : { key: r.key, topics: {}, history: [] };
        const { key, name, grade, ...result } = r;
        tx.set(doc(db, 'records', key), { ...mergeGame(old, result), key, name: g.names.find((n) => n.key === key)?.name ?? name, classId: g.classId });
      });
      tx.update(ref, { saved: true });
    });
    cost.writes += rows.length + 1;
  }

  async function deleteAll(c, name) {
    const snap = await getDocs(sub(name, c));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = batchOf();
      snap.docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  }

  // ---------- end screen ----------
  const endLines = (rows) => rows.map((r) => [r.name, r.right, r.tried, r.escaped, r.stars, `Lv ${r.level}`, `${r.grade}%`]);
  function showEnd() {
    const { title, rows } = lastEnd;
    const t = TOPICS.find((x) => x.id === rows.topicId);
    $('endTitle').textContent = title;
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    totals($('endTotals'), [['Students', rows.length], ['Escapes', sum('escaped')], ['Stars', sum('stars')], ['Right answers', sum('right')]]);
    $('endTable').tBodies[0].replaceChildren(...endLines(rows).map((l) => el('tr', {},
      el('th', { className: 'name', scope: 'row' }, l[0]), ...l.slice(1).map((v) => el('td', {}, String(v))))));
    if (!rows.length) $('endTable').tBodies[0].replaceChildren(el('tr', {}, el('td', { colSpan: 7, className: 'nil' }, 'Nobody played.')));
    $('saveNote').textContent = rows.length ? 'Saved to Records. This game’s data is deleted.' : '';
    const c = lastEnd.cost;
    $('costNote').textContent = c ? `Firebase use by this game: about ${c.writes.toLocaleString('en-US')} writes and ${c.deletes.toLocaleString('en-US')} deletes (the free plan allows 20,000 of each a day).` : '';
    $('endCopyBox').hidden = true;
    show('end', 'Math Maze');
    if (t) $('topSub').textContent = topicLabel(t);
  }

  $('bEndCopy').onclick = async () => {
    const clean = (v) => String(v).replace(/[\t\r\n]+/g, ' ').replace(/^(?=[=+\-@])/, "'");
    const text = [['Name', 'Right', 'Tried', 'Escapes', 'Stars', 'Level', 'Grade'], ...endLines(lastEnd?.rows ?? [])]
      .map((l) => l.map(clean).join('\t')).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      $('saveNote').textContent = 'Copied. Paste it into a spreadsheet.';
    } catch (e) {
      console.warn(e);
      $('endCopyBox').value = text;
      $('endCopyBox').hidden = false;
      $('endCopyBox').select();
      msg('Copy did not work here. The text is selected below: copy it by hand.');
    }
  };
  $('bDone').onclick = () => { lastEnd = null; location.hash = 'home' };

  // ---------- routes and start up ----------
  async function openRoute() {
    if (lastEnd && !code) return showEnd();
    if (!code) { location.hash = 'setup'; return }
    render();
  }

  // After sign-in: back into an open game, and delete day-old games (the free plan has no TTL).
  async function resume() {
    const mine = (await getDocs(query(collection(db, 'mazes'), where('host', '==', auth.currentUser.uid)))).docs;
    const saved = localStorage.getItem(SAVED);
    for (const d of mine) {
      const g = d.data();
      if (g.expireAt?.toMillis() < Date.now() || (d.id !== saved && g.status === 'finished')) {
        await finishMaze(d.id).catch(console.warn); // records first if they were not saved; tried again next time
      }
    }
    const open = mine.find((d) => d.id === saved && d.data().expireAt?.toMillis() >= Date.now());
    if (!open) { localStorage.removeItem(SAVED); return false }
    await openGame(saved);
    return true;
  }

  function homeCard() {
    $('bNew').href = code ? '#game' : '#setup';
    $('newTitle').textContent = code ? `Game ${code}` : 'New game';
    $('newSub').textContent = code ? (game?.status === 'playing' ? 'Playing now: open the board' : 'Waiting in the lobby') : 'Pick a topic and a class';
  }

  return { setup: () => showSetup(), game: openRoute, resume, homeCard, clock: () => game?.status === 'playing' && !!code };
}
