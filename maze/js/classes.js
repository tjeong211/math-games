// Classes: the list (#classes) and one class's roster (#classes/<id>). Student IDs are hashed here
// in the browser; only { key, name, hash } is ever written.
import { doc, collection, query, where, getDoc, getDocs, setDoc, deleteDoc, updateDoc, runTransaction } from '../../tug/js/fb.js';
import { parseRoster, hashId, mergeRoster } from './records.js';
import { $, el, report, twoTap } from './ui.js';

export function initClasses({ db, show }) {
  let klass = null; // the open class: { id, name, salt, students }
  let classes = [];

  const ref = (id) => doc(db, 'rosters', id);
  const load = async () => (await getDocs(collection(db, 'rosters'))).docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  function errors(list) {
    $('errors').replaceChildren(...list.map((text) => el('li', {}, text)));
    $('errors').hidden = !list.length;
    if (list.length) { note(''); $('errors').scrollIntoView({ block: 'nearest' }) }
  }
  function note(text) {
    $('note').textContent = text;
    $('note').hidden = !text;
  }

  // One write at a time per form, so a double tap cannot save twice.
  function onSubmit(id, action) {
    const form = $(id);
    let busy = false;
    form.onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      try { await action() } catch (err) { report(err) } finally { busy = false }
    };
  }

  // Change the students of the open class on a fresh read. fn(students) -> { students } | { errors }.
  async function change(fn) {
    const id = klass.id;
    const out = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref(id));
      if (!snap.exists()) return { errors: ['This class was deleted.'] };
      const result = fn(snap.data().students);
      if (!result.errors?.length) tx.update(ref(id), { students: result.students });
      return result;
    });
    if (klass?.id !== id) return out;
    errors(out.errors ?? []);
    if (!out.errors?.length) {
      klass.students = out.students;
      renderStudents();
    }
    return out;
  }
  const saved = (out) => !out.errors?.length;

  // ---------- the list ----------
  function renderList() {
    $('classList').replaceChildren(...classes.map((c) => el('a', { className: 'card', href: `#classes/${c.id}` },
      el('b', {}, c.name),
      el('small', {}, c.students.length === 1 ? '1 student' : `${c.students.length} students`))));
    if (!classes.length) $('classList').replaceChildren(el('p', { className: 'hint' }, 'No classes yet. Add your first one above.'));
  }

  const nameTaken = (name, except) => classes.some((c) => c.id !== except && c.name.toLowerCase() === name.toLowerCase());

  onSubmit('newClass', async () => {
    const name = $('newName').value.trim();
    if (!name) return $('newName').focus();
    classes = await load();
    if (nameTaken(name)) {
      $('newName').setCustomValidity(`You already have a class named ${name}.`);
      return $('newName').reportValidity();
    }
    const id = doc(collection(db, 'rosters')).id;
    const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    await setDoc(ref(id), { name, salt, students: [] });
    $('newName').value = '';
    location.hash = `classes/${id}`;
  });
  $('newName').oninput = () => $('newName').setCustomValidity('');

  // ---------- one class ----------
  function renderStudents() {
    const students = [...klass.students].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    $('count').textContent = `(${students.length})`;
    $('roster').replaceChildren(...students.map(studentRow));
    if (!students.length) $('roster').replaceChildren(el('tr', {}, el('td', { className: 'hint' }, 'No students yet. Paste your list on the right.')));
  }

  function studentRow(s) {
    const acts = el('td', { className: 'acts' });
    const buttons = () => {
      const reid = el('button', { type: 'button', className: 'btn reid', textContent: 'New ID' });
      const rm = el('button', { type: 'button', className: 'btn warn rm', textContent: 'Remove' });
      reid.onclick = edit;
      twoTap(rm, 'Tap again', async () => {
        await change((list) => ({ students: list.filter((x) => x.key !== s.key) }));
        note(`${s.name} was removed. Their records stay under Records until you delete them.`);
      });
      acts.replaceChildren(reid, rm);
    };
    const edit = () => {
      const input = el('input', { maxLength: 12, placeholder: 'New ID', autocomplete: 'off', spellcheck: false });
      input.setAttribute('aria-label', `New ID for ${s.name}`);
      const save = el('button', { type: 'button', className: 'btn primary save', textContent: 'Save' });
      const cancel = el('button', { type: 'button', className: 'btn', textContent: 'Cancel' });
      cancel.onclick = buttons;
      save.onclick = async () => {
        const { students: [one], errors: bad } = parseRoster(`x\t${input.value}`);
        if (!one) return errors(bad.map((b) => b.msg));
        save.disabled = true;
        try {
          const hash = await hashId(klass.salt, one.id);
          const out = await change((list) => {
            const other = list.find((x) => x.hash === hash && x.key !== s.key);
            return other ? { errors: [`That ID belongs to ${other.name}.`] }
              : { students: list.map((x) => (x.key === s.key ? { ...x, hash } : x)) };
          });
          if (saved(out)) note(`New ID saved for ${s.name}.`);
        } catch (e) { report(e) } finally { save.disabled = false }
      };
      input.onkeydown = (e) => { if (e.key === 'Enter') save.click() };
      acts.replaceChildren(input, save, cancel);
      input.focus();
    };
    buttons();
    const tr = el('tr', {}, el('td', { className: 'nm' }, s.name), acts);
    tr.dataset.key = s.key;
    return tr;
  }

  const hashed = (students) => Promise.all(students.map(async ({ name, id }) => ({ name, hash: await hashId(klass.salt, id) })));

  function confirmRenames(renames) {
    const dialog = $('renames');
    $('renList').replaceChildren(...renames.map((r) => el('li', {}, `${r.from} → ${r.to} (same ID)`)));
    dialog.returnValue = '';
    dialog.showModal();
    return new Promise((done) => dialog.addEventListener('close', () => done(dialog.returnValue === 'ok'), { once: true }));
  }

  onSubmit('pasteForm', async () => {
    const { students, errors: bad } = parseRoster($('paste').value);
    if (bad.length) return errors(bad.map((b) => `Line ${b.line}: ${b.msg}`));
    if (!students.length) return errors(['Paste at least one line first.']);
    errors([]);
    const open = klass;
    const pasted = await hashed(students);
    // Renames are shown first, on a fresh read; only those agreed to are then saved.
    const snap = await getDoc(ref(open.id));
    if (klass !== open) return;
    const preview = snap.exists() ? mergeRoster(snap.data().students, pasted) : null;
    const agreed = JSON.stringify(preview?.renames ?? []);
    if (preview && !preview.errors.length && preview.renames.length && !(await confirmRenames(preview.renames))) {
      errors([]);
      return note('Nothing was saved.');
    }
    if (klass !== open) return;
    const out = await change((list) => {
      const result = mergeRoster(list, pasted);
      return result.errors.length || JSON.stringify(result.renames) === agreed ? result
        : { errors: ['The class changed just now. Tap Save list again.'] };
    });
    if (!saved(out)) return;
    $('paste').value = '';
    note(`Saved: ${out.added} added, ${out.updated} changed.`);
  });

  onSubmit('addForm', async () => {
    const name = $('addName').value.trim(), id = $('addId').value.trim();
    if (!name || !id) return errors(['Type a name and a student ID.']);
    const { students, errors: bad } = parseRoster(`${name}\t${id}`);
    if (bad.length) return errors(bad.map((b) => b.msg));
    const [one] = await hashed(students);
    const out = await change((list) => {
      if (list.some((s) => s.name.toLowerCase() === one.name.toLowerCase())) return { errors: [`${one.name} is already in this class. Use New ID to change their ID.`] };
      const other = list.find((s) => s.hash === one.hash);
      return other ? { errors: [`That ID belongs to ${other.name}.`] } : mergeRoster(list, [one]);
    });
    if (!saved(out)) return;
    $('addName').value = $('addId').value = '';
    note(`${one.name} added.`);
    $('addName').focus();
  });

  onSubmit('renameForm', async () => {
    const name = $('cName').value.trim(), id = klass.id;
    if (!name) { $('cName').value = klass.name; return }
    classes = await load();
    if (nameTaken(name, id)) return errors([`You already have a class named ${name}.`]);
    await updateDoc(ref(id), { name });
    klass.name = name;
    errors([]);
    note('Class renamed.');
  });

  // ---------- delete a class ----------
  // Its records go with it, so the teacher has to type the class name.
  const recordsOf = (id) => getDocs(query(collection(db, 'records'), where('classId', '==', id)));
  const delError = (text) => {
    $('delError').textContent = text;
    $('delError').hidden = !text;
  };

  $('bDelClass').onclick = async () => {
    const open = klass;
    try {
      const n = (await recordsOf(open.id)).size;
      if (klass !== open || $('delClass').open) return;
      $('delCount').textContent = `${n === 1 ? '1 student in this class has' : `${n} students in this class have`} records. Deleting the class erases them and all their grades.`;
      $('delWant').textContent = open.name;
      $('delName').value = '';
      $('bDelYes').disabled = true;
      delError('');
      $('delClass').showModal();
    } catch (e) { report(e) }
  };
  $('delName').oninput = () => { $('bDelYes').disabled = $('delName').value !== klass?.name };
  $('bDelCancel').onclick = () => $('delClass').close();

  // Records first, so a failure leaves the class there to try again.
  onSubmit('delForm', async () => {
    if (!klass || $('delName').value !== klass.name) return;
    const { id } = klass;
    $('bDelYes').disabled = true;
    try {
      await Promise.all((await recordsOf(id)).docs.map((d) => deleteDoc(d.ref)));
      await deleteDoc(ref(id));
    } catch (e) {
      console.warn(e);
      $('bDelYes').disabled = false;
      return delError(`Could not delete: ${e.code || e.message}. Check the internet connection.`);
    }
    $('delClass').close();
    location.hash = 'classes';
  });

  return async (id) => {
    // Typed IDs never stay behind on the screen.
    for (const input of ['paste', 'addName', 'addId']) $(input).value = '';
    klass = null;
    errors([]);
    note('');
    if (id) {
      const snap = await getDoc(ref(id));
      if (location.hash !== `#classes/${id}`) return;
      if (!snap.exists()) { location.hash = 'classes'; return }
      klass = { id, ...snap.data() };
      $('cName').value = klass.name;
      renderStudents();
      return show('klass', 'Class roster');
    }
    classes = await load();
    if (location.hash !== '#classes') return;
    renderList();
    show('classes', 'Classes');
  };
}
