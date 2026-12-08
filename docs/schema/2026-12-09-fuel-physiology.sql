-- Reference schema only (2026-12-09). NUTRIX keeps every record on the phone (localStorage, key beast-nutrition:v2);
-- nothing in the app reads or writes this. It mirrors the local model in case a server is added later:
--   nutrition fields  -> Entry.m (src/logic/store.ts; fru, glu, epa, dha in g; ca, p, na in mg)
--   hydration_logs    -> State.drinks (src/logic/wellness.ts Drink: na, glu, iso, temp)
--   supplement checks -> State.physio (src/logic/physio.ts)
-- Protein and amino-acid columns are deliberately absent: they stay as they are.

do $$ begin
  create type meal_timing_context as enum ('pre_workout', 'intra_workout', 'post_workout', 'general');
exception when duplicate_object then null; end $$;

alter table nutrition_logs
  add column if not exists carbs_glucose_g    numeric check (carbs_glucose_g >= 0),
  add column if not exists carbs_fructose_g   numeric check (carbs_fructose_g >= 0),
  add column if not exists fats_total_g       numeric check (fats_total_g >= 0),
  add column if not exists omega3_epa_dha_mg  numeric check (omega3_epa_dha_mg >= 0),
  add column if not exists calcium_mg         numeric check (calcium_mg >= 0),
  add column if not exists phosphorus_mg      numeric check (phosphorus_mg >= 0),
  add column if not exists sodium_mg          numeric check (sodium_mg >= 0),
  add column if not exists meal_timing_context meal_timing_context not null default 'general';

create table if not exists hydration_logs (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  logged_at     timestamptz not null default now(),
  water_ml      int not null check (water_ml > 0),
  sodium_mg     int not null default 0 check (sodium_mg >= 0),
  glucose_g     numeric not null default 0 check (glucose_g >= 0),
  is_isocaloric boolean not null default false,
  ambient_temp_c numeric
);
create index if not exists hydration_logs_user_time on hydration_logs (user_id, logged_at desc);
alter table hydration_logs enable row level security;
create policy hydration_logs_own on hydration_logs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

do $$ begin
  create type calorie_status as enum ('deficit', 'maintenance', 'surplus');
  create type training_day_kind as enum ('HILC', 'LIHC', 'HYBRID', 'REST');
exception when duplicate_object then null; end $$;

-- Non-protein protocol rows: one per calorie status and kind of day (the app computes the same in protocol()).
create table if not exists supplement_protocols (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  calorie_status calorie_status not null,
  day_kind       training_day_kind not null,
  item           text not null check (item in ('omega3', 'sodium', 'bone', 'bicarb')),
  priority       text not null check (priority in ('high', 'normal', 'optional')),
  target         text not null,
  unique (user_id, calorie_status, day_kind, item)
);
alter table supplement_protocols enable row level security;
create policy supplement_protocols_own on supplement_protocols for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
