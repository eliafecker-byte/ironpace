// Kleine UI-Helfer: Escaping, Icons, Toast, Bottom-Sheet, Formatierung, Datum.

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- Icons
const P = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  chev: '<path d="M9 5l7 7-7 7"/>',
  up: '<path d="M6 15l6-6 6 6"/>',
  down: '<path d="M6 9l6 6 6-6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  logout: '<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h11"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  dumbbell: '<path d="M6.5 6v12M17.5 6v12M3 9v6M21 9v6M6.5 12h11"/>',
  run: '<path d="M2 19h20"/><path d="M3 19v-8l3 1 2-4 3 4 6 2.2c2.6.9 4 2.3 4 4.3V19"/>',
  fire: '<path d="M12 21c4 0 7-2.7 7-6.6 0-3.4-2.3-5.6-4-7.4-.3 2-1.3 3.2-2.5 3.6C12.8 7 11.6 4.6 9 3c.4 3.6-4 6-4 11.2C5 18.2 8 21 12 21z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5v1.5A3.5 3.5 0 0 0 8.5 11M16 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 13v4M8.5 20h7M9.5 17h5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  weight: '<path d="M6 8h12l2 12H4z"/><circle cx="12" cy="5" r="2"/>',
  route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H16a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h7.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
};
export const icon = (name, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${P[name] || ''}</svg>`;

// ---------------------------------------------------------------- Toast
let toastTimer;
export function toast(msg, type = '') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast' + (type ? ` toast--${type}` : '');
  el.hidden = false;
  // Animation neu starten
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, type === 'error' ? 4500 : 2400);
}

export function errorMessage(err) {
  const m = String(err?.message || err || '');
  if (/Invalid login credentials/i.test(m)) return 'E-Mail oder Passwort falsch.';
  if (/Email not confirmed/i.test(m)) return 'Bitte bestätige zuerst deine E-Mail-Adresse.';
  if (/already registered|already been registered/i.test(m)) return 'Diese E-Mail ist schon registriert – bitte einloggen.';
  if (/Password should be at least/i.test(m)) return 'Das Passwort muss mindestens 6 Zeichen haben.';
  if (/rate limit/i.test(m)) return 'Zu viele Versuche – bitte kurz warten.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Keine Verbindung. Bitte Internet prüfen.';
  return m || 'Etwas ist schiefgelaufen.';
}

// ---------------------------------------------------------------- Bottom-Sheet
// sheet({ title, html, onMount(el, close) }) → Promise mit dem Wert aus close(value)
export function sheet({ title = '', html = '', onMount } = {}) {
  return new Promise((resolve) => {
    const root = document.getElementById('sheet-root');
    const backdrop = document.createElement('div');
    backdrop.className = 'sheet-backdrop';
    backdrop.innerHTML = `
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet__grip"></div>
        ${title ? `<h2 class="sheet__title">${esc(title)}</h2>` : ''}
        <div class="sheet__body">${html}</div>
      </div>`;
    root.appendChild(backdrop);
    const panel = backdrop.querySelector('.sheet');
    let done = false;
    const close = (value) => {
      if (done) return; done = true;
      document.removeEventListener('keydown', onKey);
      backdrop.classList.add('closing');
      setTimeout(() => backdrop.remove(), reducedMotion() ? 0 : 180);
      resolve(value);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(undefined); };
    document.addEventListener('keydown', onKey);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(undefined); });
    backdrop.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) close(undefined);
    });
    onMount?.(panel, close);
    const first = panel.querySelector('[autofocus]');
    if (first) setTimeout(() => first.focus(), 60);
  });
}

export function confirmSheet({ title, text = '', ok = 'OK', danger = false, cancel = 'Abbrechen' }) {
  return sheet({
    title,
    html: `
      ${text ? `<p class="form-note">${esc(text)}</p>` : ''}
      <div class="sheet__actions">
        <button class="btn btn--block ${danger ? 'btn--danger' : ''}" data-ok>${esc(ok)}</button>
        <button class="btn btn--block btn--ghost" data-close>${esc(cancel)}</button>
      </div>`,
    onMount: (el, close) => el.querySelector('[data-ok]').addEventListener('click', () => close(true)),
  }).then(Boolean);
}

// ---------------------------------------------------------------- Zahlen & Zeit
export const parseNum = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.').trim());
  return Number.isFinite(n) ? n : NaN;
};
export const fmtNum = (n, digits = 1) =>
  Number(n || 0).toLocaleString('de-CH', { maximumFractionDigits: digits });
export const fmtKg = (n) => `${fmtNum(n, 2)} kg`;

// Sekunden → "1:05:09" bzw. "5:09"
export function fmtDuration(sec, { forceHours = false } = {}) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const pad = (x) => String(x).padStart(2, '0');
  return h || forceHours ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
// Sekunden → "1 h 05 min" / "42 min"
export function fmtDurationWords(sec) {
  const m = Math.round(sec / 60);
  if (m < 1) return '< 1 min';
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}
// Pace in Sekunden pro km → "5:12"
export const fmtPace = (secPerKm) => (Number.isFinite(secPerKm) && secPerKm > 0 ? fmtDuration(secPerKm) : '–');

// "45:30", "1:02:03", "42" (Minuten) → Sekunden
export function parseDuration(text) {
  const t = String(text || '').trim().replace(/[.,]/g, ':');
  if (!t) return NaN;
  const parts = t.split(':').map(p => (p === '' ? NaN : Number(p)));
  if (parts.some(p => !Number.isFinite(p) || p < 0)) return NaN;
  if (parts.length === 1) return parts[0] * 60;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return NaN;
}

// ---------------------------------------------------------------- Datum (lokal, Woche ab Montag)
export const pad2 = (n) => String(n).padStart(2, '0');
export const dateKey = (d) => {
  d = new Date(d);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};
export const todayKey = () => dateKey(new Date());
export const fromKey = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
export function weekStart(d) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
export const weekKey = (d) => dateKey(weekStart(d));
export const fmtDate = (d, opts = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(d).toLocaleDateString('de-CH', opts);
export const fmtDateShort = (d) => new Date(d).toLocaleDateString('de-CH', { day: 'numeric', month: 'numeric' });
export const fmtWeekday = (d) => new Date(d).toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' });

export const topbar = ({ title, sub = '', back = '', actions = '' }) => `
  <header class="topbar">
    ${back ? `<a class="back" href="${back}" aria-label="Zurück">${icon('back')}</a>` : ''}
    <div class="topbar__titles">
      <h1>${esc(title)}</h1>
      ${sub ? `<div class="sub">${sub}</div>` : ''}
    </div>
    ${actions}
  </header>`;
