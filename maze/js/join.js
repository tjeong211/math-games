// Math Maze student screen (maze/join.html). It reads the game doc and this student's own player doc,
// and writes only what the rules allow: players/{uid} and auth/{uid} to join, subs/{id} to answer.
// It never loads the engine, the topics, the answers or records.js: the teacher screen is the referee and
// writes the student's view, the last step's events and the next question to players/{uid}.
// pic() and the theme come from the plain scripts on the page.
import { initFirebase, signInStudent, doc, collection, onSnapshot, setDoc, addDoc, serverTimestamp } from '../../tug/js/fb.js';
import { mazeParts, S } from './draw.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['loading', 'note', 'names', 'idbox', 'wait', 'lobby', 'play', 'end'];
const CACHE = 'maze-join'; // { code, stats, level } of the last game, for the end screen after a reload (no name)
const CELL_MS = 120, BACK_MS = 60, ANSWER_WAIT = 15000, CHECK_WAIT = 10000;
const BIT = { U: 1, R: 2, D: 4, L: 8 };
const ARROW = { U: 0, R: 90, D: 180, L: 270 };
const WORD = { U: 'up', R: 'right', D: 'down', L: 'left' };
// The free (Spark) plan's daily limit is used up: every write and read fails until midnight Pacific time.
const QUOTA = 'Today’s free Firebase limit is used up. Try again tomorrow, or see README.';
const quota = (e) => e?.code === 'resource-exhausted';
const code = (new URLSearchParams(location.search).get('g') || '').trim().toUpperCase();
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, calm() ? Math.min(ms, 700) : ms));

let db, uid;
let game, me; // undefined until the first snapshot; null = no such doc
let seenGame = false, wasIn = false, ended = false, movedAt = 0;
let picked = null; // { key, name } chosen on the names screen
let choosing = false; // "Pick your name again" tapped
let sending = null; // an ID check in progress: { key, hash, chk0, retry, slow }
let lastEv = null, shown = null, busy = false; // drawn view and the step it shows
let drawnMe = null; // the player doc the play screen shows
let dir = null, qnShown = null, pendingGo = null; // { qn, ev, timer }

const nameOf = (key) => game?.names?.find((n) => n.key === key)?.name ?? '';
const stamp = (t) => t?.toMillis?.() ?? null;

function show(screen) {
  for (const s of SCREENS) $(s).hidden = s !== screen;
  document.body.dataset.screen = screen;
}
function note(text) {
  $('noteMsg').textContent = text;
  show('note');
}

// ---------- start ----------
async function boot() {
  window.teamColours?.();
  if (!/^[A-HJ-NP-Z]{4}$/.test(code)) return note('Game not found. Check the code.');
  try {
    ({ db } = initFirebase());
  } catch (e) {
    return note(e.message === 'NO_CONFIG' ? 'Not set up yet. Tell your teacher.' : 'Something went wrong. Tell your teacher.');
  }
  try {
    uid = await signInStudent();
  } catch (e) {
    console.warn(e);
    return note('No connection. Check the Wi-Fi, then reload the page.');
  }
  document.body.dataset.uid = uid;
  const lost = (e) => { console.warn(e); if (!ended) note(quota(e) ? QUOTA : 'No connection. Check the Wi-Fi, then reload the page.') };
  onSnapshot(doc(db, 'mazes', code), (snap) => {
    game = snap.exists() ? snap.data() : null;
    if (game) seenGame = true;
    render();
  }, lost);
  // Only this student's own doc: the page never reads anyone else's.
  onSnapshot(doc(db, 'mazes', code, 'players', uid), (snap) => {
    me = snap.exists() ? snap.data() : null;
    onMe();
    render();
  }, lost);
  setInterval(tick, 500);
}

