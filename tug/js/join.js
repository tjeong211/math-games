// Student screen (tug/join.html). It only reads the game and writes this student's player doc
// and answers. It has no answers and no question makers: the teacher screen checks every answer.
// Imports fb.js only; pic() and the theme come from the plain scripts on the page.
import { initFirebase, signInStudent, doc, collection, onSnapshot, setDoc, addDoc, serverTimestamp } from './fb.js';

const $ = (id) => document.getElementById(id);
const SCREENS = ['loading', 'note', 'join', 'wait', 'turn', 'watch', 'end'];
const TEAMS = ['A', 'B'];
const LOCK_MS = 2000, CORRECT_MS = 1200, PENDING_MS = 8000;
const code = (new URLSearchParams(location.search).get('g') || '').trim().toUpperCase();

let db, uid;
let game, players; // undefined until the first snapshot; game null = no such game
let seenGame = false;
let pending = null; // {qn, prevAt, timer}: an answer sent, waiting for the teacher screen
let lockUntil = 0, correctUntil = 0, joining = false;
let shown = null; // the question on screen: {key: 'seed:team:qn', team, qn}
let lockedKey = ''; // the wrong result (last[team].at) that set the lock

const atKey = (last) => (last ? String(last.at) : '');
const teamOf = (g, id) => TEAMS.find((t) => g.order?.[t]?.includes(id)) || null;
const nickOf = (id) => String(players?.[id]?.nick ?? '').trim() || 'Your teammate';

function show(screen) {
  for (const s of SCREENS) $(s).hidden = s !== screen;
  document.body.dataset.screen = screen;
  $('rope').toggleAttribute('hidden', !['watch', 'end'].includes(screen)); // an SVG has no .hidden
}
function note(text) {
  $('note').textContent = text;
  show('note');
}

// ---------- start ----------
async function boot() {
  teamColours();
  if (!/^[A-HJ-NP-Z]{4}$/.test(code)) return note('Game not found. Check the code.');
  try {
    ({ db } = initFirebase());
  } catch (e) {
    return note(e.message === 'NO_CONFIG' ? 'Not set up yet. Tell your teacher.' : 'Something went wrong. Tell your teacher.');
  }
  uid = await signInStudent();
  document.body.dataset.uid = uid;
  const lost = (e) => { console.warn(e); note('No connection. Check the Wi-Fi. Reload the page.') };
  onSnapshot(doc(db, 'games', code), (snap) => {
    const oldSeed = game?.seed;
    game = snap.exists() ? snap.data() : null;
    // A new seed is a new game, even if this iPad slept through "over" and Play again.
    if (game && oldSeed !== undefined && game.seed !== oldSeed) reset();
    if (game) seenGame = true;
    checkResult();
    render();
  }, lost);
  onSnapshot(collection(db, 'games', code, 'players'), (snap) => {
    players = {};
    snap.forEach((d) => { players[d.id] = d.data() });
    render();
  }, lost);
}

// ---------- what to show ----------
function render() {
  if (game === undefined || players === undefined) return show('loading');
  if (game === null) return note(seenGame ? 'This game is over.' : 'Game not found. Check the code.');
  const me = players[uid];
  const team = teamOf(game, uid) || me?.team;
  $('me').hidden = !me;
  if (me) $('me').textContent = `Team ${team} · ${String(me.nick).trim()}`;
  $('me').className = `me t${team}`;
  setRope();

  if (game.status === 'over') {
    reset(); // "Play again" starts at question 0 again, with a new seed
    return me ? renderEnd(team) : note('This game is over.');
  }
  if (!me) {
    reset();
    if (game.status === 'paused') return note('Paused. Wait for your teacher.');
    return renderJoin();
  }
  if (game.status === 'paused') return note('Paused. Wait for your teacher.');
  // Show "Correct!" for a moment before the turn moves on.
  if (correctUntil > Date.now()) return show('turn');
  if (game.status === 'lobby' || !teamOf(game, uid)) {
    $('waitTeam').textContent = `You're on Team ${team}!`;
    $('waitTeam').className = `team t${team}`;
    $('waitMsg').textContent = 'Waiting for the teacher…';
    return show('wait');
  }
  const turnUid = game.turn?.[team];
  if (turnUid === uid && game.cur?.[team]) return renderTurn(team);
  shown = null;
  $('watchMsg').textContent = turnUid ? `${nickOf(turnUid)}'s turn. Help your teammate!` : 'Wait for your teacher.';
  show('watch');
}

// Forget the question on screen and any answer in flight.
function reset() {
  if (pending) clearTimeout(pending.timer);
  pending = null;
  shown = null;
  lockUntil = correctUntil = 0;
}

