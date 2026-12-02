# IronPace – Trainings-Tracker für Krafttraining & Joggen

**Live:** <https://eliafecker-byte.github.io/ironpace/>

Mobile-first Web-App (HTML, CSS, JavaScript – kein Build-Schritt nötig).
Login und Datenbank über **Supabase**, Hosting über **GitHub Pages**.

- Trainingsplan mit eigenen Tagen und Übungen (Sätze, Wiederholungen, Gewicht, Pause)
- Live-Training mit wischbaren Slides, „Letztes Mal“-Anzeige, Pausen-Timer und Zusammenfassung
- Joggen mit automatischer Pace und Bestleistungen
- Monatskalender, Wochen-Streak, Wochenziel
- Fortschritts-Diagramme (Chart.js) und 3D-Objekte (Three.js)

Ohne Supabase-Zugangsdaten läuft die App im **Demo-Modus**: Alles funktioniert,
die Daten bleiben aber nur im jeweiligen Browser.

---

## 1. Lokal ausprobieren (Demo-Modus)

Im Ordner `IronPace` in PowerShell:

```powershell
py dev_server.py
```

Dann im Browser `http://localhost:5500` öffnen. Eine beliebige E-Mail und ein
Passwort mit mind. 6 Zeichen eingeben → du bist im Demo-Modus.

> Die Seite direkt per Doppelklick auf `index.html` zu öffnen funktioniert **nicht**
> (JavaScript-Module brauchen einen Webserver).

---

## 2. Supabase einrichten (ca. 10 Minuten)

### 2.1 Projekt erstellen
1. Auf <https://supabase.com> mit GitHub oder E-Mail registrieren (Gratis-Plan).
2. **New project** klicken.
3. Name: `ironpace`, ein **Datenbank-Passwort** vergeben (gut aufbewahren, die App braucht es nicht),
   Region: **Central EU (Zurich)** oder **Frankfurt**.
4. **Create new project** – warten, bis das Projekt bereit ist (1–2 Minuten).

### 2.2 Tabellen und Sicherheit anlegen
1. Links im Menü **SQL Editor** öffnen → **New query**.
2. Den kompletten Inhalt von [`supabase/schema.sql`](supabase/schema.sql) hineinkopieren.
3. **Run** klicken. Es sollte „Success. No rows returned“ erscheinen.

Damit gibt es die Tabellen `settings`, `plan_days`, `plan_exercises`, `workouts`,
`workout_sets` und `runs` – alle mit **Row Level Security**: Jeder eingeloggte Nutzer
sieht und ändert nur seine eigenen Zeilen. Unter **Table Editor** siehst du die
Tabellen; beim Schloss-Symbol steht „RLS enabled“.

### 2.3 Login per E-Mail prüfen
1. **Authentication → Sign In / Providers** → **Email** muss aktiviert sein (Standard).
2. **Confirm email**:
   - **An** (Standard): Nach der Registrierung kommt eine Bestätigungs-Mail. Der Gratis-Plan
     verschickt nur wenige Mails pro Stunde – für ein paar Nutzer reicht das.
   - **Aus**: Man ist nach der Registrierung sofort eingeloggt. Praktisch für den persönlichen Gebrauch.

### 2.4 Keys in die App eintragen
1. **Project Settings → API Keys** (oder oben auf **Connect**).
2. Kopiere die **Project URL** (`https://xxxx.supabase.co`) und den
   **Publishable key** (`sb_publishable_…`) bzw. bei älteren Projekten den **anon public** Key.
3. In [`js/config.js`](js/config.js) eintragen:

```js
export const SUPABASE_URL = 'https://xxxx.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_xxxxxxxxxxxx';
```

> ✅ Der publishable/anon Key darf öffentlich im Code stehen – die Daten schützt RLS.
> ⛔ Den **secret** bzw. **service_role** Key niemals in die App oder auf GitHub kopieren!

Jetzt `py dev_server.py` neu laden: Der Demo-Hinweis ist weg, du kannst ein echtes Konto erstellen.

---

## 3. Online stellen mit GitHub Pages

### 3.1 Repository erstellen
1. Auf <https://github.com> einloggen → **New repository**.
2. Name z. B. `ironpace`, Sichtbarkeit **Public** (GitHub Pages ist im Gratis-Konto nur für öffentliche Repos verfügbar),
   **Create repository**.

### 3.2 Dateien hochladen
**Variante A – im Browser (am einfachsten):**
Im neuen Repo **uploading an existing file** klicken und den **Inhalt** des Ordners `IronPace`
(also `index.html`, `css/`, `js/`, `icons/`, `supabase/`, `manifest.webmanifest`, `.nojekyll`, `README.md`)
hineinziehen → **Commit changes**.

**Variante B – mit Git (PowerShell im Ordner `IronPace`):**

```powershell
git init
git add .
git commit -m "IronPace"
git branch -M main
git remote add origin https://github.com/DEIN-NAME/ironpace.git
git push -u origin main
```

### 3.3 Pages aktivieren
1. Im Repo **Settings → Pages**.
2. **Source: Deploy from a branch**, Branch **main**, Ordner **/ (root)** → **Save**.
3. Nach 1–2 Minuten ist die App erreichbar unter
   `https://DEIN-NAME.github.io/ironpace/`

