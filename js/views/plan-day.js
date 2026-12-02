import {
  getDay, renameDay, deleteDay, addExercise, updateExercise, deleteExercise, saveOrder, EXERCISE_SUGGESTIONS,
} from '../data.js';
import { topbar, icon, esc, sheet, confirmSheet, toast, errorMessage, parseNum, fmtNum } from '../ui.js';
import { dayNameSheet } from './plan.js';
import { startWorkout } from './training.js';

const restLabel = (s) => (s === 0 ? 'Keine Pause' : s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`);

function exerciseSheet(ex = null) {
  const v = ex || { name: '', sets: 3, reps: 10, weight: 0, rest_seconds: 90 };
  return sheet({
    title: ex ? 'Übung bearbeiten' : 'Neue Übung',
    html: `
      <form novalidate>
        <label class="field"><span>Übung</span>
          <input class="input" name="name" list="ex-suggest" maxlength="80" required ${ex ? '' : 'autofocus'}
            value="${esc(v.name)}" placeholder="z. B. Bankdrücken" autocomplete="off">
          <datalist id="ex-suggest">${EXERCISE_SUGGESTIONS.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        </label>
        <div class="field-row">
          <label class="field"><span>Sätze</span>
            <input class="input" name="sets" type="number" inputmode="numeric" min="1" max="20" value="${v.sets}"></label>
          <label class="field"><span>Wdh.</span>
            <input class="input" name="reps" type="number" inputmode="numeric" min="1" max="100" value="${v.reps}"></label>
          <label class="field"><span>Gewicht kg</span>
            <input class="input" name="weight" inputmode="decimal" value="${+v.weight || 0}"></label>
        </div>
        <label class="field"><span>Pause zwischen den Sätzen</span>
          <select class="input" name="rest">
            ${[0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300]
              .map(s => `<option value="${s}" ${s === +v.rest_seconds ? 'selected' : ''}>${restLabel(s)}</option>`).join('')}
          </select>
        </label>
        <p class="form-error" role="alert" hidden></p>
        <div class="sheet__actions">
          <button class="btn btn--block" type="submit">${ex ? 'Speichern' : 'Hinzufügen'}</button>
          ${ex ? `<button class="btn btn--block btn--danger" type="button" data-delete>${icon('trash')} Übung löschen</button>` : ''}
          <button class="btn btn--block btn--ghost" type="button" data-close>Abbrechen</button>
        </div>
      </form>`,
    onMount(el, close) {
      const f = el.querySelector('form');
      const err = el.querySelector('.form-error');
      el.querySelector('[data-delete]')?.addEventListener('click', () => close({ delete: true }));
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const data = {
          name: f.elements.name.value.trim(),
          sets: Math.round(parseNum(f.elements.sets.value)),
          reps: Math.round(parseNum(f.elements.reps.value)),
          weight: parseNum(f.elements.weight.value || '0'),
          rest_seconds: Number(f.elements.rest.value),
        };
        const problem =
          !data.name ? 'Bitte gib der Übung einen Namen.' :
          !(data.sets >= 1 && data.sets <= 20) ? 'Sätze: 1 bis 20.' :
          !(data.reps >= 1 && data.reps <= 100) ? 'Wiederholungen: 1 bis 100.' :
          !(data.weight >= 0 && data.weight <= 1000) ? 'Gewicht: 0 bis 1000 kg (0 = Körpergewicht).' : '';
        if (problem) { err.textContent = problem; err.hidden = false; return; }
        data.weight = Math.round(data.weight * 100) / 100;
        close(data);
      });
    },
  });
}

export const exerciseMeta = (e) =>
  `${e.sets} × ${e.reps}${+e.weight ? ` · ${fmtNum(e.weight, 2)} kg` : ' · Körpergewicht'}${+e.rest_seconds ? ` · Pause ${restLabel(+e.rest_seconds)}` : ''}`;

export async function render(el, [dayId], { navigate }) {
  const day = await getDay(dayId);
  if (!day) {
    el.innerHTML = topbar({ title: 'Nicht gefunden', back: '#/plan' }) + '<div class="empty">Dieser Trainingstag existiert nicht mehr.</div>';
    return;
  }
  const list = day.exercises;

  const draw = () => {
    el.innerHTML = `
      ${topbar({
        title: day.name, back: '#/plan',
        sub: `${list.length} Übung${list.length === 1 ? '' : 'en'}`,
        actions: `<button class="icon-btn" data-rename aria-label="Umbenennen">${icon('edit')}</button>`,
      })}
      ${list.length ? `<div class="stack">${list.map((e, i) => `
        <div class="card ex-item">
          <span class="ex-item__num">${i + 1}</span>
          <button class="ex-item__body" data-edit="${e.id}" style="background:none;border:0;text-align:left;padding:4px 0">
            <div class="ex-item__name">${esc(e.name)}</div>
            <div class="ex-item__meta">${exerciseMeta(e)}</div>
          </button>
          <div class="ex-item__order">
            <button data-move="-1" data-i="${i}" aria-label="${esc(e.name)} nach oben" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
            <button data-move="1" data-i="${i}" aria-label="${esc(e.name)} nach unten" ${i === list.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
          </div>
        </div>`).join('')}</div>
        <p class="muted small center mt-s">Tippe auf eine Übung, um sie zu bearbeiten oder zu löschen.</p>` : `
        <div class="empty"><strong>Noch keine Übungen</strong>Füge die erste Übung für „${esc(day.name)}“ hinzu.</div>`}

      <button class="btn btn--block btn--ghost mt" data-add>${icon('plus')} Übung hinzufügen</button>
      ${list.length ? `<button class="btn btn--block btn--lg mt-s" data-start>${icon('play')} Training starten</button>` : ''}
      <button class="btn btn--block btn--text mt" data-delete-day>${icon('trash')} Trainingstag löschen</button>`;
  };
  draw();

  let busy = false;
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t || busy) return;
    busy = true;
    try {
      if (t.hasAttribute('data-add')) {
        const data = await exerciseSheet();
        if (!data) return;
        const position = list.length ? Math.max(...list.map(x => x.position)) + 1 : 0;
        list.push(await addExercise(day.id, data, position));
        draw();
        toast('Übung hinzugefügt');
      } else if (t.dataset.edit) {
        const ex = list.find(x => x.id === t.dataset.edit);
        const data = await exerciseSheet(ex);
        if (!data) return;
        if (data.delete) {
          if (!await confirmSheet({ title: `„${ex.name}“ löschen?`, text: 'Bisherige Trainings mit dieser Übung bleiben erhalten.', ok: 'Löschen', danger: true })) return;
          await deleteExercise(ex.id);
          list.splice(list.indexOf(ex), 1);
          draw();
          await saveOrder('plan_exercises', list);
          toast('Übung gelöscht');
        } else {
          Object.assign(ex, await updateExercise(ex.id, data));
          draw();
        }
      } else if (t.dataset.move) {
        const dir = Number(t.dataset.move);
        const i = Number(t.dataset.i), j = i + dir;
        if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        draw();
        (el.querySelector(`[data-i="${j}"][data-move="${dir}"]:not(:disabled)`) || el.querySelector(`[data-i="${j}"][data-move]:not(:disabled)`))?.focus();
        await saveOrder('plan_exercises', list);
      } else if (t.hasAttribute('data-rename')) {
        const name = await dayNameSheet({ title: 'Trainingstag umbenennen', value: day.name, ok: 'Speichern' });
        if (!name || name === day.name) return;
        await renameDay(day.id, name);
        day.name = name;
        draw();
      } else if (t.hasAttribute('data-delete-day')) {
        if (!await confirmSheet({
          title: `„${day.name}“ löschen?`, ok: 'Löschen', danger: true,
          text: 'Der Tag und seine Übungen werden aus dem Plan entfernt. Bereits absolvierte Trainings bleiben in deinem Verlauf.',
        })) return;
        await deleteDay(day.id);
        toast('Trainingstag gelöscht');
        navigate('/plan');
      } else if (t.hasAttribute('data-start')) {
        await startWorkout(day.id, navigate);
      }
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      busy = false;
    }
  });
}
