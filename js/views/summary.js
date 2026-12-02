import { getWorkoutSummary, deleteWorkout } from '../data.js';
import { topbar, icon, esc, fmtNum, fmtDurationWords, fmtWeekday, confirmSheet, toast, errorMessage } from '../ui.js';

export async function render(el, [id], { navigate }) {
  const data = await getWorkoutSummary(id);
  if (!data) {
    el.innerHTML = topbar({ title: 'Nicht gefunden', back: '#/home' }) + '<div class="empty">Dieses Training gibt es nicht mehr.</div>';
    return;
  }
  const { workout: w, exercises, prs, firsts, setCount } = data;
  const fresh = Date.now() - new Date(w.ended_at) < 10 * 60 * 1000;

  el.innerHTML = `
    ${topbar({ title: fresh ? '' : w.day_name, back: '#/fortschritt' })}
    ${fresh ? `
      <div class="summary-hero">
        <div class="burst">${icon('check')}</div>
        <h1>Stark gemacht!</h1>
        <p class="muted mt-s">${esc(w.day_name)} · ${fmtWeekday(w.started_at)}</p>
      </div>` : `<p class="muted" style="margin:-8px 0 16px">${fmtWeekday(w.started_at)}</p>`}

    <div class="grid-2 mt">
      <div class="stat"><div class="stat__label">Dauer</div><div class="stat__value">${fmtDurationWords(w.duration_seconds)}</div></div>
      <div class="stat stat--accent"><div class="stat__label">Volumen</div><div class="stat__value">${fmtNum(w.volume, 0)}<small>kg</small></div></div>
      <div class="stat"><div class="stat__label">Sätze</div><div class="stat__value">${setCount}</div></div>
      <div class="stat"><div class="stat__label">Übungen</div><div class="stat__value">${exercises.length}</div></div>
    </div>

    <div class="section-title"><h2>Neue Bestleistungen</h2>${prs.length ? `<span class="chip chip--gold">${prs.length}</span>` : ''}</div>
    ${prs.length ? prs.map(p => `
      <div class="trophy">
        ${icon('trophy')}
        <div class="grow"><strong>${esc(p.name)}</strong>
          <div class="muted small">${fmtNum(p.weight, 2)} kg · vorher ${fmtNum(p.prev, 2)} kg</div></div>
        <span class="chip chip--up">+${fmtNum(p.weight - p.prev, 2)} kg</span>
      </div>`).join('') : `<p class="muted">${firsts === exercises.length
        ? 'Dein erstes Training mit diesen Übungen – die Startwerte sind gesetzt. Nächstes Mal siehst du hier deine Steigerungen.'
        : 'Diesmal kein neues Maximalgewicht – Konstanz zahlt sich aus. Bleib dran!'}</p>`}

    <div class="section-title"><h2>Übungen</h2></div>
    ${exercises.map(ex => `
      <div class="card">
        <div class="row row--between"><strong>${esc(ex.name)}</strong><span class="muted small">${ex.sets.length} ${ex.sets.length === 1 ? 'Satz' : 'Sätze'}</span></div>
        <div class="set-list">${ex.sets.map(s => `${fmtNum(s.weight, 2)} kg × ${s.reps}`).join(' · ')}</div>
      </div>`).join('')}

    <a class="btn btn--block btn--lg mt" href="#/home">Fertig</a>
    <button class="btn btn--block btn--text mt-s" data-delete>${icon('trash')} Training löschen</button>`;

  el.querySelector('[data-delete]').addEventListener('click', async () => {
    const ok = await confirmSheet({
      title: 'Training löschen?', text: 'Das Training und alle seine Sätze werden endgültig gelöscht.', ok: 'Löschen', danger: true,
    });
    if (!ok) return;
    try { await deleteWorkout(w.id); toast('Training gelöscht'); navigate('/fortschritt'); }
    catch (err) { toast(errorMessage(err), 'error'); }
  });
}