// ---------- what to show ----------
function render() {
  if (game === undefined || me === undefined) return show('loading');
  if (ended || game?.status === 'finished' || (game === null && seenGame)) return renderEnd();
  if (game === null) return renderEnd(true);
  $('me').hidden = !me?.ok;
  if (me?.ok) $('me').textContent = me.nick;

  if (!me) {
    if (wasIn) {
      // Moved to another device (or removed). At the end of a game the status changes first: wait a moment.
      if (Date.now() - movedAt < 1500) { setTimeout(render, 1600); return }
      return waitScreen('This name moved to another device', 'Keep playing there. To play here, ask your teacher.', false);
    }
    if (sending) return checking();
    return picked && !choosing ? idScreen() : nameScreen();
  }
  if (me.ok) {
    picked = null;
    if (game.status === 'lobby') return lobbyScreen();
    return playScreen();
  }
  // Not let in (yet).
  if (sending) return checking();
  if (choosing) return nameScreen();
  if (!picked) picked = { key: me.key, name: nameOf(me.key) };
  if (picked.key !== me.key) return idScreen(); // a new name picked: the doc still names the old one
  if (me.err === 'locked') return waitScreen('Ask your teacher', 'That was too many tries. Your teacher will let you in.', true);
  if (me.err === 'taken') return waitScreen('Already playing', 'This name is playing on another device. Your teacher can move it here.', true);
  return idScreen(me.err === 'wrongId' ? 'That ID doesn’t match. Ask your teacher.' : '');
}

function nameScreen() {
  const list = [...(game.names || [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  const box = $('nameList');
  const sig = `${code}|${list.map((n) => `${n.key}:${n.name}`).join('|')}`;
  if (box.dataset.sig !== sig) {
    box.replaceChildren(...list.map((n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = n.name;
      b.dataset.key = n.key;
      return b;
    }));
    box.dataset.sig = sig;
  }
  show('names');
}

function idScreen(err = '') {
  const was = $('idbox').hidden;
  $('idName').textContent = picked.name;
  $('bNotMe').textContent = `Not ${picked.name}? Pick your name again`;
  $('idFb').textContent = err;
  $('idFb').className = err ? 'fb no' : 'fb';
  $('bId').disabled = false;
  $('bId').textContent = 'Join';
  $('bNotMe').hidden = false;
  show('idbox');
  if (was) $('sid').focus({ preventScroll: true });
  const mark = err ? `${me?.chk}` : '';
  if (err && mark !== errShown) { $('sid').select(); shake($('fId')) } // once per answer, not on every redraw
  errShown = mark;
}
let errShown = '';

function checking() {
  $('idName').textContent = sending.name || nameOf(sending.key);
  $('bId').disabled = true;
  $('bId').textContent = 'Checking…';
  $('idFb').className = 'fb';
  // The teacher has to let this device in (too many tries, or the name is in use elsewhere).
  const held = game?.waiting?.[sending.key]?.uid === uid || (me?.key === sending.key && ['locked', 'taken'].includes(me?.err));
  $('idFb').textContent = held ? 'Waiting for your teacher…' : sending.slow ? 'Still checking… Your teacher’s screen needs to be open.' : '';
  $('bNotMe').hidden = !held;
  show('idbox');
}

function waitScreen(title, msg, back) {
  $('waitTitle').textContent = title;
  $('waitMsg').textContent = msg;
  $('bWaitBack').hidden = !back;
  show('wait');
}

function lobbyScreen() {
  $('lobName').textContent = me.nick;
  if (me.view) $('lobMaze').innerHTML = svgOf(me.view, 'lob');
  show('lobby');
}

function svgOf(v, id) {
  const p = mazeParts(v, { id });
  return `<svg class="mz" viewBox="${p.viewBox}" role="img" aria-label="Your maze">${p.board}${p.token}</svg>`;
}

// ---------- end ----------
function renderEnd(notFound = false) {
  let data = me?.ok ? { stats: me.state?.stats, level: me.state?.level, nick: me.nick, had: !!me.hadBadge } : lastIn;
  if (!data) {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
      if (c?.code === code) data = c;
    } catch (e) { /* no cache */ }
  }
  if (!data?.stats) {
    if (notFound) return note('Game not found. Check the code.');
    return note('This game is over.');
  }
  ended = true;
  stopTimers();
  $('pop').hidden = true;
  $('me').hidden = true;
  $('endTitle').textContent = data.nick ? `Great work, ${data.nick}!` : 'Great work!';
  const st = data.stats;
  const fact = (n, label, cls = '') => {
    const d = document.createElement('div');
    d.className = `fact ${cls}`;
    const b = document.createElement('b');
    b.textContent = String(n);
    const s = document.createElement('span');
    s.textContent = label;
    d.append(b, s);
    return d;
  };
  $('endFacts').replaceChildren(
    fact(st.stars ?? 0, st.stars === 1 ? 'star' : 'stars', 'gold'),
    fact(st.escaped ?? 0, st.escaped === 1 ? 'escape' : 'escapes'),
    fact(st.right ?? 0, 'right answers'),
    fact(`Lv ${data.level ?? 1}`, 'level now'),
  );
  $('endBadge').hidden = !st.best?.[5] || !!data.had; // only a badge new in this game
  show('end');
}

let lastIn = null; // the last state seen in this page (the player doc is deleted at the end)
function remember() {
  if (!me?.ok || !me.state) return;
  lastIn = { stats: me.state.stats, level: me.state.level, nick: me.nick, had: !!me.hadBadge };
  try { localStorage.setItem(CACHE, JSON.stringify({ code, stats: me.state.stats, level: me.state.level, had: !!me.hadBadge })) } catch (e) { /* private mode */ }
}

// ---------- joining ----------
$('nameList').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-key]');
  if (!b) return;
  picked = { key: b.dataset.key, name: b.textContent };
  choosing = false;
  $('sid').value = '';
  render();
});
const pickAgain = () => { picked = null; sending = null; choosing = true; $('sid').value = ''; nameScreen() };
$('bNotMe').onclick = pickAgain;
$('bWaitBack').onclick = pickAgain;

