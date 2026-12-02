// Laufendes Training (lokal gespeichert, übersteht Neuladen) + Pausen-Timer.
const KEY = 'ip.active';
const REST_KEY = 'ip.rest';

export function getActive() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
export function saveActive(state) { localStorage.setItem(KEY, JSON.stringify(state)); }
export function clearActive() {
  localStorage.removeItem(KEY);
  stopRest();
}
export const hasActiveWorkout = () => !!getActive();

// ---------------------------------------------------------------- Pausen-Timer
let tick = null;
let audio = null;
let hideTimer = null;
const el = () => document.getElementById('rest-timer');

function beep() {
  try {
    if (!audio) return;
    const t = audio.currentTime;
    [0, 0.22, 0.44].forEach((off, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = i === 2 ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.exponentialRampToValueAtTime(0.25, t + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.18);
      o.connect(g).connect(audio.destination);
      o.start(t + off); o.stop(t + off + 0.2);
    });
  } catch { /* Ton ist optional */ }
}

export function startRest(seconds) {
  if (!seconds || seconds <= 0) return;
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { /* ok */ }
  localStorage.setItem(REST_KEY, JSON.stringify({ endsAt: Date.now() + seconds * 1000, total: seconds }));
  runTimer();
}

export function stopRest() {
  localStorage.removeItem(REST_KEY);
  clearInterval(tick); tick = null;
  clearTimeout(hideTimer);
  const t = el(); if (t) { t.hidden = true; t.classList.remove('over'); }
}

function adjustRest(delta) {
  const r = JSON.parse(localStorage.getItem(REST_KEY) || 'null');
  if (!r) return;
  r.endsAt += delta * 1000;
  r.total = Math.max(1, r.total + delta);
  if (r.endsAt <= Date.now()) return stopRest();
  localStorage.setItem(REST_KEY, JSON.stringify(r));
  update();
}

function update() {
  const r = JSON.parse(localStorage.getItem(REST_KEY) || 'null');
  const t = el();
  if (!r) { stopRest(); return; }
  const left = Math.ceil((r.endsAt - Date.now()) / 1000);
  t.hidden = false;
  if (left <= 0) {
    clearInterval(tick); tick = null;
    localStorage.removeItem(REST_KEY);
    t.classList.add('over');
    t.querySelector('#rest-time').textContent = 'Los geht’s!';
    t.querySelector('.rest-timer__bar span').style.width = '0%';
    navigator.vibrate?.([200, 100, 200]);
    beep();
    hideTimer = setTimeout(() => { t.hidden = true; t.classList.remove('over'); }, 4000);
    return;
  }
  t.classList.remove('over');
  const m = Math.floor(left / 60), s = left % 60;
  t.querySelector('#rest-time').textContent = `${m}:${String(s).padStart(2, '0')}`;
  t.querySelector('.rest-timer__bar span').style.width = `${Math.min(100, (left / r.total) * 100)}%`;
}

function runTimer() {
  clearInterval(tick);
  clearTimeout(hideTimer);
  update();
  tick = setInterval(update, 250);
}

export function initRestTimer() {
  el().addEventListener('click', (e) => {
    const b = e.target.closest('[data-rest]');
    if (!b) return;
    const v = b.dataset.rest;
    if (v === 'skip') stopRest();
    else adjustRest(Number(v));
  });
  if (localStorage.getItem(REST_KEY)) runTimer();
}
