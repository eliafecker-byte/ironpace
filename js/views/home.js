import { auth, db, DEMO } from '../db.js';
import { listWorkouts, listRuns, listDays, activityByDay, weekStreak, sessionsThisWeek, pace, todayWeekday } from '../data.js';
import { getActive } from '../session.js';
import {
  topbar, icon, esc, sheet, confirmSheet, toast, errorMessage, fmtNum, fmtDuration, fmtDurationWords, fmtPace,
  dateKey, todayKey, fromKey, fmtWeekday,
} from '../ui.js';

const DOW = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

function goalSheet(current) {
  let v = current;
  return sheet({
    title: 'Wochenziel',
    html: `
      <p class="form-note">Wie viele Trainings (Gym und Joggen zusammen) willst du pro Woche schaffen?</p>
      <div class="stepper">
        <button class="icon-btn" type="button" data-d="-1" aria-label="Weniger">${icon('minus')}</button>
        <output aria-live="polite">${v}</output>
        <button class="icon-btn" type="button" data-d="1" aria-label="Mehr">${icon('plus')}</button>
      </div>
      <p class="muted center small mt-s">Trainings pro Woche</p>
      <div class="sheet__actions mt">
        <button class="btn btn--block" data-ok>Speichern</button>
        <button class="btn btn--block btn--ghost" data-close>Abbrechen</button>
      </div>`,
    onMount(el, close) {
      const out = el.querySelector('output');
      el.querySelectorAll('[data-d]').forEach(b => b.addEventListener('click', () => {
        v = Math.max(1, Math.min(14, v + Number(b.dataset.d)));
        out.textContent = v;
      }));
      el.querySelector('[data-ok]').addEventListener('click', () => close(v));
    },
  });
}

