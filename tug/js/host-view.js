// Teacher screen: drawing only (no Firebase). Nicknames always go in with textContent.
import { elapsedMs } from './game.js';

export const $ = (id) => document.getElementById(id);
const SCREENS = ['signin', 'setup', 'lobby', 'play', 'end'];
export const LEVELS = { b: 'Beginner', r: 'Intermediate', h: 'Expert' };

export function show(screen) {
  for (const s of SCREENS) $(s).hidden = s !== screen;
  const big = screen === 'signin' || screen === 'setup';
  $('hero').hidden = !big;
  $('top').hidden = big;
  $('clock').hidden = screen !== 'play';
}

export function msg(text) {
  $('msg').textContent = text || '';
  $('msg').hidden = !text;
}

export const nickOf = (players, uid) => String(players[uid]?.nick ?? '(left)').trim() || '?';
export const other = (team) => (team === 'A' ? 'B' : 'A');

// ---------- set up ----------
export function renderSetup(s, units, ready) {
  $('units').replaceChildren(...units.map((u) => {
    const b = el('button', 'unit');
    b.type = 'button';
    b.dataset.u = u.n;
    b.disabled = !ready[u.n];
    b.setAttribute('aria-pressed', String(u.n === s.unit));
    b.append(el('b', '', `Unit ${u.n}`), el('span', '', u.name), el('small', '', ready[u.n] ? u.topics : 'Coming soon'));
    return b;
  }));
  document.querySelectorAll('.lvl').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.l === s.level)));
  document.querySelectorAll('#times button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.m === s.minutes)));
  $('mVal').textContent = s.margin;
  $('mDown').disabled = s.margin <= 3;
  $('mUp').disabled = s.margin >= 10;
}

// ---------- lobby ----------
export function renderQr(qrcode, url) {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true, alt: 'QR code to join the game' });
  $('link').textContent = url;
}

export function renderRoster(ol, game, players, withTurn) {
  const team = ol.dataset.team, uids = game.order[team];
  if (!uids.length) {
    const li = el('li', 'empty', 'No one yet');
    ol.replaceChildren(li);
    return;
  }
  ol.replaceChildren(...uids.map((uid) => {
    const li = el('li');
    li.draggable = true;
    li.dataset.uid = uid;
    if (withTurn && game.turn?.[team] === uid) li.classList.add('now');
    const nick = nickOf(players, uid);
    const mv = el('button', 'mv', '⇄');
    mv.type = 'button';
    mv.setAttribute('aria-label', `Move ${nick} to Team ${other(team)}`);
    const rm = el('button', 'rm', '✕');
    rm.type = 'button';
    rm.setAttribute('aria-label', `Remove ${nick}`);
    li.append(el('span', 'nick', nick), mv, rm);
    return li;
  }));
}

export function renderLobby(game, players, ok) {
  renderRoster($('teamA'), game, players, false);
  renderRoster($('teamB'), game, players, false);
  $('nA').textContent = `(${game.order.A.length})`;
  $('nB').textContent = `(${game.order.B.length})`;
  $('bStart').disabled = !ok;
  $('startHint').hidden = ok;
}

// Drag a name up or down its own team. onMove(team, newOrder).
export function enableDrag(ol, onMove) {
  let dragged = null;
  ol.addEventListener('dragstart', (e) => {
    dragged = e.target.closest('li[data-uid]');
    if (!dragged) return;
    dragged.classList.add('drag');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragged.dataset.uid);
  });
  ol.addEventListener('dragover', (e) => {
    if (!dragged) return;
    e.preventDefault();
    ol.querySelectorAll('.over').forEach((x) => x.classList.remove('over'));
    e.target.closest('li[data-uid]')?.classList.add('over');
  });
  ol.addEventListener('dragend', () => {
    ol.querySelectorAll('.drag,.over').forEach((x) => x.classList.remove('drag', 'over'));
    dragged = null;
  });
  ol.addEventListener('drop', (e) => {
    e.preventDefault();
    if (!dragged) return;
    const target = e.target.closest('li[data-uid]');
    const ids = [...ol.querySelectorAll('li[data-uid]')].map((li) => li.dataset.uid).filter((id) => id !== dragged.dataset.uid);
    const at = target && target !== dragged ? ids.indexOf(target.dataset.uid) : ids.length;
    ids.splice(at, 0, dragged.dataset.uid);
    onMove(ol.dataset.team, ids);
  });
}

// ---------- play ----------
const X0 = 500, HALF = 400; // rope ends at 100 and 900 in the SVG
let ropeMargin = null;

