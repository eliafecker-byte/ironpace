import { listRuns, addRun, updateRun, deleteRun, pace, runRecords, runDate } from '../data.js';
import {
  topbar, icon, esc, sheet, confirmSheet, toast, errorMessage, parseNum, fmtNum, fmtDuration, fmtPace, fmtDate, todayKey,
} from '../ui.js';

function runSheet(run = null) {
  const sec = run ? run.duration_seconds : 0;
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return sheet({
    title: run ? 'Lauf bearbeiten' : 'Lauf eintragen',
    html: `
      <form novalidate>
        <div class="field-row">
          <label class="field"><span>Datum</span>
            <input class="input" name="date" type="date" max="${todayKey()}" value="${run ? run.run_date : todayKey()}" required></label>
          <label class="field"><span>Distanz (km)</span>
            <input class="input" name="km" inputmode="decimal" placeholder="5.0" value="${run ? +run.distance_km : ''}" ${run ? '' : 'autofocus'}></label>
        </div>
        <div class="field"><span>Zeit</span>
          <div class="grid-3">
            <input class="input center" name="h" inputmode="numeric" placeholder="Std" aria-label="Stunden" value="${run && h ? h : ''}">
            <input class="input center" name="m" inputmode="numeric" placeholder="Min" aria-label="Minuten" value="${run ? m : ''}">
            <input class="input center" name="s" inputmode="numeric" placeholder="Sek" aria-label="Sekunden" value="${run ? s : ''}">
          </div>
        </div>
        <div class="pace-preview" data-pace>Pace: – min/km</div>
        <label class="field"><span>Notiz (optional)</span>
          <textarea class="input" name="note" maxlength="500" placeholder="z. B. Intervalle, Strecke, Gefühl">${esc(run?.note || '')}</textarea></label>
        <p class="form-error" role="alert" hidden></p>
        <div class="sheet__actions">
          <button class="btn btn--block btn--run" type="submit">${run ? 'Speichern' : 'Lauf speichern'}</button>
          ${run ? `<button class="btn btn--block btn--danger" type="button" data-delete>${icon('trash')} Lauf löschen</button>` : ''}
          <button class="btn btn--block btn--ghost" type="button" data-close>Abbrechen</button>
        </div>
      </form>`,
    onMount(el, close) {
      const f = el.querySelector('form');
      const err = el.querySelector('.form-error');
      const read = () => {
        const km = parseNum(f.elements.km.value);
        const num = (x) => (x.trim() === '' ? 0 : parseNum(x));
        const hh = num(f.elements.h.value), mm = num(f.elements.m.value), ss = num(f.elements.s.value);
        return { km, hh, mm, ss, secs: Math.round(hh * 3600 + mm * 60 + ss) };
      };
      const updatePace = () => {
        const { km, secs } = read();
        el.querySelector('[data-pace]').textContent =
          km > 0 && secs > 0 ? `Pace: ${fmtPace(secs / km)} min/km · ${fmtNum(km / (secs / 3600), 1)} km/h` : 'Pace: – min/km';
      };
      f.addEventListener('input', updatePace);
      updatePace();
      el.querySelector('[data-delete]')?.addEventListener('click', () => close({ delete: true }));
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const { km, hh, mm, ss, secs } = read();
        const date = f.elements.date.value;
        const problem =
          !date ? 'Bitte ein Datum wählen.' :
          date > todayKey() ? 'Das Datum liegt in der Zukunft.' :
          !(km > 0 && km <= 500) ? 'Bitte eine Distanz zwischen 0 und 500 km eingeben.' :
          [hh, mm, ss].some(x => !Number.isFinite(x) || x < 0) || mm >= 60 || ss >= 60 ? 'Bitte die Zeit prüfen (Minuten und Sekunden unter 60).' :
          !(secs > 0) ? 'Bitte die Zeit eintragen.' :
          secs / km < 120 ? 'Diese Pace ist schneller als 2:00 min/km – bitte Distanz und Zeit prüfen.' : '';
        if (problem) { err.textContent = problem; err.hidden = false; return; }
        close({
          run_date: date,
          distance_km: Math.round(km * 100) / 100,
          duration_seconds: secs,
          note: f.elements.note.value.trim() || null,
        });
      });
    },
  });
}

const recordCard = (label, value, unit, hint, run) => `
  <div class="stat stat--run">
    <div class="stat__label">${label}</div>
    <div class="stat__value">${value}${unit ? `<small>${unit}</small>` : ''}</div>
    <div class="stat__hint">${hint}</div>
  </div>`;