function renderJoin() {
  if (document.body.dataset.screen !== 'join') {
    $('joinFb').textContent = '';
    $('bJoin').disabled = false;
  }
  show('join');
}

function renderTurn(team) {
  const cur = game.cur[team], key = `${game.seed}:${team}:${cur.qn}`;
  if (shown?.key !== key) {
    shown = { key, team, qn: cur.qn, seed: game.seed };
    $('qcat').textContent = game.cats?.[cur.cat] ?? '';
    $('qtext').textContent = cur.text;
    let fig = '';
    if (cur.pic) try { fig = window.pic(JSON.parse(cur.pic)) } catch (e) { console.warn(e) } // pic() escapes its labels
    $('qpic').innerHTML = fig;
    $('qpic').hidden = !fig;
    $('ans').value = '';
    $('fb').textContent = '';
    $('fb').className = 'fb';
  }
  if (!pending) lockFromLast(team);
  const wasHidden = document.body.dataset.screen !== 'turn';
  show('turn');
  setSubmit();
  if (wasHidden) $('ans').focus({ preventScroll: true });
}

// After a reload, a wrong answer from just now still locks Submit (the teacher screen would ignore it).
function lockFromLast(team) {
  const last = game.last?.[team], cur = game.cur[team];
  if (!last || last.ok || last.qn !== cur.qn || atKey(last) === lockedKey) return;
  lockedKey = atKey(last);
  const left = Math.min(LOCK_MS, LOCK_MS - (Date.now() - last.at)); // the clocks can differ a little
  if (!(left > 0)) return;
  lockUntil = Math.max(lockUntil, Date.now() + left);
  $('fb').textContent = 'Try again';
  $('fb').className = 'fb no';
  setTimeout(setSubmit, left + 20);
}

function renderEnd(team) {
  const w = game.winner;
  $('endMsg').textContent = w === 'tie' ? "It's a tie!" : w === team ? 'Your team wins!' : `Team ${w} wins!`;
  $('endSub').textContent = w === 'tie' || w === team ? 'Great job!' : 'Good try!';
  show('end');
}

// A small rope: Team A pulls left (rope > 0), Team B right.
function setRope() {
  const m = game.margin || 5, r = Math.max(-m, Math.min(m, game.rope || 0)), step = 160 / m;
  let ticks = '';
  for (let k = -m; k <= m; k++) if (k) ticks += `<line class="tick" x1="${200 + k * step}" y1="62" x2="${200 + k * step}" y2="72"/>`;
  const x = 200 - r * step;
  $('rope').innerHTML = `<line class="track" x1="40" y1="67" x2="360" y2="67"/>${ticks}`
    + '<line class="mid" x1="200" y1="10" x2="200" y2="76"/>'
    + '<line class="cord" x1="20" y1="44" x2="380" y2="44"/>'
    + '<text class="lab flagA" x="6" y="22">A</text><text class="lab flagB" x="394" y="22" text-anchor="end">B</text>'
    + `<g class="knot" style="transform:translateX(${x - 200}px)"><circle cx="200" cy="44" r="11" fill="#8a6636" stroke="#5e4322" stroke-width="3"/></g>`;
  $('rope').setAttribute('aria-label', r === 0 ? 'Rope in the middle' : `Rope ${Math.abs(r)} of ${m} steps toward Team ${r > 0 ? 'A' : 'B'}`);
}

// ---------- join ----------
$('fJoin').addEventListener('submit', async (e) => {
  e.preventDefault();
  const nick = $('nick').value.trim().slice(0, 12);
  if (!nick) { $('joinFb').textContent = 'Type a nickname.'; return $('nick').focus() }
  if (joining || !game || !['lobby', 'playing'].includes(game.status)) return;
  joining = true;
  $('bJoin').disabled = true;
  $('joinFb').textContent = '';
  // A first guess at the team; the teacher screen decides and may change it.
  const o = game.order || { A: [], B: [] };
  const team = o.B.length < o.A.length ? 'B' : 'A';
  try {
    await setDoc(doc(db, 'games', code, 'players', uid), { nick, team, at: serverTimestamp(), expireAt: game.expireAt });
  } catch (err) {
    console.warn(err);
    $('joinFb').textContent = 'Could not join. Try again.';
    $('bJoin').disabled = false;
  } finally { joining = false }
});

// ---------- answer ----------
function setSubmit() {
  const now = Date.now();
  $('bSubmit').disabled = !!pending || now < lockUntil || now < correctUntil;
}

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
  });
}