async function sha256(text) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

$('fId').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = $('sid').value.trim();
  if (!picked || sending) return;
  if (!id) { $('idFb').textContent = 'Type your student ID.'; $('idFb').className = 'fb no'; return $('sid').focus() }
  if (!game || !['lobby', 'playing'].includes(game.status)) return;
  // The guard goes up before the hash is ready, so a second tap on Join does nothing.
  const mine = { key: picked.key, name: picked.name, hash: null, chk0: me?.chk ?? 0, retry: false, slow: false };
  sending = mine;
  render();
  setTimeout(() => { if (sending === mine) { mine.slow = true; render() } }, CHECK_WAIT);
  try {
    mine.hash = await sha256(`${game.salt}:${id.toLowerCase()}`); // as records.js hashId: case does not count
    if (sending !== mine) return; // "Pick your name again" meanwhile
    if (!me) await makePlayer(mine);
    await makeAuth(mine);
  } catch (err) {
    fail(err);
  }
});

const pRef = () => doc(db, 'mazes', code, 'players', uid);
const aRef = () => doc(db, 'mazes', code, 'auth', uid);
const makePlayer = (s) => setDoc(pRef(), { key: s.key, at: serverTimestamp(), expireAt: game.expireAt });

async function makeAuth(s) {
  try {
    await setDoc(aRef(), { key: s.key, hash: s.hash, at: serverTimestamp(), expireAt: game.expireAt });
  } catch (err) {
    // An earlier try is still waiting to be checked: send this one once the teacher screen has answered.
    if (err.code === 'permission-denied' && me && sending === s) { s.retry = true; return }
    throw err;
  }
}

function fail(err) {
  console.warn(err);
  sending = null;
  render();
  if (!$('idbox').hidden) {
    $('idFb').textContent = quota(err) ? QUOTA : 'That didn’t go through. Check the Wi-Fi and try again.';
    $('idFb').className = 'fb no';
  }
}