export async function render(el) {
  let runs = await listRuns();
  let cleanup3d = null;

  const draw = () => {
    cleanup3d?.(); cleanup3d = null;
    const rec = runRecords(runs);
    const now = new Date();
    const monthKm = runs
      .filter(r => { const d = runDate(r); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); })
      .reduce((a, r) => a + +r.distance_km, 0);

    el.innerHTML = `
      ${topbar({
        title: 'Joggen',
        sub: runs.length ? `${runs.length} ${runs.length === 1 ? 'Lauf' : 'Läufe'} insgesamt` : '',
        actions: `<button class="icon-btn" style="background:var(--run);color:#001018" data-add aria-label="Lauf eintragen">${icon('plus')}</button>`,
      })}
      <div class="run-hero">
        <canvas aria-hidden="true"></canvas>
        <div class="run-hero__label">
          <span class="eyebrow">Diesen Monat</span>
          <strong>${fmtNum(monthKm, 1)} km</strong>
        </div>
      </div>

      <div class="section-title"><h2>Bestleistungen</h2></div>
      ${runs.length ? `
        <div class="grid-3">
          ${recordCard('Längster Lauf', fmtNum(rec.longest.distance_km, 2), 'km', fmtDate(runDate(rec.longest), { day: 'numeric', month: 'short' }))}
          ${recordCard('Schnellste Pace', fmtPace(pace(rec.fastest)), '/km', fmtDate(runDate(rec.fastest), { day: 'numeric', month: 'short' }))}
          ${rec.best5k
            ? recordCard('Schnellste 5 km', fmtDuration(rec.best5k.seconds), '', rec.best5k.exact ? fmtDate(runDate(rec.best5k.run), { day: 'numeric', month: 'short' }) : 'hochgerechnet')
            : recordCard('Schnellste 5 km', '–', '', 'ab 5 km')}
        </div>
        <p class="muted small mt-s">Die 5-km-Zeit wird aus deiner Pace bei Läufen ab 5 km berechnet.</p>` : `
        <div class="empty"><strong>Noch keine Läufe</strong>Trage deinen ersten Lauf ein – Pace und Bestleistungen berechnet die App automatisch.</div>`}

      <button class="btn btn--block btn--lg btn--run mt" data-add>${icon('plus')} Lauf eintragen</button>

      ${runs.length ? `<div class="section-title"><h2>Alle Läufe</h2></div>
        ${runs.map(r => `
          <button class="card card--tap list-item" data-edit="${r.id}" style="width:100%;text-align:left;color:inherit">
            <span class="list-item__icon list-item__icon--run">${icon('route')}</span>
            <span class="grow">
              <span class="list-item__title">${fmtNum(r.distance_km, 2)} km · ${fmtDuration(r.duration_seconds)}</span>
              <span class="list-item__meta" style="display:block">${fmtDate(runDate(r))} · ${fmtPace(pace(r))} min/km</span>
              ${r.note ? `<span class="list-item__meta" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.note)}</span>` : ''}
            </span>
            ${r === rec.fastest ? '<span class="chip chip--run">Top-Pace</span>' : ''}
          </button>`).join('')}` : ''}`;

    import('../three-scenes.js')
      .then(m => { if (el.isConnected) cleanup3d = m.mountShoe(el.querySelector('.run-hero canvas')); })
      .catch(() => { /* 3D ist optional */ });
  };
  draw();

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-add],[data-edit]');
    if (!b) return;
    try {
      if (b.hasAttribute('data-add')) {
        const data = await runSheet();
        if (!data) return;
        await addRun(data);
        toast(`Lauf gespeichert · ${fmtPace(data.duration_seconds / data.distance_km)} min/km`);
      } else {
        const run = runs.find(r => r.id === b.dataset.edit);
        const data = await runSheet(run);
        if (!data) return;
        if (data.delete) {
          if (!await confirmSheet({ title: 'Lauf löschen?', text: `${fmtNum(run.distance_km, 2)} km vom ${fmtDate(runDate(run))}`, ok: 'Löschen', danger: true })) return;
          await deleteRun(run.id);
          toast('Lauf gelöscht');
        } else {
          await updateRun(run.id, data);
          toast('Lauf aktualisiert');
        }
      }
      runs = await listRuns();
      draw();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  });

  return () => cleanup3d?.();
}
