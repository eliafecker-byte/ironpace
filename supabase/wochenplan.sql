-- =====================================================================
--  IronPace – Erweiterung "Wochenplan + Geräte"
--  Für bestehende Projekte im SQL Editor ausführen (schema.sql enthält
--  die Spalten für neue Projekte bereits). Kann mehrfach laufen.
-- =====================================================================

-- Jeder Trainingstag gehört zu einem Wochentag (1 = Montag … 7 = Sonntag).
-- Pro Wochentag höchstens ein Training. Leer = noch keinem Tag zugeordnet.
alter table public.plan_days add column if not exists weekday smallint
  check (weekday between 1 and 7);
create unique index if not exists plan_days_user_weekday_uidx
  on public.plan_days (user_id, weekday) where weekday is not null;

-- Gerät/Maschine und Einstellung (z. B. "Sitz 4, Polster 2") pro Übung
alter table public.plan_exercises add column if not exists machine text
  check (machine is null or char_length(machine) <= 80);
alter table public.plan_exercises add column if not exists setting text
  check (setting is null or char_length(setting) <= 120);
