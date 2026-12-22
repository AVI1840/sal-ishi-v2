-- האירועים הם מקור האמת. לא מעדכנים אותם ולא מוחקים אותם.
create table if not exists events (
  seq bigserial primary key,
  id uuid not null unique,
  at timestamptz not null default now(),
  actor text not null,
  role text not null,
  rules_version int not null,
  action jsonb not null
);
create or replace function no_change() returns trigger language plpgsql as $$
begin
  raise exception 'events are append-only';
end $$;
drop trigger if exists events_append_only on events;
create trigger events_append_only before update or delete or truncate on events for each statement execute function no_change();

-- פרטי זיהוי, בנפרד. מחיקת שורה כאן מנתקת את האדם מכל האירועים שלו.
create table if not exists identities (
  ext text primary key,
  first text not null,
  last text not null,
  phone text not null,
  created_at timestamptz not null default now()
);

create table if not exists users (
  id text primary key,
  name text not null,
  role text not null check (role in ('citizen','companion','provider','ops','state')),
  scope jsonb not null default '{}',
  active boolean not null default true
);

-- מי קרא מה. נפרד מהאירועים, כי קריאה לא משנה את המצב.
create table if not exists reads (
  n bigserial primary key,
  at timestamptz not null default now(),
  actor text not null,
  what text not null
);

-- תמונת מצב לטעינה מהירה. אפשר למחוק אותה בכל רגע, והיא תיבנה שוב מהאירועים.
create table if not exists snapshots (
  seq bigint primary key,
  world jsonb not null
);
create table if not exists meta (key text primary key, value text not null);
