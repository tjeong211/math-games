// The student's maze picture, "raised walls" look: pure SVG strings, no DOM, no Firebase, no answers.
// Draws what the teacher page stores as the player's view (engine view()):
//   { w, h, shape, mask, start, exit, cell, open, cells: { walked cell: opening bits U1 R2 D4 L8 } }
// Walked cells show their floor and walls; the rest of the shape is fog (no inner walls). The outline of
// the shape and the exit flag always show. Colours come from CSS classes (maze/css/join.css).
//
//   mazeParts(view, { at, pick, id }) -> { viewBox, board, token }   board and token are SVG markup
//       at: the cell to put the explorer on (default view.cell); pick: a direction to point at;
//       id: prefix for the fog pattern's id (one per page).
//   mazeSvg(view, opts) -> '<svg …>' with both parts.
export const S = 10; // one cell, in SVG units
const W = 3.2; // wall thickness
const BIT = { U: 1, R: 2, D: 4, L: 8 };
const n = (v) => +v.toFixed(2);

export function mazeParts(v, { at = v?.cell, pick = null, id = 'mz' } = {}) {
  const w = v.w | 0, h = v.h | 0, mask = String(v.mask);
  const isIn = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === '1';
  const bits = new Map();
  for (const [c, b] of Object.entries(v.cells || {})) {
    const k = Number(c);
    if (Number.isInteger(k) && mask[k] === '1') bits.set(k, Number(b) | 0);
  }
  let floor = '', fog = '', edge = '', wall = '';
  const sq = (x, y) => `M${x * S} ${y * S}h${S}v${S}h-${S}z`;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isIn(x, y)) continue;
      const c = y * w + x, X = x * S, Y = y * S, mine = bits.get(c);
      if (mine === undefined) fog += sq(x, y); else floor += sq(x, y);
      // Each side once: top and left always from this cell, right and bottom only at the outline.
      const side = (dir, nx, ny, seg) => {
        if (!isIn(nx, ny)) { edge += seg; return }
        if (dir === 'R' || dir === 'D') return; // the neighbour draws it as its L or U
        const other = bits.get(ny * w + nx);
        const known = mine !== undefined ? !(mine & BIT[dir]) : other !== undefined ? !(other & BIT[dir === 'U' ? 'D' : 'R']) : null;
        if (known) wall += seg;
      };
      side('U', x, y - 1, `M${X} ${Y}H${X + S}`);
      side('L', x - 1, y, `M${X} ${Y}V${Y + S}`);
      side('R', x + 1, y, `M${X + S} ${Y}V${Y + S}`);
      side('D', x, y + 1, `M${X} ${Y + S}H${X + S}`);
    }
  }
  const pad = W, drop = S * 0.16;
  const viewBox = `${-pad} ${-pad} ${w * S + 2 * pad} ${h * S + 2 * pad + drop}`;
  const mid = (c) => `translate(${(c % w) * S + S / 2} ${Math.floor(c / w) * S + S / 2})`;
  const fid = `${String(id).replace(/[^\w-]/g, '')}-fog`;
  const walls = (cls, extra = '') => `<path class="${cls}" d="${wall}"${extra}/><path class="${cls.replace('wall', 'edge')}" d="${edge}"${extra}/>`;
  const exit = Number.isInteger(v.exit) ? `<g class="exit" transform="${mid(v.exit)}">`
    + `<ellipse class="base" cy="3.3" rx="2.9" ry="1"/><path class="pole" d="M-1.6 3.3V-3.9"/>`
    + `<path class="flag" d="M-1.6 -4.1L3.6 -2.3L-1.6 -0.5Z"/></g>` : '';
  const board = `<defs><pattern id="${fid}" width="${S / 3}" height="${S / 3}" patternUnits="userSpaceOnUse">`
    + `<rect class="fogb" width="${S / 3}" height="${S / 3}"/><circle class="fogd" cx="${S / 6}" cy="${S / 6}" r="${n(S * 0.055)}"/></pattern></defs>`
    + `<path class="floor" d="${floor}"/><path class="fog" d="${fog}" fill="url(#${fid})"/>`
    + `<g class="walls" fill="none" stroke-width="${W}" stroke-linecap="square">`
    + `<g class="shadow" transform="translate(0 ${n(drop)})">${walls('wall')}</g>`
    + `<g class="main">${walls('wall')}</g>`
    + `<g class="hi" stroke-width="${n(W * 0.36)}" transform="translate(0 ${n(-W * 0.2)})">${walls('wall')}</g></g>${exit}`;
  const arrow = BIT[pick] ? `<g class="pick" transform="rotate(${{ U: 0, R: 90, D: 180, L: 270 }[pick]})"><path d="M-2.2 -6.4L0 -8.6L2.2 -6.4"/></g>` : '';
  const token = Number.isInteger(at) && at >= 0 ? `<g class="tok" transform="${mid(at)}">${arrow}`
    + `<ellipse class="tshadow" cy="3.2" rx="3.1" ry="0.9"/><circle class="body" r="3.5"/>`
    + `<circle class="eye" cx="-1.15" cy="-0.6" r="0.95"/><circle class="eye" cx="1.15" cy="-0.6" r="0.95"/>`
    + `<circle class="pupil" cx="-1" cy="-0.45" r="0.45"/><circle class="pupil" cx="1.3" cy="-0.45" r="0.45"/>`
    + `<path class="shine" d="M-2.2 -2.1A2.7 2.7 0 0 1 -0.4 -3"/></g>` : '';
  return { viewBox, board, token };
}

export function mazeSvg(v, opts = {}) {
  if (!v || !v.mask) return '';
  const { viewBox, board, token } = mazeParts(v, opts);
  return `<svg class="mz" viewBox="${viewBox}" role="img" aria-label="Your maze">${board}${token}</svg>`;
}
