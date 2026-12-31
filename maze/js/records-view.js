// Records (#records or #records/<class id>): one class's table, a student's game history, Copy.
import { doc, collection, query, where, getDocs, deleteDoc } from '../../tug/js/fb.js';
import { recordsTable, tableText } from './records.js';
import { TOPICS, topicLabel } from './topics.js';
import { $, el, msg, report, twoTap } from './ui.js';

// date: 'YYYY-MM-DD' (read as a local day, not UTC) or a time in milliseconds.
const day = (date) => new Date(/^\d{4}-\d\d-\d\d$/.test(date) ? `${date}T12:00` : date)
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function initRecords({ db, show }) {
  let table = { topics: [], rows: [] }, classId = null, loads = 0;
  let disarmDelete = () => {};

  const cell = (c) => (c
    ? el('td', {},
      el('span', { className: 'lv' }, `Lv ${c.level}`, el('span', { className: 'stars' }, `★ ${c.stars}`)),
      el('span', { className: 'gr' }, `Best ${c.bestGrade}%`, c.badge && el('span', { className: 'badge' }, 'Badge')))
    : el('td', { className: 'nil' }, '–'));

  function render() {
    const { topics, rows } = table;
    const units = [...new Set(topics.map((t) => t.unit))];
    const name = el('th', { className: 'name', rowSpan: 2, scope: 'col' }, 'Name');
    $('recTable').tHead.replaceChildren(...(topics.length ? [
      el('tr', {}, name, ...units.map((u) => el('th', { className: 'unit-h', colSpan: topics.filter((t) => t.unit === u).length }, `Unit ${u}`))),
      el('tr', {}, ...topics.map((t) => el('th', { scope: 'col' }, t.name))),
    ] : [el('tr', {}, el('th', { className: 'name', scope: 'col' }, 'Name'), el('th', {}, 'No games yet'))]));
    $('recTable').tBodies[0].replaceChildren(...rows.map((r) => {
      const who = el('button', { type: 'button', className: 'who' }, r.name);
      who.onclick = () => openHistory(r);
      const tr = el('tr', {},
        el('th', { className: 'name', scope: 'row' }, who, !r.onRoster && el('span', { className: 'off' }, 'not on the roster')),
        ...(topics.length ? topics.map((t) => cell(r.cells[t.id])) : [el('td', { className: 'nil' }, '–')]));
      tr.dataset.key = r.key;
      return tr;
    }));
  }

  function openHistory(row) {
    const labels = new Map(TOPICS.map((t) => [t.id, topicLabel(t)]));
    const history = [...(row.record?.history ?? [])].reverse(); // newest first
    $('histName').textContent = row.name;
    $('histBody').replaceChildren(...history.map((h) => el('tr', {}, ...[
      day(h.date), labels.get(h.topicId) ?? h.topicId, `${h.right} / ${h.tried}`, h.escaped, `★ ${h.stars}`, `Lv ${h.level}`, `${h.grade}%`,
    ].map((v) => el('td', {}, String(v))))));
    if (!history.length) $('histBody').replaceChildren(el('tr', {}, el('td', { colSpan: 7, className: 'nil' }, 'No games yet.')));
    disarmDelete();
    $('bDelRec').hidden = !row.record;
    $('histError').hidden = true;
    disarmDelete = twoTap($('bDelRec'), 'Tap again to delete', async () => {
      try {
        await deleteDoc(doc(db, 'records', row.key));
      } catch (e) { // the message bar is behind the dialog
        console.warn(e);
        $('histError').textContent = `Could not delete: ${e.code || e.message}. Check the internet connection.`;
        $('histError').hidden = false;
        return;
      }
      $('history').close();
      await load(classId);
    });
    $('history').showModal();
  }

  async function load(id) {
    const mine = ++loads;
    const classes = (await getDocs(collection(db, 'rosters'))).docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const klass = classes.find((c) => c.id === id) ?? classes[0];
    const records = klass
      ? (await getDocs(query(collection(db, 'records'), where('classId', '==', klass.id)))).docs.map((d) => ({ ...d.data(), key: d.id }))
      : [];
    if (mine !== loads || !location.hash.startsWith('#records')) return;
    classId = klass?.id ?? null;
    $('recClass').replaceChildren(...classes.map((c) => el('option', { value: c.id, selected: c.id === classId }, c.name)));
    table = recordsTable(klass?.students ?? [], records, TOPICS);
    render();
    const empty = !klass ? 'No classes yet. Add one under Classes.' : !table.rows.length ? 'This class has no students yet.' : '';
    $('recEmpty').textContent = empty;
    $('recEmpty').hidden = !empty;
    $('sheet').hidden = $('recHint').hidden = !!empty;
    $('bCopy').disabled = !!empty;
    show('records', 'Records');
  }

  $('recClass').onchange = () => { location.hash = `records/${$('recClass').value}` };
  $('bClose').onclick = () => $('history').close();
  $('history').addEventListener('close', () => disarmDelete());
  $('bCopy').onclick = async () => {
    const text = tableText(table);
    try {
      await navigator.clipboard.writeText(text);
      $('copyNote').textContent = 'Copied. Paste it into a spreadsheet.';
    } catch (e) {
      console.warn(e);
      $('copyBox').value = text;
      $('copyBox').hidden = false;
      $('copyBox').select();
      msg('Copy did not work here. The text is selected below: copy it by hand.');
    }
  };

  return (id) => {
    $('copyNote').textContent = '';
    $('copyBox').hidden = true;
    return load(id).catch(report);
  };
}
