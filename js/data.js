// Fachlogik über der Datenschicht: Plan, Trainings, Läufe, Statistiken.
import { db } from './db.js';
import { weekKey, dateKey } from './ui.js';

// ================================================================ Plan
// Wochenplan: jeder Trainingstag hat einen Wochentag (1 = Montag … 7 = Sonntag).
// Tage ohne Wochentag stammen aus der Zeit vor dem Wochenplan.
export const WEEKDAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const weekdayName = (wd) => WEEKDAYS[wd - 1] || '';
export const todayWeekday = (d = new Date()) => ((d.getDay() + 6) % 7) + 1;

const byWeekday = (a, b) => (a.weekday ?? 99) - (b.weekday ?? 99) || a.position - b.position;

// withExercises: auch die Übungen mitliefern (für Vorschau mit Geräten/Gewichten)
export async function listDays({ withExercises = false } = {}) {
  const [days, exercises] = await Promise.all([
    db.select('plan_days', { order: ['position', 'asc'] }),
    db.select('plan_exercises', {
      columns: withExercises ? '*' : 'id,day_id', order: ['position', 'asc'],
    }),
  ]);
  const byDay = {};
  exercises.forEach(e => { (byDay[e.day_id] ||= []).push(e); });
  return days
    .map(d => ({
      ...d,
      exerciseCount: byDay[d.id]?.length || 0,
      ...(withExercises ? { exercises: byDay[d.id] || [] } : {}),
    }))
    .sort(byWeekday);
}

export async function getDay(id) {
  const [day] = await db.select('plan_days', { eq: { id } });
  if (!day) return null;
  const exercises = await db.select('plan_exercises', { eq: { day_id: id }, order: ['position', 'asc'] });
  return { ...day, exercises };
}

// Neuer Trainingstag für einen Wochentag; optional Übungen eines anderen Tags kopieren
export async function createDay(name, weekday = null, copyFromId = null) {
  const days = await db.select('plan_days', { columns: 'id,position' });
  const position = days.reduce((m, d) => Math.max(m, d.position + 1), 0);
  const [row] = await db.insert('plan_days', { name, weekday, position });
  if (copyFromId) {
    const src = await db.select('plan_exercises', { eq: { day_id: copyFromId }, order: ['position', 'asc'] });
    if (src.length) {
      await db.insert('plan_exercises', src.map((e, i) => ({
        day_id: row.id, position: i, name: e.name, machine: e.machine ?? null, setting: e.setting ?? null,
        sets: e.sets, reps: e.reps, weight: e.weight, rest_seconds: e.rest_seconds,
      })));
    }
  }
  return row;
}

export const renameDay = (id, name) => db.update('plan_days', id, { name });
export const deleteDay = (id) => db.remove('plan_days', id);

// Tag auf einen anderen Wochentag legen. Ist der Zieltag belegt, werden die
// beiden Tage getauscht (in drei Schritten, damit die Eindeutigkeit hält).
export async function moveDayToWeekday(id, weekday) {
  const days = await db.select('plan_days', { columns: 'id,weekday' });
  const me = days.find(d => d.id === id);
  if (!me || me.weekday === weekday) return;
  const other = days.find(d => d.weekday === weekday && d.id !== id);
  if (other) await db.update('plan_days', other.id, { weekday: null });
  await db.update('plan_days', id, { weekday });
  if (other) await db.update('plan_days', other.id, { weekday: me.weekday ?? null });
}

// Nach dem Training: neue Gewichte in den Plan übernehmen
export async function applyPlanWeights(changes) {
  await Promise.all(changes.map(c => db.update('plan_exercises', c.id, { weight: c.weight })));
}

export async function addExercise(dayId, ex, position) {
  const [row] = await db.insert('plan_exercises', { day_id: dayId, position, ...ex });
  return row;
}
export const updateExercise = (id, patch) => db.update('plan_exercises', id, patch);
export const deleteExercise = (id) => db.remove('plan_exercises', id);