// The player doc changed: follow up an ID check in progress, or draw the new step.
function onMe() {
  if (me?.ok) {
    if (!wasIn) wasIn = true;
    sending = null;
    remember();
  } else if (!me && wasIn) {
    movedAt = Date.now();
  }
  const s = sending?.hash ? sending : null; // nothing sent yet while the hash is being made
  if (s) {
    if (!me) {
      // The teacher screen let go of an old name (this student picked another): join again with the new one.
      if (!s.again) {
        s.again = true;
        s.chk0 = 0;
        makePlayer(s).then(() => makeAuth(s)).catch(fail);
      }
    } else if (me.key === s.key && (me.chk ?? 0) > s.chk0) {
      if (s.retry) {
        s.retry = false;
        s.chk0 = me.chk;
        makeAuth(s).catch(fail);
      } else {
        sending = null; // answered: render() shows the result
      }
    }
  }
  if (me?.ok) onStep();
}

// ---------- playing ----------
function playScreen() {
  show('play');
  if (!busy) drawStatic(me);
  tick();
}

function onStep() {
  if (lastEv === null || !shown) { lastEv = me.ev; return } // first sight (or a reload): no animation
  if (me.ev === lastEv) { if (!busy && !$('play').hidden) drawStatic(me); return }
  const from = shown, p = me, before = drawnMe;
  const one = p.ev === lastEv + 1 && !busy && game?.status === 'playing' && !$('play').hidden;
  lastEv = p.ev;
  clearPending();
  if (!one) { if (!busy) drawStatic(p); return }
  busy = true;
  document.body.dataset.busy = '1'; // for the tests
  play(from, p, before).catch(console.warn).finally(() => {
    busy = false;
    delete document.body.dataset.busy;
    if (me?.ok) drawStatic(me);
    render();
  });
}

// Everything on the play screen from a player doc, without animation.
function drawStatic(p) {
  if (!p?.view) return;
  document.body.dataset.ev = String(p.ev ?? ''); // for the tests: the step on screen
  drawnMe = p;
  if (dir && !p.view.open?.includes(dir)) dir = null;
  drawBoard(p.view, { pick: dir });
  hud(p.state?.level ?? p.view.level, p.view.shape, p.state?.lives ?? p.view.lives, p.state?.stats);
  if (p.q?.qn !== qnShown) {
    qnShown = p.q?.qn ?? null;
    $('qText').textContent = p.q ? p.q.text : 'Wait a moment…';
    let pic = '';
    try { pic = p.q?.pic ? window.pic(JSON.parse(p.q.pic)) : '' } catch (e) { console.warn(e) }
    $('qPic').innerHTML = pic;
    $('ans').value = '';
    dir = null;
    drawBoard(p.view, { pick: null });
    fitPic();
  }
  for (const b of $('pad').querySelectorAll('button')) {
    const open = !!p.view.open?.includes(b.dataset.d);
    b.hidden = !open;
    b.setAttribute('aria-pressed', String(b.dataset.d === dir));
  }
  setGo();
}

function drawBoard(v, opts = {}) {
  shown = v; // the view on screen (its grid width places the explorer)
  const p = mazeParts(v, { id: 'play', ...opts });
  $('mz').setAttribute('viewBox', p.viewBox);
  $('mzBoard').innerHTML = p.board;
  $('mzTok').innerHTML = p.token;
}

const SHAPE = { square: 'Square', circle: 'Circle', heart: 'Heart', star: 'Star', hexagon: 'Hexagon', triangle: 'Triangle', diamond: 'Diamond' };
function hud(level, shape, lives, stats = {}) {
  $('hLv').textContent = `Lv ${level ?? 1}`;
  $('hShape').textContent = SHAPE[shape] ?? '';
  setHearts(lives);
  $('hStars').textContent = String(stats.stars ?? 0);
  $('hRight').textContent = String(stats.right ?? 0);
}
function setHearts(lives) {
  const n = Math.max(0, Math.min(3, lives ?? 3));
  [...$('hHearts').children].forEach((h, i) => h.classList.toggle('off', i >= n));
  $('hHearts').setAttribute('aria-label', `${n} of 3 hearts`);
}

