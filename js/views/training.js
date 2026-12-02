import { listDays, getDay, lastPerformance } from '../data.js';
import { getActive, saveActive, clearActive } from '../session.js';
import { topbar, icon, esc, confirmSheet, toast, errorMessage, fmtDuration } from '../ui.js';

// Baut den Trainingszustand aus dem Plan und startet das Live-Training.
export async function startWorkout(dayId, navigate) {
  const active = getActive();
  if (active) {
    const ok = await confirmSheet({
      title: 'Laufendes Training ersetzen?',
      text: `„${active.dayName}“ läuft noch. Wenn du ein neues Training startest, gehen die nicht gespeicherten Sätze verloren.`,
      ok: 'Neues Training starten', danger: true, cancel: 'Zurück',
    });
    if (!ok) return;
    clearActive();
  }
  const day = await getDay(dayId);
  if (!day || !day.exercises.length) { toast('Dieser Tag hat noch keine Übungen.', 'error'); return; }
  const lasts = await Promise.all(day.exercises.map(e => lastPerformance(e.name).catch(() => null)));
  saveActive({
    dayId: day.id,
    dayName: day.name,
    startedAt: new Date().toISOString(),
    slide: 0,
    exercises: day.exercises.map((e, i) => ({
      name: e.name,
      target: { sets: e.sets, reps: e.reps, weight: +e.weight },
      rest: +e.rest_seconds,
      last: lasts[i],
      sets: Array.from({ length: e.sets }, () => ({ weight: +e.weight, reps: e.reps, done: false })),
    })),
  });
  navigate('/training/live');
}

export async function render(el, _p, { navigate }) {
  const active = getActive();
  const days = await listDays();
  let tick;

  el.innerHTML = `
    ${topbar({ title: 'Training', sub: 'Wähle deinen Trainingstag' })}
    ${active ? `
      <a class="card card--tap list-item" href="#/training/live" style="text-decoration:none;border-color:var(--accent)">
        <span class="list-item__icon">${icon('play')}</span>
        <span class="grow">
          <span class="eyebrow" style="color:var(--accent)">Läuft gerade</span>
          <span class="list-item__title" style="display:block">${esc(active.dayName)}</span>
          <span class="list-item__meta" style="display:block" data-elapsed></span>
        </span>
        <span class="btn btn--sm">Weiter</span>
      </a>
      <div class="section-title"><h2>Neues Training</h2></div>` : ''}
    ${days.length ? days.map(d => `
      <div class="card list-item">
        <span class="list-item__icon">${icon('dumbbell')}</span>
        <span class="grow">
          <span class="list-item__title">${esc(d.name)}</span>
          <span class="list-item__meta" style="display:block">${d.exerciseCount} Übung${d.exerciseCount === 1 ? '' : 'en'}</span>
        </span>
        <button class="btn btn--sm ${active ? 'btn--ghost' : ''}" data-start="${d.id}" ${d.exerciseCount ? '' : 'disabled'} aria-label="${esc(d.name)} starten">
          ${icon('play')} Start
        </button>
      </div>`).join('') : `
      <div class="empty">
        <strong>Noch kein Trainingsplan</strong>
        Erstelle zuerst einen Trainingstag mit Übungen.
        <a class="btn btn--block mt" href="#/plan">Zum Plan</a>
      </div>`}`;

  const elapsed = el.querySelector('[data-elapsed]');
  if (elapsed) {
    const upd = () => { elapsed.textContent = `${fmtDuration((Date.now() - new Date(active.startedAt)) / 1000)} · tippen zum Fortsetzen`; };
    upd(); tick = setInterval(upd, 1000);
  }

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-start]');
    if (!b) return;
    b.disabled = true;
    try { await startWorkout(b.dataset.start, navigate); }
    catch (err) { toast(errorMessage(err), 'error'); }
    finally { b.disabled = false; }
  });

  return () => clearInterval(tick);
}