// Speichert die neue Reihenfolge (nur geänderte Zeilen)
export async function saveOrder(table, items) {
  const changed = items.map((it, i) => [it, i]).filter(([it, i]) => it.position !== i);
  await Promise.all(changed.map(([it, i]) => db.update(table, it.id, { position: i })));
  changed.forEach(([it, i]) => { it.position = i; });
}

// ================================================================ Trainings
// Letzte Ausführung pro Übung (Sätze des jüngsten Trainings)
export async function lastPerformance(name) {
  const rows = await db.select('workout_sets', {
    eq: { exercise_name: name }, order: ['performed_at', 'desc'], limit: 40,
    columns: 'workout_id,set_number,weight,reps,performed_at',
  });
  if (!rows.length) return null;
  const wid = rows[0].workout_id;
  const sets = rows.filter(r => r.workout_id === wid).sort((a, b) => a.set_number - b.set_number);
  return { date: rows[0].performed_at, sets: sets.map(s => ({ weight: +s.weight, reps: +s.reps })) };
}

// Bisheriges Maximalgewicht vor einem Zeitpunkt
export async function previousBest(name, before) {
  const rows = await db.select('workout_sets', {
    eq: { exercise_name: name }, lt: { performed_at: before }, order: ['weight', 'desc'], limit: 1,
    columns: 'weight',
  });
  return rows.length ? +rows[0].weight : null;
}

export async function saveWorkout(state) {
  const ended = new Date();
  const started = new Date(state.startedAt);
  const performedAt = started.toISOString();
  const sets = [];
  state.exercises.forEach((ex, exIdx) => {
    let n = 0;
    ex.sets.forEach(s => {
      if (!s.done) return;
      sets.push({
        exercise_name: ex.name, exercise_order: exIdx, set_number: ++n,
        weight: s.weight || 0, reps: s.reps || 0, performed_at: performedAt,
      });
    });
  });
  const volume = sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
  const [workout] = await db.insert('workouts', {
    day_id: state.dayId, day_name: state.dayName,
    started_at: performedAt, ended_at: ended.toISOString(),
    duration_seconds: Math.max(1, Math.round((ended - started) / 1000)),
    volume: Math.round(volume * 100) / 100,
  });
  if (sets.length) {
    try {
      await db.insert('workout_sets', sets.map(s => ({ ...s, workout_id: workout.id })));
    } catch (err) {
      await db.remove('workouts', workout.id).catch(() => {}); // nichts Halbes speichern
      throw err;
    }
  }
  return workout;
}

export async function getWorkoutSummary(id) {
  const [workout] = await db.select('workouts', { eq: { id } });
  if (!workout) return null;
  const sets = await db.select('workout_sets', { eq: { workout_id: id }, order: ['set_number', 'asc'] });
  const byEx = new Map();
  sets.sort((a, b) => a.exercise_order - b.exercise_order || a.set_number - b.set_number)
    .forEach(s => {
      if (!byEx.has(s.exercise_name)) byEx.set(s.exercise_name, []);
      byEx.get(s.exercise_name).push({ weight: +s.weight, reps: +s.reps });
    });
  const exercises = [...byEx].map(([name, list]) => ({ name, sets: list, best: Math.max(...list.map(s => s.weight)) }));
  const prs = [];
  let firsts = 0;
  await Promise.all(exercises.map(async ex => {
    const prev = await previousBest(ex.name, workout.started_at);
    if (prev === null) firsts++;
    else if (ex.best > prev) prs.push({ name: ex.name, weight: ex.best, prev });
  }));
  prs.sort((a, b) => exercises.findIndex(e => e.name === a.name) - exercises.findIndex(e => e.name === b.name));
  return { workout, exercises, prs, firsts, setCount: sets.length };
}

export const deleteWorkout = (id) => db.remove('workouts', id);
export const listWorkouts = () => db.select('workouts', { order: ['started_at', 'desc'] });
export const listAllSets = () => db.select('workout_sets', {
  columns: 'id,workout_id,exercise_name,weight,reps,performed_at', order: ['performed_at', 'asc'],
});

