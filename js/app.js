// Einstieg: Login-Status prüfen, Hash-Router, Navigation.
import { auth, DEMO } from './db.js';
import { toast, errorMessage, reducedMotion } from './ui.js';
import { hasActiveWorkout, initRestTimer } from './session.js';

const routes = [
  { re: /^\/login$/, view: 'auth', public: true },
  { re: /^\/home$/, view: 'home' },
  { re: /^\/plan$/, view: 'plan' },
  { re: /^\/plan\/([\w-]+)$/, view: 'plan-day' },
  { re: /^\/training$/, view: 'training' },
  { re: /^\/training\/live$/, view: 'live', bare: false },
  { re: /^\/training\/summary\/([\w-]+)$/, view: 'summary' },
  { re: /^\/joggen$/, view: 'runs' },
  { re: /^\/fortschritt$/, view: 'progress' },
];

const viewEl = document.getElementById('view');
const tabbar = document.getElementById('tabbar');
let cleanup = null;
let renderToken = 0;

export const navigate = (path) => { location.hash = '#' + path; };

function currentPath() {
  const h = location.hash.slice(1);
  return h.startsWith('/') ? h.split('?')[0] : '';
}

async function router() {
  const path = currentPath();
  if (!auth.user) {
    if (path !== '/login') return navigate('/login');
  } else if (!path || path === '/login') {
    return navigate('/home');
  }
  const route = routes.find(r => r.re.test(path));
  if (!route) return navigate(auth.user ? '/home' : '/login');
  const params = path.match(route.re).slice(1);
  const token = ++renderToken;

  try { cleanup?.(); } catch (e) { console.error(e); }
  cleanup = null;

  // Navigation unten
  tabbar.hidden = !!route.public;
  const tab = path.split('/')[1];
  tabbar.querySelectorAll('a').forEach(a => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  updateLiveDot();

  let mod;
  try {
    mod = await import(`./views/${route.view}.js`);
  } catch (err) {
    console.error(err);
    toast('Seite konnte nicht geladen werden. Bitte neu laden.', 'error');
    return;
  }
  if (token !== renderToken) return; // inzwischen weiter navigiert

  const el = document.createElement('main');
  el.id = 'view';
  el.className = 'view' + (route.public ? ' view--bare' : '');
  document.getElementById('view').replaceWith(el);
  if (!reducedMotion()) el.classList.add('view-enter');
  window.scrollTo(0, 0);

  try {
    const c = await mod.render(el, params, { navigate });
    if (token === renderToken) cleanup = typeof c === 'function' ? c : null;
    else if (typeof c === 'function') c();
  } catch (err) {
    console.error(err);
    if (token === renderToken) {
      el.innerHTML = `<div class="empty mt"><strong>Laden fehlgeschlagen</strong>${errorMessage(err)}</div>`;
    }
  }
}

export function updateLiveDot() {
  tabbar.querySelector('.tabbar__dot').hidden = !hasActiveWorkout();
}

async function boot() {
  viewEl.innerHTML = '<div class="empty mt" style="border:0">Lädt …</div>';
  try {
    await auth.init();
  } catch (err) {
    console.error(err);
    toast(errorMessage(err), 'error');
  }
  auth.onChange((user) => {
    if (!user) toast('Du wurdest abgemeldet.');
    router();
  });
  if (DEMO) console.info('IronPace läuft im Demo-Modus (Daten nur lokal).');
  initRestTimer();
  window.addEventListener('hashchange', router);
  router();
}

boot();