export async function render(el, _p, { navigate }) {
  const [workouts, runs, settings, days] = await Promise.all([listWorkouts(), listRuns(), db.getSettings(), listDays()]);
  const todayPlan = days.find(d => d.weekday === todayWeekday());
  let goal = settings.weekly_goal || 3;
  const byDay = activityByDay(workouts, runs);
  const streak = weekStreak(workouts, runs);
  const active = getActive();
  const now = new Date();
  let month = new Date(now.getFullYear(), now.getMonth(), 1);
  let selected = todayKey();
  let cleanup3d = null;

  const hour = now.getHours();
  const greeting = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Hallo' : 'Guten Abend';

  // ---------------------------------------------------------------- Kalender
  const calendarHtml = () => {
    const first = new Date(month);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first); start.setDate(1 - offset);
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      if (i >= 35 && d.getMonth() !== month.getMonth()) break;
      const k = dateKey(d);
      const a = byDay[k];
      const cls = [
        d.getMonth() !== month.getMonth() ? 'out' : '',
        k === todayKey() ? 'today' : '',
        k === selected ? 'sel' : '',
        a?.gym.length ? 'gym' : '',
        a?.run.length ? 'run' : '',
      ].join(' ');
      const label = `${d.getDate()}. ${d.toLocaleDateString('de-CH', { month: 'long' })}` +
        (a?.gym.length ? ', Gym' : '') + (a?.run.length ? ', Joggen' : '');
      cells.push(`<button class="cal__day ${cls}" data-day="${k}" aria-label="${label}" aria-pressed="${k === selected}">${d.getDate()}</button>`);
    }
    const isCurrent = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
    return `
      <div class="cal__head">
        <h3>${month.toLocaleDateString('de-CH', { month: 'long', year: 'numeric' })}</h3>
        <button class="icon-btn" data-month="-1" aria-label="Vorheriger Monat">${icon('back')}</button>
        <button class="icon-btn" data-month="1" aria-label="Nächster Monat" ${isCurrent ? 'disabled style="opacity:.3"' : ''}>${icon('chev')}</button>
      </div>
      <div class="cal__grid">
        ${DOW.map(d => `<div class="cal__dow">${d}</div>`).join('')}
        ${cells.join('')}
      </div>
      <div class="cal__legend">
        <span><i style="background:var(--accent)"></i>Gym</span>
        <span><i style="background:var(--run)"></i>Joggen</span>
      </div>`;
  };

  const dayDetailHtml = () => {
    const a = byDay[selected];
    const title = selected === todayKey() ? 'Heute' : fmtWeekday(fromKey(selected));
    if (!a) return `<div class="section-title"><h2>${title}</h2></div><p class="muted">Kein Training eingetragen.</p>`;
    return `<div class="section-title"><h2>${title}</h2></div>
      ${a.gym.map(w => `
        <a class="card card--tap list-item" href="#/training/summary/${w.id}" style="text-decoration:none">
          <span class="list-item__icon">${icon('dumbbell')}</span>
          <span class="grow"><span class="list-item__title">${esc(w.day_name)}</span>
            <span class="list-item__meta" style="display:block">${fmtDurationWords(w.duration_seconds)} · ${fmtNum(w.volume, 0)} kg Volumen</span></span>
          ${icon('chev', 'chev')}
        </a>`).join('')}
      ${a.run.map(r => `
        <a class="card card--tap list-item" href="#/joggen" style="text-decoration:none">
          <span class="list-item__icon list-item__icon--run">${icon('route')}</span>
          <span class="grow"><span class="list-item__title">${fmtNum(r.distance_km, 2)} km Lauf</span>
            <span class="list-item__meta" style="display:block">${fmtDuration(r.duration_seconds)} · ${fmtPace(pace(r))} min/km</span></span>
          ${icon('chev', 'chev')}
        </a>`).join('')}`;
  };

  // ---------------------------------------------------------------- Seite
  const draw = () => {
    cleanup3d?.(); cleanup3d = null;
    const done = sessionsThisWeek(workouts, runs);
    const p = Math.min(1, done / goal);
    const left = Math.max(0, goal - done);

    el.innerHTML = `
      ${topbar({
        title: greeting,
        sub: esc(auth.user.email) + (DEMO ? ' · Demo-Modus' : ''),
        actions: `<button class="icon-btn" data-logout aria-label="Abmelden">${icon('logout')}</button>`,
      })}

      <section class="hero">
        <canvas class="hero__canvas" aria-hidden="true"></canvas>
        <div class="hero__content">
          <span class="eyebrow">Diese Woche</span>
          <h2>${done} von ${goal} Trainings</h2>
          <p>${left ? `Noch ${left} bis zum Wochenziel.` : 'Wochenziel erreicht – stark!'}</p>
        </div>
      </section>

      <div class="grid-2 mt">
        <div class="stat">
          <div class="row" style="gap:6px;color:var(--gold)">${icon('fire').replace('<svg', '<svg width="18" height="18"')}<span class="stat__label">Streak</span></div>
          <div class="stat__value">${streak}<small>${streak === 1 ? 'Woche' : 'Wochen'}</small></div>
          <div class="stat__hint">in Folge trainiert</div>
        </div>
        <button class="stat" data-goal style="text-align:left;cursor:pointer;color:inherit" aria-label="Wochenziel ändern, aktuell ${goal}">
          <div class="row row--between">
            <span class="stat__label">Wochenziel</span>
            ${icon('edit').replace('<svg', '<svg width="16" height="16" style="color:var(--muted)"')}
          </div>
          <div class="stat__value">${done}<small>/ ${goal}</small></div>
          <div class="progress mt-s" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${done}"><span style="width:${p * 100}%"></span></div>
        </button>
      </div>

      <div class="grid-2 mt">
        ${active
          ? `<a class="btn btn--block" href="#/training/live">${icon('play')} Weiter</a>`
          : `<a class="btn btn--block" href="#/training" style="min-width:0">${icon('dumbbell')}
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${todayPlan ? `Heute: ${esc(todayPlan.name)}` : 'Training'}</span></a>`}
        <a class="btn btn--block btn--run" href="#/joggen">${icon('run')} Lauf</a>
      </div>

      <div class="section-title"><h2>Kalender</h2></div>
      <div class="card" data-cal>${calendarHtml()}</div>
      <div data-detail>${dayDetailHtml()}</div>`;

    import('../three-scenes.js')
      .then(m => { if (el.isConnected) cleanup3d = m.mountDumbbell(el.querySelector('.hero__canvas')); })
      .catch(() => { /* 3D ist optional */ });
  };
  draw();

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.day) {
      selected = b.dataset.day;
      el.querySelector('[data-cal]').innerHTML = calendarHtml();
      el.querySelector('[data-detail]').innerHTML = dayDetailHtml();
      el.querySelector(`[data-day="${selected}"]`)?.focus();
    } else if (b.dataset.month) {
      month = new Date(month.getFullYear(), month.getMonth() + Number(b.dataset.month), 1);
      el.querySelector('[data-cal]').innerHTML = calendarHtml();
    } else if (b.hasAttribute('data-goal')) {
      const v = await goalSheet(goal);
      if (!v || v === goal) return;
      try { await db.saveSettings({ weekly_goal: v }); goal = v; draw(); toast(`Wochenziel: ${v} Trainings`); }
      catch (err) { toast(errorMessage(err), 'error'); }
    } else if (b.hasAttribute('data-logout')) {
      if (!await confirmSheet({ title: 'Abmelden?', text: 'Deine Daten bleiben gespeichert.', ok: 'Abmelden' })) return;
      await auth.signOut();
      navigate('/login');
    }
  });

  return () => cleanup3d?.();
}