const timeLeft = () => (game?.endsAt ? stamp(game.endsAt) - Date.now() : Infinity);
function canGo() {
  return game?.status === 'playing' && me?.ok && me.q && !busy && !pendingGo && timeLeft() > 0
    && !!dir && me.view?.open?.includes(dir) && $('ans').value.trim() !== '';
}
function setGo() {
  $('bGo').disabled = !canGo();
  const head = timeLeft() <= 0 ? 'Time’s up!' : pendingGo ? 'Checking your answer…'
    : !me?.q ? 'Wait a moment…' : !dir ? 'Pick a way, then answer' : $('ans').value.trim() ? 'Tap Go!' : `Going ${WORD[dir]}: now answer`;
  $('qHead').textContent = head;
}

function tick() {
  if (game?.status === 'playing' && game.endsAt) {
    const s = Math.max(0, Math.ceil(timeLeft() / 1000));
    $('hClock').hidden = false;
    $('hClock').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $('hClock').classList.toggle('low', s <= 60);
    if (!$('play').hidden) setGo();
  }
}
function stopTimers() { clearPending() }

$('pad').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-d]');
  if (!b || busy || pendingGo) return;
  dir = dir === b.dataset.d ? null : b.dataset.d;
  for (const x of $('pad').querySelectorAll('button')) x.setAttribute('aria-pressed', String(x.dataset.d === dir));
  if (shown) drawBoard(shown, { pick: dir });
  setGo();
  if (dir && !$('ans').value && matchMedia('(pointer: fine)').matches) $('ans').focus({ preventScroll: true });
});
$('ans').addEventListener('input', setGo);

// Keypad keys: keep the iPad keyboard open and type at the cursor.
for (const b of document.querySelectorAll('.keys button')) {
  b.addEventListener('pointerdown', (e) => e.preventDefault());
  b.addEventListener('click', () => {
    const a = $('ans');
    const at = document.activeElement === a ? a.selectionStart : a.value.length;
    const end = document.activeElement === a ? a.selectionEnd : at;
    a.setRangeText(b.dataset.k, at, end, 'end');
    if (a.value.length > 40) a.value = a.value.slice(0, 40);
    a.focus();
    setGo();
  });
}

$('ask').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!canGo()) {
    if (!dir && me?.q) { $('fb').textContent = 'Pick a way first.'; shake($('pad')) }
    return;
  }
  const text = $('ans').value.trim().slice(0, 40);
  const mine = { qn: me.q.qn, ev: me.ev };
  mine.timer = setTimeout(() => {
    if (pendingGo !== mine) return;
    pendingGo = null;
    $('fb').textContent = 'Your teacher’s screen didn’t answer. Tap Go again.';
    setGo();
  }, ANSWER_WAIT);
  pendingGo = mine;
  $('fb').textContent = '';
  setGo();
  try {
    await addDoc(collection(db, 'mazes', code, 'subs'), {
      uid, key: me.key, qn: mine.qn, dir, text, at: serverTimestamp(), expireAt: game.expireAt,
    });
  } catch (err) {
    console.warn(err);
    if (pendingGo === mine) clearPending();
    $('fb').textContent = quota(err) ? QUOTA : game?.status === 'playing' ? 'That didn’t go through. Check the Wi-Fi and tap Go again.' : '';
    setGo();
  }
});

function clearPending() {
  if (pendingGo) clearTimeout(pendingGo.timer);
  pendingGo = null;
  $('fb').textContent = '';
}

