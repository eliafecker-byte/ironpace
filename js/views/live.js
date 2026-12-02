import { saveWorkout, applyPlanWeights } from '../data.js';
import { getActive, saveActive, clearActive, startRest, stopRest } from '../session.js';
import {
  topbar, icon, esc, toast, errorMessage, confirmSheet, parseNum, fmtNum, fmtDuration, fmtDate, reducedMotion,
} from '../ui.js';
import { updateLiveDot } from '../app.js';

const setLabel = (s) => `${fmtNum(s.weight, 2)}×${s.reps}`;
const bestOf = (sets) => (sets?.length ? Math.max(...sets.map(s => +s.weight || 0)) : null);

export async function render(el, _p, { navigate }) {
  const st = getActive();
  if (!st) {
    el.innerHTML = `${topbar({ title: 'Kein Training aktiv', back: '#/training' })}
      <div class="empty"><strong>Gerade läuft kein Training.</strong>Wähle einen Trainingstag, um loszulegen.
      <a class="btn btn--block mt" href="#/training">Training wählen</a></div>`;
    return;
  }
  el.classList.add('live');
  const n = st.exercises.length;
  const save = () => saveActive(st);

  // ---------------------------------------------------------------- HTML
  const targetText = (ex) =>
    `Ziel: ${ex.target.sets} × ${ex.target.reps}` + (ex.rest ? ` · Pause ${fmtDuration(ex.rest)}` : '');

  // Gerät, Einstellung und Gewicht laut Plan – gut sichtbar
  const machineBox = (ex) => `
    <div class="machine-box ${ex.machine || ex.setting ? '' : 'machine-box--solo'}">
      ${ex.machine || ex.setting ? `
        <div class="machine-box__info">
          ${icon('weight')}
          <div>
            <span class="machine-box__label">Gerät</span>
            <strong>${esc(ex.machine || 'Ohne Gerät')}</strong>
            ${ex.setting ? `<span class="machine-box__setting">${esc(ex.setting)}</span>` : ''}
          </div>
        </div>` : ''}
      <div class="machine-box__weight">
        <span class="machine-box__label">Gewicht</span>
        <strong ${ex.target.weight ? '' : 'style="font-size:1.1rem"'}>${ex.target.weight ? `${fmtNum(ex.target.weight, 2)}<small>kg</small>` : 'Körpergewicht'}</strong>
      </div>
    </div>`;

  // Übungen, deren Gewicht heute vom Plan abweicht (schwerster abgehakter Satz)
  const planChanges = () => st.exercises.flatMap(ex => {
    const done = ex.sets.filter(s => s.done);
    if (!ex.planId || !done.length) return [];
    const w = Math.round(bestOf(done) * 100) / 100;
    return w !== ex.target.weight ? [{ id: ex.planId, name: ex.name, from: ex.target.weight, weight: w }] : [];
  });
  if (st.updatePlan === undefined) st.updatePlan = true;

  const chip = (ex) => {
    const last = bestOf(ex.last?.sets);
    const done = ex.sets.filter(s => s.done);
    if (last === null || !done.length) return '';
    const diff = Math.round((bestOf(done) - last) * 100) / 100;
    if (diff > 0) return `<span class="chip chip--up">▲ +${fmtNum(diff, 2)} kg</span>`;
    if (diff === 0) return '<span class="chip">= gleich</span>';
    return `<span class="chip">▼ ${fmtNum(diff, 2)} kg</span>`;
  };

  const lastBox = (ex) => `
    <div class="last-box">
      ${icon('clock')}
      <div class="grow">
        ${ex.last
          ? `<span class="muted">Letztes Mal · ${fmtDate(ex.last.date, { day: 'numeric', month: 'short' })}</span><br>
             <strong>${ex.last.sets.map(setLabel).join(' · ')}</strong>`
          : '<span class="muted">Noch keine Daten – heute setzt du die Messlatte.</span>'}
      </div>
      <span data-chip>${chip(ex)}</span>
    </div>`;

  const setRow = (ex, i, j) => {
    const s = ex.sets[j];
    const prev = ex.last?.sets[j];
    return `
      <div class="set-row ${s.done ? 'done' : ''}" data-ex="${i}" data-set="${j}">
        <div class="set-row__num">${j + 1}<span class="set-row__prev">${prev ? setLabel(prev) : '–'}</span></div>
        <input data-f="weight" inputmode="decimal" enterkeyhint="next" value="${s.weight}" aria-label="Gewicht in kg, Satz ${j + 1}">
        <input data-f="reps" inputmode="numeric" enterkeyhint="done" value="${s.reps}" aria-label="Wiederholungen, Satz ${j + 1}">
        <button class="check" data-check aria-pressed="${s.done}" aria-label="Satz ${j + 1} abhaken">${icon('check')}</button>
      </div>`;
  };

  const slideInner = (ex, i) => `
    <div class="slide__card">
      <div class="slide__count">Übung ${i + 1} / ${n}</div>
      <h2 class="slide__name">${esc(ex.name)}</h2>
      ${machineBox(ex)}
      <div class="slide__target">${targetText(ex)}</div>
      ${lastBox(ex)}
      <div class="sets-head"><span class="center">Satz</span><span class="center">kg</span><span class="center">Wdh.</span><span></span></div>
      ${ex.sets.map((_, j) => setRow(ex, i, j)).join('')}
      <div class="slide__tools">
        <button class="btn btn--ghost btn--sm" data-addset>${icon('plus')} Satz</button>
        <button class="btn btn--ghost btn--sm" data-removeset ${ex.sets.length <= 1 ? 'disabled' : ''}>${icon('minus')} Satz</button>
      </div>
    </div>
    <div class="slide__nav">
      ${i > 0 ? `<button class="btn btn--ghost" data-go="${i - 1}">${icon('back')} Zurück</button>` : ''}
      <button class="btn" data-go="${i + 1}">${i === n - 1 ? 'Abschliessen' : 'Nächste Übung'} ${icon('chev')}</button>
    </div>`;

  const doneSets = () => st.exercises.flatMap(e => e.sets.filter(s => s.done));
  const finishInner = () => {
    const sets = doneSets();
    const vol = sets.reduce((a, s) => a + s.weight * s.reps, 0);
    return `
      <div class="slide__card center">
        <div class="burst" style="animation:none">${icon('check')}</div>
        <h2 class="slide__name" style="margin-top:14px">Training abschliessen</h2>
        <p class="muted">Nur abgehakte Sätze werden gespeichert.</p>
        <div class="grid-3 mt">
          <div class="stat"><div class="stat__label">Sätze</div><div class="stat__value">${sets.length}</div></div>
          <div class="stat"><div class="stat__label">Volumen</div><div class="stat__value">${fmtNum(vol, 0)}<small>kg</small></div></div>
          <div class="stat"><div class="stat__label">Dauer</div><div class="stat__value" data-elapsed-2>–</div></div>
        </div>
        ${(() => {
          const ch = planChanges();
          return ch.length ? `
            <label class="plan-update mt">
              <input type="checkbox" data-update-plan ${st.updatePlan ? 'checked' : ''}>
              <span>
                <strong>Neue Gewichte in den Plan übernehmen</strong>
                ${ch.map(c => `<span class="muted">${esc(c.name)}: ${fmtNum(c.from, 2)} → ${fmtNum(c.weight, 2)} kg</span>`).join('')}
              </span>
            </label>` : '';
        })()}
        <button class="btn btn--block btn--lg mt" data-finish>${icon('check')} Speichern & beenden</button>
        <button class="btn btn--block btn--text mt-s" data-discard>${icon('trash')} Training verwerfen</button>
      </div>
      <div class="slide__nav"><button class="btn btn--ghost" data-go="${n - 1}">${icon('back')} Zurück</button></div>`;
  };

  el.innerHTML = `
    ${topbar({
      title: st.dayName,
      sub: `<span class="timer-pill" data-elapsed>0:00</span> · läuft`,
      actions: `<button class="btn btn--sm btn--ghost" data-go="${n}">Beenden</button>`,
    })}
    <div class="dots" role="tablist" aria-label="Übungen">
      ${st.exercises.map((e, i) => `<button role="tab" data-go="${i}" aria-label="${esc(e.name)}"></button>`).join('')}
      <button role="tab" data-go="${n}" aria-label="Abschluss"></button>
    </div>
    <div class="slides" tabindex="-1">
      ${st.exercises.map((ex, i) => `<section class="slide" data-slide="${i}" aria-label="${esc(ex.name)}">${slideInner(ex, i)}</section>`).join('')}
      <section class="slide" data-slide="${n}" aria-label="Abschluss">${finishInner()}</section>
    </div>`;

  const slidesEl = el.querySelector('.slides');
  const dots = [...el.querySelectorAll('.dots button')];
  const slideEl = (i) => el.querySelector(`.slide[data-slide="${i}"]`);

  // ---------------------------------------------------------------- Anzeige-Updates
  const updateDots = () => {
    dots.forEach((d, i) => {
      d.classList.toggle('active', i === st.slide);
      d.setAttribute('aria-selected', i === st.slide);
      d.classList.toggle('done', i < n && st.exercises[i].sets.every(s => s.done));
    });
  };
  const refreshSlide = (i) => {
    if (i === n) slideEl(n).innerHTML = finishInner();
    else slideEl(i).innerHTML = slideInner(st.exercises[i], i);
    tickElapsed();
  };
  const goTo = (i, smooth = true) => {
    i = Math.max(0, Math.min(n, i));
    slidesEl.scrollTo({ left: i * slidesEl.clientWidth, behavior: smooth && !reducedMotion() ? 'smooth' : 'instant' });
    if (st.slide !== i) { st.slide = i; save(); }
    if (i === n) refreshSlide(n);
    updateDots();
  };

  // Laufzeit
  const tickElapsed = () => {
    const t = fmtDuration((Date.now() - new Date(st.startedAt)) / 1000);
    el.querySelectorAll('[data-elapsed],[data-elapsed-2]').forEach(x => { x.textContent = t; });
  };
  tickElapsed();
  const timer = setInterval(tickElapsed, 1000);

  // Wischen → aktive Slide bestimmen
  let raf = 0;
  slidesEl.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const i = Math.round(slidesEl.scrollLeft / slidesEl.clientWidth);
      if (i !== st.slide) {
        st.slide = i; save(); updateDots();
        if (i === n) refreshSlide(n);
      }
    });
  }, { passive: true });

  // Startposition (nach dem Layout)
  requestAnimationFrame(() => goTo(st.slide || 0, false));
  const onResize = () => goTo(st.slide, false);
  window.addEventListener('resize', onResize);

  // ---------------------------------------------------------------- Eingaben
  el.addEventListener('input', (e) => {
    const inp = e.target.closest('.set-row input');
    if (!inp) return;
    const row = inp.closest('.set-row');
    const ex = st.exercises[row.dataset.ex];
    const s = ex.sets[row.dataset.set];
    const v = parseNum(inp.value);
    s[inp.dataset.f] = Number.isFinite(v) ? (inp.dataset.f === 'reps' ? Math.round(v) : v) : 0;
    save();
    if (s.done) slideEl(row.dataset.ex).querySelector('[data-chip]').innerHTML = chip(ex);
  });
  el.addEventListener('change', (e) => {
    if (e.target.matches('[data-update-plan]')) { st.updatePlan = e.target.checked; save(); }
  });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.matches('.set-row input')) {
      e.preventDefault();
      const next = e.target.nextElementSibling;
      if (next?.matches('input')) next.focus(); else e.target.blur();
    }
  });
  el.addEventListener('focusin', (e) => { if (e.target.matches('.set-row input')) e.target.select(); });

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;

    if (b.dataset.go !== undefined) return goTo(Number(b.dataset.go));

    if (b.hasAttribute('data-check')) {
      const row = b.closest('.set-row');
      const i = Number(row.dataset.ex), j = Number(row.dataset.set);
      const ex = st.exercises[i];
      const s = ex.sets[j];
      if (!s.done && !(s.reps > 0)) { toast('Bitte zuerst die Wiederholungen eintragen.', 'error'); return; }
      s.done = !s.done;
      save();
      row.classList.toggle('done', s.done);
      b.setAttribute('aria-pressed', s.done);
      slideEl(i).querySelector('[data-chip]').innerHTML = chip(ex);
      updateDots();
      if (s.done) {
        navigator.vibrate?.(30);
        const allDone = ex.sets.every(x => x.done);
        const lastOverall = allDone && i === n - 1;
        if (ex.rest && !lastOverall) startRest(ex.rest);
        if (allDone) setTimeout(() => { if (st.slide === i) goTo(i + 1); }, 650);
      }
      return;
    }

    if (b.hasAttribute('data-addset') || b.hasAttribute('data-removeset')) {
      const i = Number(b.closest('.slide').dataset.slide);
      const ex = st.exercises[i];
      if (b.hasAttribute('data-addset')) {
        const tpl = ex.sets[ex.sets.length - 1] || { weight: ex.target.weight, reps: ex.target.reps };
        ex.sets.push({ weight: tpl.weight, reps: tpl.reps, done: false });
      } else if (ex.sets.length > 1) {
        const idx = ex.sets.map(s => s.done).lastIndexOf(false);
        ex.sets.splice(idx === -1 ? ex.sets.length - 1 : idx, 1);
      }
      save(); refreshSlide(i); updateDots();
      return;
    }

    if (b.hasAttribute('data-finish')) {
      if (!doneSets().length) { toast('Hake mindestens einen Satz ab, um zu speichern.', 'error'); return; }
      b.disabled = true; b.textContent = 'Speichern …';
      try {
        const workout = await saveWorkout(st);
        const changes = st.updatePlan ? planChanges() : [];
        if (changes.length) {
          try { await applyPlanWeights(changes); }
          catch { toast('Training gespeichert, aber der Plan konnte nicht angepasst werden.', 'error'); }
        }
        clearActive();
        updateLiveDot();
        navigate(`/training/summary/${workout.id}`);
      } catch (err) {
        toast(errorMessage(err), 'error');
        b.disabled = false; b.innerHTML = `${icon('check')} Speichern & beenden`;
      }
      return;
    }

    if (b.hasAttribute('data-discard')) {
      const ok = await confirmSheet({
        title: 'Training verwerfen?', text: 'Alle Einträge dieses Trainings gehen verloren.', ok: 'Verwerfen', danger: true,
      });
      if (!ok) return;
      clearActive();
      updateLiveDot();
      navigate('/training');
    }
  });

  return () => {
    clearInterval(timer);
    window.removeEventListener('resize', onResize);
    if (!getActive()) stopRest();
  };
}