function drawRope(margin) {
  const step = HALF / margin;
  let g = '<line class="track" x1="100" y1="132" x2="900" y2="132"/>';
  for (let k = -margin; k <= margin; k++) {
    const x = X0 + k * step;
    g += k === 0 ? `<line class="mid" x1="${x}" y1="20" x2="${x}" y2="150"/>` : `<line class="tick" x1="${x}" y1="122" x2="${x}" y2="142"/>`;
  }
  g += '<line class="cord" x1="70" y1="95" x2="930" y2="95"/><line class="cord2" x1="70" y1="95" x2="930" y2="95"/>';
  g += '<line class="pole" x1="60" y1="12" x2="60" y2="160"/><path class="flagA" d="M62 14 L130 34 L62 54 Z"/>';
  g += '<line class="pole" x1="940" y1="12" x2="940" y2="160"/><path class="flagB" d="M938 14 L870 34 L938 54 Z"/>';
  g += '<text class="lab" x="150" y="40" text-anchor="start">Team A</text><text class="lab" x="850" y="40" text-anchor="end">Team B</text>';
  g += `<g class="knot" id="knot"><path d="M${X0 - 10} 98 L${X0 + 10} 98 L${X0 + 4} 150 L${X0 - 4} 150 Z" fill="var(--ink)"/><circle cx="${X0}" cy="95" r="17" fill="#8a6636" stroke="#5e4322" stroke-width="3"/></g>`;
  $('rope').innerHTML = g;
  ropeMargin = margin;
}

export function setRope(rope, margin) {
  if (ropeMargin !== margin) drawRope(margin);
  // Team A pulls left (rope > 0), Team B right.
  $('knot').style.transform = `translateX(${-rope * (HALF / margin)}px)`;
  $('rope').setAttribute('aria-label', rope === 0 ? 'Rope in the middle' : `Rope ${Math.abs(rope)} of ${margin} steps toward Team ${rope > 0 ? 'A' : 'B'}`);
}

function renderSide(team, game, players) {
  const cur = game.cur?.[team], up = $('up' + team), uid = game.turn?.[team];
  $('score' + team).textContent = game.score?.[team] ?? 0;
  up.replaceChildren();
  if (uid) {
    up.append('Up now: ', el('b', '', nickOf(players, uid)));
    const last = game.last?.[team];
    if (last && !last.ok && cur && last.qn === cur.qn) up.append(el('span', 'try', 'Trying again'));
  } else up.append('No players on this team');
  const card = $('q' + team);
  if (!cur) return card.replaceChildren();
  const fig = el('div', 'fig');
  if (cur.pic) fig.innerHTML = window.pic(JSON.parse(cur.pic)); // pic() escapes its labels
  card.replaceChildren(el('div', 'qcat', `Question ${cur.qn + 1} · ${game.cats?.[cur.cat] ?? ''}`), el('div', 'qtext', cur.text), fig);
}

export function renderPlay(game, players) {
  setRope(game.rope, game.margin);
  renderSide('A', game, players);
  renderSide('B', game, players);
  renderRoster($('playA'), game, players, true);
  renderRoster($('playB'), game, players, true);
  const paused = game.status === 'paused';
  $('bPause').textContent = paused ? 'Resume' : 'Pause';
  $('bSkipA').disabled = !game.order.A.length;
  $('bSkipB').disabled = !game.order.B.length;
}

export function renderClock(game, now) {
  const left = Math.max(0, game.limitSec * 1000 - elapsedMs(game, now));
  const s = Math.ceil(left / 1000);
  $('timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('clock').classList.toggle('paused', game.status === 'paused');
  $('clock').querySelector('.lbl').textContent = game.status === 'paused' ? 'Paused' : 'Time left';
}

// ---------- end ----------
export function renderEnd(game, ok) {
  $('winner').textContent = game.winner === 'tie' ? "It's a tie!" : `Team ${game.winner} wins!`;
  $('final').textContent = `Team A ${game.score?.A ?? 0} · Team B ${game.score?.B ?? 0} right answers`;
  $('endHint').textContent = ok ? 'Play again keeps the teams. Finish deletes this game’s data.'
    : 'A team has no players, so Play again goes back to the lobby. Finish deletes this game’s data.';
}

// ---------- team B colour from the month's palette ----------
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
function fromHue(h) { // a calm mid colour of that hue
  const f = (n) => { const k = (n + h / 30) % 12; return 0.36 - 0.18 * Math.max(-1, Math.min(k - 3, 9 - k, 1)) };
  return toHex([f(0), f(8), f(4)].map((v) => v * 255));
}

export function teamColours() {
  const c = typeof THEMES !== 'undefined' && THEMES[new Date().getMonth() + 1]?.colors;
  if (!Array.isArray(c) || c.length !== 6 || !c.every((h) => /^#[0-9a-f]{6}$/i.test(h))) return;
  const h1 = hue(c[0]);
  if (h1 === null) return;
  const dist = (h) => (h === null ? 0 : Math.min(Math.abs(h - h1), 360 - Math.abs(h - h1)));
  const best = c.slice(1).reduce((a, b) => (dist(hue(b)) > dist(hue(a)) ? b : a));
  const base = dist(hue(best)) >= 70 ? best : fromHue((h1 + 160) % 360);
  const tb = readable(base, '#000000', '#ffffff');
  const r = document.documentElement.style;
  r.setProperty('--tb', tb);
  r.setProperty('--tb-ink', `light-dark(${readable(base, '#000000', '#fdf9f2')}, ${readable(base, '#ffffff', '#28201e')})`);
}

function el(tag, cls = '', text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
