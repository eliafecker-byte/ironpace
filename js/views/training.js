import { listDays, getDay, lastPerformance, todayWeekday, weekdayName } from '../data.js';
import { getActive, saveActive, clearActive } from '../session.js';
import { topbar, icon, esc, confirmSheet, toast, errorMessage, fmtDuration, fmtNum } from '../ui.js';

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
      planId: e.id,
      name: e.name,
      machine: e.machine || '',
      setting: e.setting || '',
      target: { sets: e.sets, reps: e.reps, weight: +e.weight },
      rest: +e.rest_seconds,
      last: lasts[i],
      sets: Array.from({ length: e.sets }, () => ({ weight: +e.weight, reps: e.reps, done: false })),
    })),
  });
  navigate('/training/live');
}

// Kompakte Vorschau: Übung · Gerät · Gewicht
const previewList = (d) => `
  <ul class="preview-list">
    ${d.exercises.map(e => `
      <li>
        <span class="grow">
          <strong>${esc(e.name)}</strong>
          ${e.machine || e.setting ? `<span class="muted">${esc([e.machine, e.setting].filter(Boolean).join(' · '))}</span>` : ''}
        </span>
        <span class="preview-list__w">${+e.weight ? `${fmtNum(e.weight, 2)} kg` : '<span class="muted" style="font-size:.8rem">Körpergewicht</span>'}<small>${e.sets} × ${e.reps}</small></span>
      </li>`).join('')}
  </ul>`;

export async function render(el, _p, { navigate }) {
  const active = getActive();
  const days = await listDays({ withExercises: true });
  const wd = todayWeekday();
  const today = days.find(d => d.weekday === wd);
  const others = days.filter(d => d !== today);
  let tick;

  const dayRow = (d) => `
    <div class="card list-item">
      <span class="week-row__day">${d.weekday ? weekdayName(d.weekday).slice(0, 2) : '–'}</span>
      <span class="grow">
        <span class="list-item__title">${esc(d.name)}</span>
        <span class="list-item__meta" style="display:block">${d.weekday ? weekdayName(d.weekday) + ' · ' : ''}${d.exerciseCount} Übung${d.exerciseCount === 1 ? '' : 'en'}</span>
      </span>
      <button class="btn btn--sm btn--ghost" data-start="${d.id}" ${d.exerciseCount ? '' : 'disabled'} aria-label="${esc(d.name)} starten">
        ${icon('play')} Start
      </button>
    </div>`;

  el.innerHTML = `
    ${topbar({ title: 'Training', sub: `Heute ist ${weekdayName(wd)}` })}
    ${active ? `
      <a class="card card--tap list-item" href="#/training/live" style="text-decoration:none;border-color:var(--accent)">
        <span class="list-item__icon">${icon('play')}</span>
        <span class="grow">
          <span class="eyebrow" style="color:var(--accent)">Läuft gerade</span>
          <span class="list-item__title" style="display:block">${esc(active.dayName)}</span>
          <span class="list-item__meta" style="display:block" data-elapsed></span>
        </span>
        <span class="btn btn--sm">Weiter</span>
      </a>` : ''}

    ${!days.length ? `
      <div class="empty">
        <strong>Noch kein Wochenplan</strong>
        Lege im Plan fest, was du an welchem Wochentag trainierst.
        <a class="btn btn--block mt" href="#/plan">Zum Wochenplan</a>
      </div>` : `
      <div class="section-title"><h2>Heute · ${weekdayName(wd)}</h2></div>
      ${today ? `
        <div class="card today-card">
          <div class="row row--between">
            <div>
              <span class="eyebrow" style="color:var(--accent)">Laut Plan</span>
              <h3 class="today-card__name">${esc(today.name)}</h3>
            </div>
            <a class="icon-btn" href="#/plan/${today.id}" aria-label="${esc(today.name)} bearbeiten">${icon('edit')}</a>
          </div>
          ${today.exercises.length ? previewList(today) : '<p class="muted mt-s">Noch keine Übungen eingetragen.</p>'}
          <button class="btn btn--block btn--lg mt" data-start="${today.id}" ${today.exerciseCount ? '' : 'disabled'}>
            ${icon('play')} ${esc(today.name)} starten
          </button>
        </div>` : `
        <div class="empty" style="padding:20px 16px">
          <strong>Heute ist Ruhetag</strong>
          Lust trotzdem? Wähle unten ein anderes Training.
        </div>`}
      ${others.length ? `<div class="section-title"><h2>Andere Tage</h2></div>${others.map(dayRow).join('')}` : ''}`}`;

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