// ---------- one step, animated ----------
// from: the view on screen before the answer; p: the player doc after it.
async function play(from, p, before) {
  const ev = p.events || [];
  const walk = ev.find((x) => x.t === 'walk');
  const random = ev.find((x) => x.t === 'random');
  const fresh = ev.some((x) => x.t === 'newMaze');
  const escaped = ev.find((x) => x.t === 'escaped');
  const lost = ev.find((x) => x.t === 'lifeLost');
  dir = null;
  for (const b of $('pad').querySelectorAll('button')) b.setAttribute('aria-pressed', 'false');
  $('bGo').disabled = true;

  if (random) {
    toast(`Wrong — the maze chose <svg class="ta" style="transform:rotate(${ARROW[random.dir] ?? 0}deg)"><use href="#i-arrow"/></svg>`, 'no');
    shake($('ask'));
    await sleep(1100);
  } else if (p.right) {
    toast('<svg class="tc"><use href="#i-check"/></svg> Right!', 'ok');
    await sleep(550);
  }
  // The walk is drawn on the maze it happened in: a new maze only shows after it.
  const base = fresh ? withPath(from, walk?.path || []) : p.view;
  const known = new Set(Object.keys(from.cells || {}).map(Number));
  const path = (walk?.path || []).filter((c) => Number.isInteger(c));
  if (path.length > 1) {
    drawBoard(part(base, known), { at: path[0] });
    hideToastSoon(random ? 0 : 200);
    await walkAlong(path, CELL_MS, (i) => { known.add(path[i]); $('mzBoard').innerHTML = mazeParts(part(base, known), { id: 'play' }).board });
  }
  if (lost) {
    $('board').classList.remove('hit');
    void $('board').offsetWidth;
    $('board').classList.add('hit');
    setHearts(lost.lives);
    $('hHearts').classList.add('lose');
    toast('Dead end! You lost a heart.', 'no');
    await sleep(1200);
    $('hHearts').classList.remove('lose');
    if (!fresh) {
      hideToastSoon(0);
      await walkAlong([...path].reverse(), BACK_MS);
    }
  }
  hideToastSoon(0);
  if (escaped) {
    const lv = escaped.level;
    hud(lv, from.shape, from.lives, { ...p.state?.stats });
    // The first Level 5 escape of this game, and the record had no badge for this topic before it.
    const badge = lv >= 5 && !before?.state?.stats?.best?.[5] && !p.hadBadge;
    await popCard(escaped.stars, badge ? 'Topic badge earned!' : lv >= 5 ? 'Level 5 cleared again!' : 'You escaped!',
      lv >= 5 ? 'Keep going: another Level 5 maze!' : `Level ${lv} done. Next: Level ${Math.min(lv + 1, 5)}.`, badge);
  } else if (fresh) {
    await popCard(0, 'Out of hearts', 'Here is a new maze with 3 hearts. You can do it!');
  }
}

// The old view plus the cells just walked. Every cell in a walk but the last is a corridor, so its
// openings are the ones to its neighbours on the path; the last cell is shown open only where it was entered.
function withPath(v, path) {
  const cells = { ...(v.cells || {}) };
  const towards = (a, b) => (b === a - v.w ? 'U' : b === a + 1 ? 'R' : b === a + v.w ? 'D' : b === a - 1 ? 'L' : null);
  path.forEach((c, i) => {
    if (i === 0 && cells[c] !== undefined) return;
    let bits = 0;
    for (const o of [path[i - 1], path[i + 1]]) if (o !== undefined && towards(c, o)) bits |= BIT[towards(c, o)];
    cells[c] = bits;
  });
  return { ...v, cells };
}
const part = (v, known) => ({ ...v, cells: Object.fromEntries(Object.entries(v.cells || {}).filter(([c]) => known.has(Number(c)))) });

