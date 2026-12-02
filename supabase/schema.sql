-- =====================================================================
--  IronPace – Datenbank-Schema für Supabase
--  Im Supabase-Dashboard: SQL Editor → "New query" → alles einfügen → Run
--  Das Skript kann gefahrlos mehrfach ausgeführt werden.
-- =====================================================================

-- ---------------------------------------------------------------- Tabellen

-- Einstellungen pro Nutzer (z. B. Wochenziel)
create table if not exists public.settings (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  weekly_goal int  not null default 3 check (weekly_goal between 1 and 14),
  updated_at  timestamptz not null default now()
);

-- Trainingstage im Wochenplan (Montag = 1 … Sonntag = 7)
create table if not exists public.plan_days (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  weekday    smallint check (weekday between 1 and 7),
  position   int  not null default 0,
  created_at timestamptz not null default now()
);

-- Übungen eines Trainingstags
create table if not exists public.plan_exercises (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day_id       uuid not null references public.plan_days (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 80),
  machine      text check (machine is null or char_length(machine) <= 80),
  setting      text check (setting is null or char_length(setting) <= 120),
  sets        int  not null default 3  check (sets between 1 and 20),
  reps         int  not null default 10 check (reps between 1 and 100),
  weight       numeric(6,2) not null default 0 check (weight between 0 and 1000),
  rest_seconds int  not null default 90 check (rest_seconds between 0 and 900),
  position     int  not null default 0,
  created_at   timestamptz not null default now()
);

-- Absolvierte Krafttrainings
create table if not exists public.workouts (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day_id           uuid references public.plan_days (id) on delete set null,
  day_name         text not null,
  started_at       timestamptz not null,
  ended_at         timestamptz not null,
  duration_seconds int not null check (duration_seconds >= 0),
  volume           numeric(10,2) not null default 0,
  created_at       timestamptz not null default now()
);

-- Einzelne Sätze eines Trainings
create table if not exists public.workout_sets (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id     uuid not null references public.workouts (id) on delete cascade,
  exercise_name  text not null,
  exercise_order int  not null default 0,
  set_number     int  not null,
  weight         numeric(6,2) not null default 0 check (weight between 0 and 1000),
  reps           int  not null default 0 check (reps between 0 and 1000),
  performed_at   timestamptz not null,
  created_at     timestamptz not null default now()
);

-- Läufe
create table if not exists public.runs (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  run_date         date not null,
  distance_km      numeric(6,2) not null check (distance_km > 0 and distance_km <= 500),
  duration_seconds int  not null check (duration_seconds > 0),
  note             text check (note is null or char_length(note) <= 500),
  created_at       timestamptz not null default now()
);

-- Nachträglich hinzugekommene Spalten (für ältere Installationen)
alter table public.plan_days      add column if not exists weekday smallint check (weekday between 1 and 7);
alter table public.plan_exercises add column if not exists machine text check (machine is null or char_length(machine) <= 80);
alter table public.plan_exercises add column if not exists setting text check (setting is null or char_length(setting) <= 120);

-- ---------------------------------------------------------------- Indizes
create index if not exists plan_days_user_idx       on public.plan_days (user_id, position);
create unique index if not exists plan_days_user_weekday_uidx on public.plan_days (user_id, weekday) where weekday is not null;
create index if not exists plan_exercises_day_idx   on public.plan_exercises (day_id, position);
create index if not exists plan_exercises_user_idx  on public.plan_exercises (user_id);
create index if not exists workouts_user_idx        on public.workouts (user_id, started_at desc);
create index if not exists workouts_day_idx         on public.workouts (day_id);
create index if not exists workout_sets_workout_idx on public.workout_sets (workout_id);
create index if not exists workout_sets_ex_idx      on public.workout_sets (user_id, exercise_name, performed_at desc);
create index if not exists runs_user_idx            on public.runs (user_id, run_date desc);

-- ---------------------------------------------------------------- Row Level Security
-- Jede Zeile gehört genau einem Nutzer. Eingeloggte Nutzer sehen und ändern
-- nur ihre eigenen Zeilen; nicht eingeloggte Besucher sehen gar nichts.
do $$
declare
  t text;
begin
  foreach t in array array['settings', 'plan_days', 'plan_exercises', 'workouts', 'workout_sets', 'runs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);

    execute format('drop policy if exists "own_select" on public.%I', t);
    execute format('drop policy if exists "own_insert" on public.%I', t);
    execute format('drop policy if exists "own_update" on public.%I', t);
    execute format('drop policy if exists "own_delete" on public.%I', t);

    execute format('create policy "own_select" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "own_insert" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own_update" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "own_delete" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

-- Zusätzlich: Übungen und Sätze dürfen nur an EIGENE Tage/Trainings gehängt werden.
drop policy if exists "own_insert" on public.plan_exercises;
create policy "own_insert" on public.plan_exercises for insert to authenticated
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.plan_days d where d.id = day_id and d.user_id = (select auth.uid())));

drop policy if exists "own_insert" on public.workout_sets;
create policy "own_insert" on public.workout_sets for insert to authenticated
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid())));