$('fAns').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = $('ans').value.trim().slice(0, 40);
  const team = players?.[uid]?.team;
  const now = Date.now();
  if (!text || pending || now < lockUntil || now < correctUntil || !game || game.status !== 'playing') return;
  if (!team || game.turn?.[team] !== uid || !game.cur?.[team]) return;
  // Answer the question on screen, and only if it is still the team's current one.
  const qn = shown?.qn;
  if (!shown || shown.team !== team || shown.seed !== game.seed || qn !== game.cur[team].qn) return;
  pending = { qn, team, prevAt: atKey(game.last?.[team]) };
  // If the teacher screen never answers (it ignored the answer), let them try again.
  pending.timer = setTimeout(() => {
    pending = null;
    $('fb').textContent = 'Try again.';
    $('fb').className = 'fb no';
    setSubmit();
  }, PENDING_MS);
  $('fb').textContent = 'Checking…';
  $('fb').className = 'fb';
  setSubmit();
  try {
    await addDoc(collection(db, 'games', code, 'subs'), { uid, team, qn, text, at: serverTimestamp(), expireAt: game.expireAt });
  } catch (err) {
    console.warn(err);
    clearTimeout(pending?.timer);
    pending = null;
    $('fb').textContent = 'Not sent. Try again.';
    setSubmit();
  }
});

// The teacher screen writes last[team] = {qn, ok, at} for each answer it checks.
function checkResult() {
  if (!pending || !game) return;
  const last = game.last?.[pending.team];
  if (!last || last.qn !== pending.qn || atKey(last) === pending.prevAt) {
    // The question or the turn moved on without our answer (skipped): forget it.
    if (game.cur?.[pending.team]?.qn !== pending.qn || game.turn?.[pending.team] !== uid) {
      done();
      $('fb').textContent = '';
    }
    return;
  }
  done();
  if (last.ok) {
    correctUntil = Date.now() + CORRECT_MS;
    $('fb').textContent = 'Correct!';
    $('fb').className = 'fb ok';
    setTimeout(render, CORRECT_MS + 20);
    setTimeout(setSubmit, CORRECT_MS + 20);
  } else {
    lockedKey = atKey(last);
    lockUntil = Date.now() + LOCK_MS;
    $('fb').textContent = 'Try again';
    $('fb').className = 'fb no';
    const f = $('fAns');
    f.classList.remove('shake');
    void f.offsetWidth; // restart the animation
    f.classList.add('shake');
    $('ans').select();
    setTimeout(setSubmit, LOCK_MS + 20);
  }
  setSubmit();
  function done() { clearTimeout(pending.timer); pending = null }
}

// ---------- team B colour from the month's palette ----------
// Keep in sync with the teacher screen's team colours (a copy: this page may import only fb.js).
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v * (1 - t) + hex(b)[i] * t));
const lum = (h) => hex(h).map((v) => v / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) };
const readable = (c, to, bg) => { for (let t = 0; t <= 1; t += 0.03) { const k = mix(c, to, t); if (ratio(k, bg) >= 4.6) return k } return to };
function hue(h) {
  const [r, g, b] = hex(h).map((v) => v / 255), mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
  if (!d) return null;
  const x = mx === r ? (g - b) / d : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (x * 60 + 360) % 360;
}
function fromHue(h) {
  const f = (n) => { const k = (n + h / 30) % 12; return 0.36 - 0.18 * Math.max(-1, Math.min(k - 3, 9 - k, 1)) };
  return toHex([f(0), f(8), f(4)].map((v) => v * 255));
}
function teamColours() {
  const c = typeof THEMES !== 'undefined' && THEMES[new Date().getMonth() + 1]?.colors;
  if (!Array.isArray(c) || c.length !== 6 || !c.every((h) => /^#[0-9a-f]{6}$/i.test(h))) return;
  const h1 = hue(c[0]);
  if (h1 === null) return;
  const dist = (h) => (h === null ? 0 : Math.min(Math.abs(h - h1), 360 - Math.abs(h - h1)));
  const best = c.slice(1).reduce((a, b) => (dist(hue(b)) > dist(hue(a)) ? b : a));
  const base = dist(hue(best)) >= 70 ? best : fromHue((h1 + 160) % 360);
  const r = document.documentElement.style;
  r.setProperty('--tb', readable(base, '#000000', '#ffffff'));
  r.setProperty('--tb-ink', `light-dark(${readable(base, '#000000', '#fdf9f2')}, ${readable(base, '#ffffff', '#28201e')})`);
}

boot().catch((e) => { console.warn(e); note('No connection. Check the Wi-Fi. Reload the page.') });