// ================================================================ Läufe
export const listRuns = () => db.select('runs', { order: ['run_date', 'desc'] });
export const addRun = (run) => db.insert('runs', run).then(r => r[0]);
export const updateRun = (id, patch) => db.update('runs', id, patch);
export const deleteRun = (id) => db.remove('runs', id);

export const pace = (run) => run.duration_seconds / run.distance_km; // Sekunden pro km

export function runRecords(runs) {
  if (!runs.length) return { longest: null, fastest: null, best5k: null };
  const longest = runs.reduce((a, b) => (+b.distance_km > +a.distance_km ? b : a));
  const fastest = runs.reduce((a, b) => (pace(b) < pace(a) ? b : a));
  const five = runs.filter(r => +r.distance_km >= 5);
  const best5kRun = five.length ? five.reduce((a, b) => (pace(b) < pace(a) ? b : a)) : null;
  return {
    longest, fastest,
    best5k: best5kRun ? { run: best5kRun, seconds: pace(best5kRun) * 5, exact: Math.abs(best5kRun.distance_km - 5) < 0.05 } : null,
  };
}

// ================================================================ Übersicht
export const runDate = (r) => { const [y, m, d] = r.run_date.split('-').map(Number); return new Date(y, m - 1, d); };

// Aktivitäten pro Tag: { 'YYYY-MM-DD': { gym:[workouts], run:[runs] } }
export function activityByDay(workouts, runs) {
  const map = {};
  const get = (k) => (map[k] ||= { gym: [], run: [] });
  workouts.forEach(w => get(dateKey(w.started_at)).gym.push(w));
  runs.forEach(r => get(r.run_date).run.push(r));
  return map;
}

// Wochen in Folge mit mindestens einem Training. Die laufende Woche
// zählt mit, sobald trainiert wurde – sonst bricht sie die Serie (noch) nicht.
export function weekStreak(workouts, runs) {
  const weeks = new Set([
    ...workouts.map(w => weekKey(w.started_at)),
    ...runs.map(r => weekKey(runDate(r))),
  ]);
  const cursor = new Date();
  let streak = 0;
  if (!weeks.has(weekKey(cursor))) cursor.setDate(cursor.getDate() - 7);
  while (weeks.has(weekKey(cursor))) { streak++; cursor.setDate(cursor.getDate() - 7); }
  return streak;
}

export function sessionsThisWeek(workouts, runs) {
  const wk = weekKey(new Date());
  return workouts.filter(w => weekKey(w.started_at) === wk).length
    + runs.filter(r => weekKey(runDate(r)) === wk).length;
}

export const MACHINE_SUGGESTIONS = [
  'Langhantel', 'Kurzhanteln', 'Kabelzug', 'Multipresse (Smith)', 'Latzug-Maschine', 'Rudermaschine',
  'Brustpresse', 'Schulterpresse', 'Butterfly-Maschine', 'Beinpresse', 'Beinstrecker-Maschine',
  'Beinbeuger-Maschine', 'Hackenschmidt', 'Wadenmaschine', 'Klimmzugstange', 'Dip-Station', 'Bank',
];

export const EXERCISE_SUGGESTIONS = [
  'Bankdrücken', 'Schrägbankdrücken', 'Kurzhantel-Bankdrücken', 'Schulterdrücken', 'Seitheben',
  'Dips', 'Trizepsdrücken am Kabel', 'Liegestütze', 'Butterfly',
  'Klimmzüge', 'Latzug', 'Langhantelrudern', 'Kurzhantelrudern', 'Kabelrudern', 'Face Pulls', 'Bizepscurls', 'Hammercurls',
  'Kniebeugen', 'Kreuzheben', 'Rumänisches Kreuzheben', 'Beinpresse', 'Ausfallschritte', 'Beinstrecker', 'Beinbeuger',
  'Hip Thrust', 'Wadenheben', 'Plank', 'Beinheben hängend', 'Crunches am Kabel',
];