### 3.4 Supabase die Adresse mitteilen (wichtig für Bestätigungs-Mails)
In Supabase **Authentication → URL Configuration**:
- **Site URL**: `https://DEIN-NAME.github.io/ironpace/`
- **Redirect URLs** → **Add URL**: `https://DEIN-NAME.github.io/ironpace/` und `http://localhost:5500`

### 3.5 Aufs Handy
Die Adresse auf dem Handy öffnen →
- iPhone (Safari): Teilen → **Zum Home-Bildschirm**
- Android (Chrome): Menü ⋮ → **App installieren** / **Zum Startbildschirm hinzufügen**

Dann startet IronPace wie eine App im Vollbild.

### Änderungen veröffentlichen
Dateien im Repo ersetzen (Variante A) oder `git add . ; git commit -m "Update" ; git push` (Variante B).
GitHub Pages aktualisiert sich nach etwa einer Minute.

---

## 4. Gut zu wissen

- **Wochenplan:** Unter **Plan** legst du für jeden Wochentag fest, was du trainierst
  (z. B. Mo Push, Di Pull, Mi Ruhetag). Unter **Training** erscheint jeweils das Training
  von heute. Ist ein Tag schon belegt, tauscht „Wochentag ändern“ die beiden Trainings.
  Gleiche Übungen an mehreren Tagen? Beim Anlegen „Übungen übernehmen von …“ wählen.
- **Gerät und Einstellung:** Pro Übung kannst du Maschine und Einstellung (z. B. „Sitz 4“)
  eintragen. Im Training stehen Gerät, Einstellung und Gewicht oben auf jeder Übung.
  Hebst du mehr oder weniger als geplant, bietet „Training abschliessen“ an, die neuen
  Gewichte in den Plan zu übernehmen.
- **Bestehendes Projekt aktualisieren:** Wer IronPace schon vor dem Wochenplan eingerichtet
  hat, führt einmal [`supabase/wochenplan.sql`](supabase/wochenplan.sql) im SQL Editor aus.
- **Gratis-Plan Supabase:** Projekte werden nach **7 Tagen ohne Aktivität pausiert**.
  Im Dashboard mit **Restore** wieder aufwecken – die Daten bleiben erhalten.
- **Pausen-Timer:** Ton und Vibration funktionieren, solange die App offen ist.
  Auf dem iPhone gibt es keine Vibration über den Browser.
- **Laufendes Training** wird auf dem Gerät zwischengespeichert – auch nach Neuladen
  geht nichts verloren. In der Datenbank landet es erst mit „Speichern & beenden“
  (nur abgehakte Sätze).
- **„Letztes Mal“ und Bestleistungen** werden über den **Übungsnamen** verknüpft.
  Gleich schreiben, z. B. immer „Bankdrücken“.
- **Schnellste 5 km** wird aus der Pace deiner Läufe ab 5 km berechnet
  (es gibt keine GPS-Zwischenzeiten).
- **Streak** = Wochen in Folge mit mindestens einem Training (Gym oder Joggen).
  Die laufende Woche bricht die Serie nicht, solange sie noch nicht vorbei ist.
- **Bewegung reduzieren:** Ist das im Betriebssystem eingeschaltet, sind Animationen aus
  und die 3D-Objekte stehen still.

## 5. Ordnerstruktur

```
IronPace/
├─ index.html            Grundgerüst + Navigation unten
├─ css/styles.css        Design (Dark Mode, Akzentfarbe Lime/Cyan)
├─ js/
│  ├─ config.js          ← Supabase-URL und Key hier eintragen
│  ├─ app.js             Router, Login-Status
│  ├─ db.js              Supabase bzw. Demo-Speicher
│  ├─ data.js            Plan, Trainings, Läufe, Statistiken
│  ├─ session.js         Laufendes Training + Pausen-Timer
│  ├─ ui.js              Hilfsfunktionen (Sheets, Formatierung, Datum)
│  ├─ three-scenes.js    3D-Hantel und 3D-Laufschuh
│  └─ views/             Seiten: auth, home, plan, plan-day, training, live, summary, runs, progress
├─ supabase/schema.sql   Tabellen + Row Level Security
├─ supabase/wochenplan.sql  Update für ältere Installationen
├─ icons/icon.svg        App-Icon
├─ manifest.webmanifest  „Zum Home-Bildschirm“
└─ dev_server.py         Lokaler Testserver (nicht für GitHub Pages nötig)
```

## 6. Probleme?

| Problem | Lösung |
|---|---|
| „Bitte bestätige zuerst deine E-Mail-Adresse“ | Link in der Mail anklicken oder in Supabase *Confirm email* ausschalten. |
| Bestätigungs-Link führt auf `localhost` | Site URL in Supabase (Schritt 3.4) auf die GitHub-Pages-Adresse setzen. |
| „Zu viele Versuche“ | Mail-Limit des Gratis-Plans – kurz warten oder *Confirm email* ausschalten. |
| Fehler „permission denied“ / „row-level security“ | `schema.sql` nochmals komplett im SQL Editor ausführen. |
| Seite bleibt weiss | Browser-Konsole öffnen (F12). Meist ist `js/config.js` fehlerhaft (Anführungszeichen?). |
| Diagramme/3D fehlen | Chart.js und Three.js kommen aus dem Internet (jsDelivr) – Verbindung prüfen. |
