import { auth, DEMO } from '../db.js';
import { esc, errorMessage, icon } from '../ui.js';

export async function render(el, _params, { navigate }) {
  let mode = 'login';

  const draw = (message = '', error = '') => {
    const email = el.querySelector('#email')?.value || '';
    el.innerHTML = `
      <section class="auth">
        <div class="brand"><span class="brand__mark">${icon('dumbbell')}</span>IronPace</div>
        <h1 class="auth__hero">Stärker.<br>Schneller.<br><em>Jede Woche.</em></h1>
        <p class="auth__lead">Dein Trainings-Tracker für Krafttraining und Joggen.</p>

        ${DEMO ? `<div class="demo-banner"><strong>Demo-Modus:</strong> Supabase ist noch nicht verbunden.
          Du kannst jede E-Mail eingeben – die Daten bleiben nur in diesem Browser.</div>` : ''}

        <div class="segmented" role="tablist">
          <button role="tab" type="button" data-mode="login" aria-selected="${mode === 'login'}">Einloggen</button>
          <button role="tab" type="button" data-mode="signup" aria-selected="${mode === 'signup'}">Registrieren</button>
        </div>

        <form novalidate>
          <label class="field"><span>E-Mail</span>
            <input class="input" id="email" type="email" autocomplete="email" inputmode="email" required value="${esc(email)}" placeholder="du@beispiel.ch">
          </label>
          <label class="field"><span>Passwort</span>
            <input class="input" id="password" type="password" required minlength="6"
              autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" placeholder="Mindestens 6 Zeichen">
          </label>
          ${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}
          ${message ? `<p class="form-note" role="status">${esc(message)}</p>` : ''}
          <button class="btn btn--block btn--lg" type="submit">${mode === 'login' ? 'Einloggen' : 'Konto erstellen'}</button>
        </form>
        <p class="muted small center mt">Du bleibst eingeloggt, bis du dich abmeldest.</p>
      </section>`;
  };

  draw();

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]');
    if (!b || b.dataset.mode === mode) return;
    mode = b.dataset.mode;
    draw();
  });

  el.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = el.querySelector('#email').value.trim();
    const password = el.querySelector('#password').value;
    if (!/^\S+@\S+\.\S+$/.test(email)) return draw('', 'Bitte eine gültige E-Mail-Adresse eingeben.');
    if (password.length < 6) return draw('', 'Das Passwort muss mindestens 6 Zeichen haben.');

    const btn = el.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = 'Bitte warten …';
    try {
      const res = mode === 'login' ? await auth.signIn(email, password) : await auth.signUp(email, password);
      if (res.needsConfirmation) {
        mode = 'login';
        draw('Fast geschafft! Wir haben dir eine E-Mail geschickt. Klicke auf den Link darin und logge dich danach hier ein.');
        return;
      }
      navigate('/home');
    } catch (err) {
      draw('', errorMessage(err));
    }
  });
}
