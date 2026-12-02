import { listWorkouts, listAllSets, listRuns, pace, runDate } from '../data.js';
import {
  topbar, icon, esc, fmtNum, fmtPace, fmtDate, fmtDateShort, fmtDurationWords, weekStart, weekKey, reducedMotion,
} from '../ui.js';

const CHART_CDN = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.7/auto/+esm';
let ChartLib = null;
const loadChart = async () => (ChartLib ||= (await import(CHART_CDN)).default);

const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

function baseOptions({ yTick = (v) => v, reverse = false, tooltipLabel }) {
  const muted = css('--muted');
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: reducedMotion() ? false : { duration: 500 },
    interaction: { mode: 'index', intersect: false },
    layout: { padding: { top: 8, right: 4 } },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: css('--surface-3'), titleColor: css('--text'), bodyColor: css('--text'),
        borderColor: css('--line'), borderWidth: 1, padding: 10, cornerRadius: 10, displayColors: false,
        titleFont: { weight: '700' }, bodyFont: { weight: '600' },
        callbacks: { label: tooltipLabel },
      },
    },
    scales: {
      x: {
        grid: { display: false }, border: { color: css('--line') },
        ticks: { color: muted, maxRotation: 0, autoSkipPadding: 12, font: { size: 11 } },
      },
      y: {
        reverse,
        grid: { color: 'rgba(255,255,255,.06)' }, border: { display: false },
        ticks: { color: muted, font: { size: 11 }, callback: yTick, maxTicksLimit: 5 },
      },
    },
  };
}

const lineDataset = (data, color) => ({
  data, borderColor: color, backgroundColor: color, borderWidth: 2, cubicInterpolationMode: 'monotone',
  pointRadius: 4, pointHoverRadius: 6, pointBorderWidth: 2, pointBorderColor: css('--surface'),
  pointHitRadius: 14,
});

