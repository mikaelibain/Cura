-- Cura database, part 5: the private admin page and simple totals.
--
-- How to use: run parts 1 to 4 first, each once. Then Supabase > SQL Editor > New query >
-- paste this whole file > Run.
-- It ends by showing one value. Copy it: it goes into Cloudflare later as the secret COUNTS_KEY.
-- It is shown only this once.
--
-- To make yourself the admin: sign in to Cura once, then run this on its own with your email:
--   insert into private.admins select id from auth.users where email = 'you@example.com';

begin;

create schema private;
revoke all on schema private from public, anon, authenticated;

create table private.settings (name text primary key, value text not null);
create table private.admins (user_id uuid primary key references auth.users (id) on delete cascade);
create table private.daily_counts (
  day    date not null,
  name   text not null,
  detail text not null default '',   -- a store's address, or a part of the site. Never a person.
  total  bigint not null default 0,
  primary key (day, name, detail)
);
create table private.admin_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  action text not null,
  target text not null
);
alter table private.settings     enable row level security;
alter table private.admins       enable row level security;
alter table private.daily_counts enable row level security;
alter table private.admin_log    enable row level security;

-- Only Cura's server knows the key. Only its scrambled form is kept here.
create temp table cura_new_key on commit preserve rows as
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') as counts_key;
insert into private.settings select 'counts_key', encode(sha256(convert_to(counts_key, 'UTF8')), 'hex') from cura_new_key;

create function public.add_count(server_key text, count_name text, count_detail text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'utc')::date;
  extra text := left(lower(coalesce(count_detail, '')), 80);
begin
  if server_key is null or not exists (select 1 from private.settings s
       where s.name = 'counts_key' and s.value = encode(sha256(convert_to(server_key, 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = 'insufficient_privilege';
  end if;
  if count_name !~ '^[a-z_]{3,30}$' or extra !~ '^[a-z0-9./_-]*$' then
    raise exception 'bad_count' using errcode = 'check_violation';
  end if;
  -- Made-up store names must not be able to fill the table.
  if extra <> '' and not exists (select 1 from private.daily_counts c where c.day = today and c.name = count_name and c.detail = extra)
     and (select count(*) from private.daily_counts c where c.day = today) >= 1000 then
    extra := 'other';
  end if;
  insert into private.daily_counts as c (day, name, detail, total) values (today, count_name, extra, 1)
  on conflict (day, name, detail) do update set total = c.total + 1;
end;
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'true'
     and exists (select 1 from private.admins a where a.user_id = auth.uid());
$$;

-- Writes down what the admin did, for example taking a board down.
create function public.admin_note(action text, target text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = 'insufficient_privilege'; end if;
  insert into private.admin_log (action, target) values (left(admin_note.action, 60), left(admin_note.target, 120));
end;
$$;

-- Everything the admin page shows. Totals only: no emails and nobody's boards.
create function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = 'insufficient_privilege'; end if;
  return jsonb_build_object(
    'accounts',       (select count(*) from auth.users),
    'accounts_week',  (select count(*) from auth.users u where u.created_at > now() - interval '7 days'),
    'active_week',    (select count(distinct c.owner_id) from public.canvases c where c.updated_at > now() - interval '7 days'),
    'canvases',       (select count(*) from public.canvases c where c.deleted_at is null),
    'boards',         (select coalesce(sum(jsonb_array_length(c.data -> 'outfits')), 0) from public.canvases c where c.deleted_at is null),
    'products',       (select coalesce(sum(jsonb_array_length(c.data -> 'items')), 0) from public.canvases c where c.deleted_at is null),
    'database_bytes', pg_database_size(current_database()),
    'last_cleanup',   (select s.value from private.settings s where s.name = 'last_cleanup'),
    'days',   (select coalesce(jsonb_agg(d order by d.day), '[]') from (select c.day, c.name, sum(c.total) as total from private.daily_counts c where c.day > today - 30 group by 1, 2) d),
    'stores', (select coalesce(jsonb_agg(s order by s.total desc), '[]') from (select c.name, c.detail, sum(c.total) as total from private.daily_counts c where c.day > today - 30 and c.detail <> '' group by 1, 2 order by 3 desc limit 60) s),
    'log',    (select coalesce(jsonb_agg(l order by l.id desc), '[]') from (select g.id, g.at, g.action, g.target from private.admin_log g order by g.id desc limit 20) l)
  );
end;
$$;

-- The daily clean-up from part 4 now also trims these, and notes when it ran.
create or replace function public.daily_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.canvases where deleted_at < now() - interval '30 days';
  delete from public.deleted_boards where deleted_at < now() - interval '30 days';
  delete from public.import_usage where month < (now() - interval '3 months')::date;
  delete from private.daily_counts where day < (now() - interval '2 years')::date;
  delete from private.admin_log where at < now() - interval '1 year';
  insert into private.settings values ('last_cleanup', now()::text) on conflict (name) do update set value = excluded.value;
end;
$$;

revoke all on function public.add_count(text, text, text), public.is_admin(), public.admin_note(text, text), public.admin_overview(), public.daily_cleanup()
  from public, anon, authenticated;
grant execute on function public.add_count(text, text, text) to anon;
grant execute on function public.is_admin(), public.admin_note(text, text), public.admin_overview() to authenticated;

commit;

select counts_key as "copy this: it becomes COUNTS_KEY in Cloudflare" from cura_new_key;
