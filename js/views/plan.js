import { listDays, createDay, WEEKDAYS, weekdayName, todayWeekday } from '../data.js';
import { topbar, icon, esc, sheet, toast, errorMessage } from '../ui.js';

const SUGGESTIONS = ['Push', 'Pull', 'Beine', 'Oberkörper', 'Unterkörper', 'Ganzkörper A', 'Ganzkörper B'];

// Name eines Trainings (neu oder umbenennen). Beim Neuanlegen kann man die
// Übungen eines anderen Tags übernehmen (z. B. Push am Montag und Donnerstag).
export function dayNameSheet({ title, value = '', ok, copyFrom = [] }) {
  return sheet({
    title,
    html: `
      <form>
        <label class="field"><span>Name des Trainings</span>
          <input class="input" name="name" maxlength="60" required autofocus value="${esc(value)}" placeholder="z. B. Push, Pull, Beine">
        </label>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin:-4px 0 16px">
          ${SUGGESTIONS.map(n => `<button type="button" class="chip" style="border:0;cursor:pointer;min-height:36px" data-suggest="${n}">${n}</button>`).join('')}
        </div>
        ${copyFrom.length ? `
          <label class="field"><span>Übungen übernehmen von</span>
            <select class="input" name="copy">
              <option value="">– nichts, leer beginnen –</option>
              ${copyFrom.map(d => `<option value="${d.id}">${esc(d.weekday ? `${weekdayName(d.weekday)}: ${d.name}` : d.name)} (${d.exerciseCount} Übung${d.exerciseCount === 1 ? '' : 'en'})</option>`).join('')}
            </select>
          </label>` : ''}
        <div class="sheet__actions">
          <button class="btn btn--block" type="submit">${esc(ok)}</button>
          <button class="btn btn--block btn--ghost" type="button" data-close>Abbrechen</button>
        </div>
      </form>`,
    onMount(el, close) {
      const f = el.querySelector('form');
      const input = f.elements.name;
      const copy = f.elements.copy;
      el.querySelectorAll('[data-suggest]').forEach(b => b.addEventListener('click', () => {
        input.value = b.dataset.suggest; input.focus();
      }));
      // Vorlage gewählt und noch kein Name → Name der Vorlage übernehmen
      copy?.addEventListener('change', () => {
        const src = copyFrom.find(d => d.id === copy.value);
        if (src && !input.value.trim()) input.value = src.name;
      });
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (!name) return;
        close(copyFrom.length ? { name, copyFrom: copy.value || null } : name);
      });
    },
  });
}

export async function render(el, _p, { navigate }) {
  const days = await listDays();
  const today = todayWeekday();
  const byWd = Object.fromEntries(days.filter(d => d.weekday).map(d => [d.weekday, d]));
  const loose = days.filter(d => !d.weekday);
  const trainingDays = Object.keys(byWd).length;

  el.innerHTML = `
    ${topbar({
      title: 'Wochenplan',
      sub: trainingDays ? `${trainingDays} Trainingstag${trainingDays === 1 ? '' : 'e'} pro Woche` : 'Lege fest, was du an welchem Tag trainierst',
    })}
    <div class="stack">
      ${WEEKDAYS.map((name, i) => {
        const wd = i + 1;
        const d = byWd[wd];
        const isToday = wd === today;
        return `
        <button class="card card--tap week-row ${d ? '' : 'week-row--rest'} ${isToday ? 'week-row--today' : ''}" data-wd="${wd}"
          aria-label="${name}: ${d ? esc(d.name) : 'Ruhetag'}${isToday ? ', heute' : ''}">
          <span class="week-row__day">${name.slice(0, 2)}${isToday ? '<small>Heute</small>' : ''}</span>
          <span class="grow">
            <span class="list-item__title">${d ? esc(d.name) : 'Ruhetag'}</span>
            <span class="list-item__meta" style="display:block">${d
              ? `${name} · ${d.exerciseCount} Übung${d.exerciseCount === 1 ? '' : 'en'}`
              : `${name} · tippen, um ein Training festzulegen`}</span>
          </span>
          ${d ? icon('chev', 'chev') : `<span class="week-row__add">${icon('plus')}</span>`}
        </button>`;
      }).join('')}
    </div>

    ${loose.length ? `
      <div class="section-title"><h2>Ohne Wochentag</h2></div>
      <p class="muted small" style="margin-bottom:10px">Diese Trainings sind noch keinem Tag zugeordnet. Öffne sie und wähle „Wochentag ändern“.</p>
      ${loose.map(d => `
        <a class="card card--tap list-item" href="#/plan/${d.id}" style="text-decoration:none">
          <span class="list-item__icon">${icon('dumbbell')}</span>
          <span class="grow">
            <span class="list-item__title">${esc(d.name)}</span>
            <span class="list-item__meta" style="display:block">${d.exerciseCount} Übung${d.exerciseCount === 1 ? '' : 'en'}</span>
          </span>
          ${icon('chev', 'chev')}
        </a>`).join('')}` : ''}
    <p class="muted small center mt">Tippe auf einen Tag, um das Training zu bearbeiten.</p>`;

  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-wd]');
    if (!b) return;
    const wd = Number(b.dataset.wd);
    if (byWd[wd]) return navigate(`/plan/${byWd[wd].id}`);
    const res = await dayNameSheet({
      title: `Training am ${weekdayName(wd)}`, ok: 'Festlegen',
      copyFrom: days.filter(d => d.exerciseCount),
    });
    if (!res) return;
    const { name, copyFrom } = typeof res === 'string' ? { name: res, copyFrom: null } : res;
    try {
      const day = await createDay(name, wd, copyFrom);
      navigate(`/plan/${day.id}`);
    } catch (err) { toast(errorMessage(err), 'error'); }
  });
}