const tableHtml = (head, rows) => `
  <details class="mt-s"><summary class="muted small" style="cursor:pointer;padding:6px 0">Werte als Tabelle</summary>
    <table style="width:100%;font-size:.88rem;border-collapse:collapse;font-variant-numeric:tabular-nums">
      <thead><tr>${head.map(h => `<th style="text-align:left;color:var(--muted);padding:6px 0">${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map(c => `<td style="padding:5px 0;border-top:1px solid var(--line)">${c}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></details>`;

export async function render(el) {
  const [workouts, sets, runs] = await Promise.all([listWorkouts(), listAllSets(), listRuns()]);
  let tab = sessionStorage.getItem('ip.progressTab') || 'kraft';
  let charts = [];
  const destroyCharts = () => { charts.forEach(c => c.destroy()); charts = []; };

  // Pro Übung: Maximalgewicht je Training (chronologisch)
  const byExercise = new Map();
  sets.forEach(s => {
    if (!byExercise.has(s.exercise_name)) byExercise.set(s.exercise_name, new Map());
    const m = byExercise.get(s.exercise_name);
    const cur = m.get(s.workout_id);
    if (!cur || +s.weight > cur.weight) m.set(s.workout_id, { date: s.performed_at, weight: +s.weight, reps: +s.reps });
  });
  const exerciseNames = [...byExercise.keys()].sort((a, b) => {
    const last = (n) => Math.max(...[...byExercise.get(n).values()].map(p => +new Date(p.date)));
    return last(b) - last(a);
  });
  let exercise = sessionStorage.getItem('ip.progressEx');
  if (!byExercise.has(exercise)) exercise = exerciseNames[0];

  // ---------------------------------------------------------------- Kraft
  const kraftHtml = () => {
    if (!exerciseNames.length) {
      return `<div class="empty"><strong>Noch keine Daten</strong>Absolviere dein erstes Training – danach siehst du hier, wie sich deine Gewichte entwickeln.
        <a class="btn btn--block mt" href="#/training">Training starten</a></div>`;
    }
    const points = [...byExercise.get(exercise).values()].sort((a, b) => new Date(a.date) - new Date(b.date));
    const best = Math.max(...points.map(p => p.weight));
    const diff = points[points.length - 1].weight - points[0].weight;
    return `
      <label class="field"><span>Übung</span>
        <select class="input" data-exercise>
          ${exerciseNames.map(n => `<option ${n === exercise ? 'selected' : ''}>${esc(n)}</option>`).join('')}
        </select>
      </label>
      <div class="grid-3">
        <div class="stat stat--accent"><div class="stat__label">Bestwert</div><div class="stat__value">${fmtNum(best, 2)}<small>kg</small></div></div>
        <div class="stat"><div class="stat__label">Veränderung</div><div class="stat__value">${diff > 0 ? '+' : ''}${fmtNum(diff, 2)}<small>kg</small></div></div>
        <div class="stat"><div class="stat__label">Trainings</div><div class="stat__value">${points.length}</div></div>
      </div>
      <div class="card mt">
        <div class="row row--between" style="margin-bottom:8px"><strong>Maximalgewicht pro Training</strong><span class="muted small">kg</span></div>
        <div class="chart-box"><canvas data-chart="weight" role="img" aria-label="Maximalgewicht ${esc(exercise)} über die Zeit"></canvas></div>
        ${points.length < 2 ? '<p class="muted small mt-s">Ab dem zweiten Training entsteht hier eine Linie.</p>' : ''}
        ${tableHtml(['Datum', 'Gewicht', 'Wdh.'], points.slice().reverse().map(p => [fmtDate(p.date), `${fmtNum(p.weight, 2)} kg`, p.reps]))}
      </div>

      <div class="section-title"><h2>Letzte Trainings</h2></div>
      ${workouts.slice(0, 15).map(w => `
        <a class="card card--tap list-item" href="#/training/summary/${w.id}" style="text-decoration:none">
          <span class="list-item__icon">${icon('dumbbell')}</span>
          <span class="grow"><span class="list-item__title">${esc(w.day_name)}</span>
            <span class="list-item__meta" style="display:block">${fmtDate(w.started_at)} · ${fmtDurationWords(w.duration_seconds)} · ${fmtNum(w.volume, 0)} kg</span></span>
          ${icon('chev', 'chev')}
        </a>`).join('')}`;
  };

  // ---------------------------------------------------------------- Joggen
  const weeks = () => {
    const start = weekStart(new Date());
    const list = [];
    for (let i = 11; i >= 0; i--) { const d = new Date(start); d.setDate(d.getDate() - i * 7); list.push({ key: weekKey(d), date: d, km: 0 }); }
    const idx = Object.fromEntries(list.map((w, i) => [w.key, i]));
    runs.forEach(r => { const i = idx[weekKey(runDate(r))]; if (i !== undefined) list[i].km += +r.distance_km; });
    return list;
  };

  const joggenHtml = () => {
    if (!runs.length) {
      return `<div class="empty"><strong>Noch keine Läufe</strong>Trage deinen ersten Lauf ein, dann erscheinen hier km pro Woche und deine Pace-Entwicklung.
        <a class="btn btn--block btn--run mt" href="#/joggen">Lauf eintragen</a></div>`;
    }
    const totalKm = runs.reduce((a, r) => a + +r.distance_km, 0);
    const totalSec = runs.reduce((a, r) => a + r.duration_seconds, 0);
    const w = weeks();
    const recent = runs.slice(0, 20).reverse();
    return `
      <div class="grid-3">
        <div class="stat stat--run"><div class="stat__label">Gesamt</div><div class="stat__value">${fmtNum(totalKm, 1)}<small>km</small></div></div>
        <div class="stat"><div class="stat__label">Ø Pace</div><div class="stat__value">${fmtPace(totalSec / totalKm)}</div></div>
        <div class="stat"><div class="stat__label">Läufe</div><div class="stat__value">${runs.length}</div></div>
      </div>
      <div class="card mt">
        <div class="row row--between" style="margin-bottom:8px"><strong>Kilometer pro Woche</strong><span class="muted small">letzte 12 Wochen</span></div>
        <div class="chart-box"><canvas data-chart="km" role="img" aria-label="Kilometer pro Woche"></canvas></div>
        ${tableHtml(['Woche ab', 'km'], w.slice().reverse().map(x => [fmtDate(x.date), fmtNum(x.km, 1)]))}
      </div>
      <div class="card mt">
        <div class="row row--between" style="margin-bottom:8px"><strong>Pace-Entwicklung</strong><span class="muted small">min/km · oben = schneller</span></div>
        <div class="chart-box"><canvas data-chart="pace" role="img" aria-label="Pace pro Lauf"></canvas></div>
        ${tableHtml(['Datum', 'km', 'Pace'], recent.slice().reverse().map(r => [fmtDate(runDate(r)), fmtNum(r.distance_km, 2), fmtPace(pace(r))]))}
      </div>`;
  };

  // ---------------------------------------------------------------- Diagramme
  const drawCharts = async () => {
    destroyCharts();
    const canvases = el.querySelectorAll('canvas[data-chart]');
    if (!canvases.length) return;
    let Chart;
    try { Chart = await loadChart(); } catch {
      canvases.forEach(c => { c.parentElement.innerHTML = '<p class="muted small">Diagramm konnte nicht geladen werden (offline?).</p>'; });
      return;
    }
    if (!el.isConnected) return;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    const accent = css('--accent'), run = css('--run');

    canvases.forEach(cv => {
      const type = cv.dataset.chart;
      if (type === 'weight') {
        const pts = [...byExercise.get(exercise).values()].sort((a, b) => new Date(a.date) - new Date(b.date));
        charts.push(new Chart(cv, {
          type: 'line',
          data: { labels: pts.map(p => fmtDateShort(p.date)), datasets: [lineDataset(pts.map(p => p.weight), accent)] },
          options: baseOptions({
            yTick: (v) => `${fmtNum(v, 1)}`,
            tooltipLabel: (c) => `${fmtNum(c.parsed.y, 2)} kg × ${pts[c.dataIndex].reps}`,
          }),
        }));
      } else if (type === 'km') {
        const w = weeks();
        charts.push(new Chart(cv, {
          type: 'bar',
          data: {
            labels: w.map(x => fmtDateShort(x.date)),
            datasets: [{ data: w.map(x => Math.round(x.km * 100) / 100), backgroundColor: run, borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'start', maxBarThickness: 22 }],
          },
          options: (() => {
            const o = baseOptions({ yTick: (v) => fmtNum(v, 0), tooltipLabel: (c) => `${fmtNum(c.parsed.y, 1)} km` });
            o.interaction = { mode: 'nearest', intersect: false, axis: 'x' };
            o.scales.y.beginAtZero = true;
            o.plugins.tooltip.callbacks.title = (items) => `Woche ab ${items[0].label}`;
            return o;
          })(),
        }));
      } else if (type === 'pace') {
        const recent = runs.slice(0, 20).reverse();
        charts.push(new Chart(cv, {
          type: 'line',
          data: { labels: recent.map(r => fmtDateShort(runDate(r))), datasets: [lineDataset(recent.map(r => Math.round(pace(r))), run)] },
          options: baseOptions({
            reverse: true,
            yTick: (v) => fmtPace(v),
            tooltipLabel: (c) => `${fmtPace(c.parsed.y)} min/km · ${fmtNum(recent[c.dataIndex].distance_km, 2)} km`,
          }),
        }));
      }
    });
  };

  const draw = () => {
    el.innerHTML = `
      ${topbar({ title: 'Fortschritt' })}
      <div class="segmented" role="tablist">
        <button role="tab" data-tab="kraft" aria-selected="${tab === 'kraft'}">Kraft</button>
        <button role="tab" data-tab="joggen" aria-selected="${tab === 'joggen'}">Joggen</button>
      </div>
      <div data-panel>${tab === 'kraft' ? kraftHtml() : joggenHtml()}</div>`;
    drawCharts();
  };
  draw();

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b || b.dataset.tab === tab) return;
    tab = b.dataset.tab;
    sessionStorage.setItem('ip.progressTab', tab);
    draw();
  });
  el.addEventListener('change', (e) => {
    if (!e.target.matches('[data-exercise]')) return;
    exercise = e.target.value;
    sessionStorage.setItem('ip.progressEx', exercise);
    draw();
  });

  return destroyCharts;
}