// Moves the explorer along the cells, calling onCell(i) as it reaches each one.
function walkAlong(path, ms, onCell = () => {}) {
  const tok = $('mzTok').querySelector('.tok');
  const w = shown.w;
  const at = (c) => [(c % w) * S + S / 2, Math.floor(c / w) * S + S / 2];
  if (!tok || path.length < 2 || calm()) {
    path.forEach((c, i) => onCell(i));
    if (tok) tok.setAttribute('transform', `translate(${at(path.at(-1)).join(' ')})`);
    return sleep(calm() ? 250 : 0);
  }
  return new Promise((done) => {
    const t0 = performance.now();
    let reached = 0;
    const frame = (now) => {
      const f = Math.max(0, Math.min((now - t0) / ms, path.length - 1)); // a frame can be stamped before t0
      const i = Math.floor(f), k = f - i;
      while (reached < i) onCell(++reached);
      const a = at(path[i]), b = at(path[Math.min(i + 1, path.length - 1)]);
      tok.setAttribute('transform', `translate(${(a[0] + (b[0] - a[0]) * k).toFixed(2)} ${(a[1] + (b[1] - a[1]) * k).toFixed(2)})`);
      if (f < path.length - 1) requestAnimationFrame(frame);
      else { while (reached < path.length - 1) onCell(++reached); done() }
    };
    requestAnimationFrame(frame);
  });
}

let toastTimer = null;
function toast(html, kind) {
  clearTimeout(toastTimer); // an earlier "hide soon" must not hide this one
  const t = $('toast');
  t.innerHTML = html;
  t.className = `toast ${kind}`;
  t.hidden = false;
}
function hideToastSoon(ms) {
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true }, ms);
}

function shake(node) {
  if (calm()) return;
  node.classList.remove('shake');
  void node.offsetWidth;
  node.classList.add('shake');
}

// A card over the maze (escaped, badge, out of hearts). Closes on tap or after a few seconds.
function popCard(stars, title, msg, badge = false) {
  $('popStars').innerHTML = badge
    ? '<span class="medal"><svg><use href="#i-star"/></svg></span>'
    : stars ? [1, 2, 3].map((i) => `<svg class="${i <= stars ? 'on' : ''}" style="--i:${i}"><use href="#i-star"/></svg>`).join('') : '<svg class="heartbig"><use href="#i-heart"/></svg>';
  $('popTitle').textContent = title;
  $('popMsg').textContent = msg;
  $('popCard').className = `popcard${badge ? ' badge' : ''}${stars || badge ? '' : ' sad'}`;
  $('pop').hidden = false;
  $('bPop').focus({ preventScroll: true });
  return new Promise((done) => {
    const close = () => { clearTimeout(t); $('pop').hidden = true; $('bPop').onclick = null; done() };
    const t = setTimeout(close, calm() ? 6000 : 4500);
    $('bPop').onclick = close;
  });
}

// Question pictures: shrink to fit the space under the question, never scroll.
function fitPic() {
  const box = $('qPic'), inner = box.firstElementChild;
  if (!inner) return;
  inner.style.zoom = '';
  requestAnimationFrame(() => {
    const max = parseFloat(getComputedStyle(box).maxHeight) || 9999;
    const z = Math.min(1, box.clientWidth / Math.max(1, inner.scrollWidth), max / Math.max(1, inner.scrollHeight));
    if (z < 1 && !(inner instanceof SVGElement)) inner.style.zoom = String(Math.max(0.4, z));
  });
}
addEventListener('resize', () => { fitPic(); fitKeyboard() });

// iPad Safari puts the keyboard over the page without resizing it. While the answer box has focus, the
// play screen takes the visible part (window.visualViewport), so the question, the answer box and Go
// stay on screen; the maze shrinks. Back to normal on blur.
function fitKeyboard() {
  const vv = window.visualViewport, play = $('play');
  const on = !!vv && document.activeElement === $('ans') && !play.hidden;
  play.style.height = on ? `${Math.round(vv.height)}px` : '';
  play.style.transform = on && vv.offsetTop ? `translateY(${Math.round(vv.offsetTop)}px)` : '';
  document.body.classList.toggle('kb', on);
  document.body.classList.toggle('tight', on && vv.height < 640);
}
$('ans').addEventListener('focus', fitKeyboard);
$('ans').addEventListener('blur', () => setTimeout(fitKeyboard, 0));
window.visualViewport?.addEventListener('resize', fitKeyboard);
window.visualViewport?.addEventListener('scroll', fitKeyboard);

boot();
