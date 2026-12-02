import { listDays, createDay } from '../data.js';
import { topbar, icon, esc, sheet, toast, errorMessage } from '../ui.js';

export function dayNameSheet({ title, value = '', ok }) {
  return sheet({
    title,
    html: `
      <form>
        <label class="field"><span>Name</span>
          <input class="input" name="name" maxlength="60" required autofocus value="${esc(value)}" placeholder="z. B. Push, Pull, Beine">
        </label>
        <div class="row" style="gap:8px;flex-wrap:wrap;margin:-4px 0 16px">
          ${['Push', 'Pull', 'Beine', 'Ganzkörper A', 'Ganzkörper B', 'Oberkörper', 'Unterkörper']
            .map(n => `<button type="button" class="chip" style="border:0;cursor:pointer;min-height:36px" data-suggest="${n}">${n}</button>`).join('')}
        </div>
        <div class="sheet__actions">
          <button class="btn btn--block" type="submit">${esc(ok)}</button>
          <button class="btn btn--block btn--ghost" type="button" data-close>Abbrechen</button>
        </div>
      </form>`,
    onMount(el, close) {
      const input = el.querySelector('input');
      el.querySelectorAll('[data-suggest]').forEach(b => b.addEventListener('click', () => {
        input.value = b.dataset.suggest; input.focus();
      }));
      el.querySelector('form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = input.value.trim();
        if (name) close(name);
      });
    },
  });
}

export async function render(el, _p, { navigate }) {
  const days = await listDays();

  el.innerHTML = `
    ${topbar({
      title: 'Trainingsplan',
      sub: days.length ? `${days.length} Trainingstag${days.length === 1 ? '' : 'e'}` : '',
      actions: `<button class="icon-btn icon-btn--accent" data-add aria-label="Trainingstag hinzufügen">${icon('plus')}</button>`,
    })}
    ${days.length ? days.map(d => `
      <a class="card card--tap list-item" href="#/plan/${d.id}" style="text-decoration:none">
        <span class="list-item__icon">${icon('dumbbell')}</span>
        <span class="grow">
          <span class="list-item__title">${esc(d.name)}</span>
          <span class="list-item__meta" style="display:block">${d.exerciseCount} Übung${d.exerciseCount === 1 ? '' : 'en'}</span>
        </span>
        ${icon('chev', 'chev')}
      </a>`).join('') : `
      <div class="empty">
        <strong>Noch kein Trainingstag</strong>
        Lege deinen ersten Tag an, z. B. „Push“, „Pull“ oder „Ganzkörper A“.
      </div>`}
    <button class="btn btn--block btn--ghost mt" data-add>${icon('plus')} Trainingstag hinzufügen</button>`;

  el.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', async () => {
    const name = await dayNameSheet({ title: 'Neuer Trainingstag', ok: 'Erstellen' });
    if (!name) return;
    try {
      const day = await createDay(name);
      navigate(`/plan/${day.id}`);
    } catch (err) { toast(errorMessage(err), 'error'); }
  }));
}
