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
-- גרסת המנוע שרשמה את האירוע
alter table events add column if not exists engine int not null default 1;
create or replace function public.no_change() returns trigger language plpgsql as $$
begin
  raise exception 'events are append-only';
end $$;
drop trigger if exists events_append_only on events;
create trigger events_append_only before update or delete or truncate on events for each statement execute function public.no_change();

-- פרטי זיהוי, בנפרד. מחיקת שורה כאן מנתקת את האדם מכל האירועים שלו.
create table if not exists identities (
  ext text primary key,
  first text not null,
  last text not null,
  phone text not null,
  created_at timestamptz not null default now()
);
-- כתובת ואיש קשר (JSON), נשמרים באותה טבלה נפרדת
alter table identities add column if not exists address text;
alter table identities add column if not exists contact text;

-- משתמשים והרשאות משותפים לכל הרשויות. כל השאר נמצא בסכמה של הרשות.
create table if not exists public.users (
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

-- הודעות יוצאות. נכתבות יחד עם הפעולה שיצרה אותן.
create table if not exists messages (
  n bigserial primary key,
  at timestamptz not null default now(),
  event uuid not null,
  kind text not null check (kind in ('person','provider')),
  target text not null,
  text text not null,
  status text not null default 'new' check (status in ('new','sent','failed')),
  tries int not null default 0,
  next_at timestamptz not null default now(),
  done_at timestamptz,
  error text,
  unique (event, kind, target)
);
create index if not exists messages_due on messages (next_at) where status = 'new';

-- מי שינה הרשאות למי. כמו האירועים, רק מוסיפים.
create table if not exists public.user_log (
  n bigserial primary key,
  at timestamptz not null default now(),
  actor text not null,
  target text not null,
  change jsonb not null
);
drop trigger if exists user_log_append_only on public.user_log;
create trigger user_log_append_only before update or delete or truncate on public.user_log for each statement execute function public.no_change();

-- קישור אישי לאזרח. הקישור והקוד נשמרים רק כגיבוב.
create table if not exists public.links (
  user_id text primary key references public.users(id),
  token text not null unique,
  code text,
  code_until timestamptz,
  tries int not null default 0,
  sent_at timestamptz,
  sent_day date,
  sent_n int not null default 0,
  made_by text not null,
  made_at timestamptz not null default now()
);
