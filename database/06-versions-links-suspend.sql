-- Cura database, part 6: earlier versions, saved links, pausing an account, and a daily health check.
--
-- How to use: run parts 1 to 5 first, each once. Then Supabase > SQL Editor > New query >
-- paste this whole file > Run. It is all-or-nothing.

begin;

-- ---------------------------------------------------------------------------
-- Earlier versions of a canvas
-- ---------------------------------------------------------------------------
-- A short list without the contents. The own-rows-only rule applies, because it runs as the person asking.
create function public.list_copies(canvas uuid)
returns table (id bigint, saved_at timestamptz, boards integer, products integer, names text)
language sql
stable
set search_path = ''
as $$
  select h.id, h.saved_at, jsonb_array_length(h.data -> 'outfits'), jsonb_array_length(h.data -> 'items'),
         left((select string_agg(o ->> 'name', ', ') from (select o from jsonb_array_elements(h.data -> 'outfits') o limit 4) first_boards), 120)
    from public.canvas_history h where h.canvas_id = canvas order by h.id desc;
$$;

-- Keeps the canvas as it is now, just before the person goes back to an earlier version.
create function public.keep_copy(canvas uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception 'sign_in_required' using errcode = 'insufficient_privilege';
  end if;
  insert into public.canvas_history (canvas_id, owner_id, data, revision)
  select c.id, c.owner_id, c.data, c.revision from public.canvases c
   where c.id = keep_copy.canvas and c.owner_id = auth.uid() and c.deleted_at is null
     and not exists (select 1 from public.canvas_history h where h.canvas_id = c.id and h.revision = c.revision);
  delete from public.canvas_history h
   where h.canvas_id = keep_copy.canvas and h.owner_id = auth.uid()
     and h.id not in (select k.id from public.canvas_history k where k.canvas_id = keep_copy.canvas order by k.id desc limit 10);
end;
$$;

-- ---------------------------------------------------------------------------
-- Links to other people's shared boards
-- ---------------------------------------------------------------------------
create table public.saved_links (
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  share_id   uuid not null,
  title      text not null check (char_length(title) <= 240),
  owner_name text not null default '' check (char_length(owner_name) <= 80),
  saved_at   timestamptz not null default now(),
  primary key (owner_id, share_id)
);
alter table public.saved_links enable row level security;
revoke all on public.saved_links from public, anon, authenticated;
grant select, delete on public.saved_links to authenticated;
grant insert (share_id, title, owner_name) on public.saved_links to authenticated;
create policy own_links on public.saved_links
  for all to authenticated
  using      (owner_id = (select auth.uid()) and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true')
  with check (owner_id = (select auth.uid()) and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');

create function public.check_link_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 1));
  if (select count(*) from public.saved_links l where l.owner_id = new.owner_id) >= 200 then
    raise exception 'too_many_links' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger saved_links_count before insert on public.saved_links
  for each row execute function public.check_link_count();

-- ---------------------------------------------------------------------------
-- Pausing an account that breaks the rules: it can look and delete, but not save or share
-- ---------------------------------------------------------------------------
create table private.suspended (
  user_id uuid primary key references auth.users (id) on delete cascade,
  reason  text not null default '',
  at      timestamptz not null default now()
);
alter table private.suspended enable row level security;

create function public.is_suspended()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$ select exists (select 1 from private.suspended s where s.user_id = auth.uid()); $$;

create function public.refuse_suspended()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from private.suspended s where s.user_id = new.owner_id) then
    raise exception 'account_suspended' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
create trigger canvases_0_suspended before insert or update of data on public.canvases
  for each row execute function public.refuse_suspended();
create trigger saved_links_0_suspended before insert on public.saved_links
  for each row execute function public.refuse_suspended();

-- For the owner of Cura only: look up one account by its exact email, for example when someone writes in.
create function public.admin_find(email text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = 'insufficient_privilege'; end if;
  return (select jsonb_build_object('id', u.id, 'created', u.created_at,
            'canvases', (select count(*) from public.canvases c where c.owner_id = u.id and c.deleted_at is null),
            'admin', exists (select 1 from private.admins a where a.user_id = u.id),
            'suspended', exists (select 1 from private.suspended s where s.user_id = u.id),
            'reason', (select s.reason from private.suspended s where s.user_id = u.id))
            from auth.users u where lower(u.email) = lower(btrim(admin_find.email)) limit 1);
end;
$$;

create function public.admin_suspend(who uuid, pause boolean, reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() or exists (select 1 from private.admins a where a.user_id = who) then
    raise exception 'not_allowed' using errcode = 'insufficient_privilege';
  end if;
  if pause then
    insert into private.suspended (user_id, reason) values (who, left(admin_suspend.reason, 200))
    on conflict (user_id) do update set reason = excluded.reason;
  else
    delete from private.suspended s where s.user_id = who;
  end if;
  insert into private.admin_log (action, target) values (case when pause then 'Paused an account' else 'Unpaused an account' end, who::text);
end;
$$;

-- A paused account uses up no paid lookups.
create or replace function public.take_import()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  monthly_limit constant integer := 30;  -- same as the app
  who      uuid := auth.uid();
  now_used integer;
begin
  if who is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception 'sign_in_required' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from private.suspended s where s.user_id = who) then return -1; end if;

  insert into public.import_usage as u (owner_id, month, used)
  values (who, date_trunc('month', now() at time zone 'utc')::date, 1)
  on conflict (owner_id, month)
  do update set used = u.used + 1 where u.used < monthly_limit
  returning u.used into now_used;

  if now_used is null then return -1; end if;
  return monthly_limit - now_used;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin page: also paused accounts, and how many new people come back
-- ---------------------------------------------------------------------------
alter function public.admin_overview() rename to admin_overview_base;
revoke all on function public.admin_overview_base() from public, anon, authenticated;
alter function public.admin_overview_base() set schema private;
create function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = 'insufficient_privilege'; end if;
  return private.admin_overview_base() || (
    select jsonb_build_object(
      'suspended', (select count(*) from private.suspended),
      'joined',    count(*),
      'came_back', count(*) filter (where exists (select 1 from public.canvases c where c.owner_id = u.id and c.updated_at >= u.created_at + interval '7 days')))
      from auth.users u where u.created_at between now() - interval '37 days' and now() - interval '7 days');
end;
$$;

-- What Cura's server looks at once a day to decide whether to email the owner. Totals only.
create function public.health(server_key text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  yesterday date := (now() at time zone 'utc')::date - 1;
begin
  if server_key is null or not exists (select 1 from private.settings s
       where s.name = 'counts_key' and s.value = encode(sha256(convert_to(server_key, 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'database_bytes', pg_database_size(current_database()),
    'last_cleanup', (select s.value from private.settings s where s.name = 'last_cleanup'),
    'paid_this_month', (select coalesce(sum(c.total), 0) from private.daily_counts c where c.name = 'import_paid' and c.day >= date_trunc('month', now() at time zone 'utc')::date),
    'yesterday', (select coalesce(jsonb_object_agg(d.name, d.total), '{}') from (select c.name, sum(c.total) as total from private.daily_counts c where c.day = yesterday group by 1) d));
end;
$$;

revoke all on function public.list_copies(uuid), public.keep_copy(uuid), public.check_link_count(), public.is_suspended(), public.refuse_suspended(),
  public.admin_find(text), public.admin_suspend(uuid, boolean, text), public.take_import(), public.admin_overview(), public.health(text)
  from public, anon, authenticated;
grant execute on function public.list_copies(uuid), public.keep_copy(uuid), public.is_suspended(),
  public.admin_find(text), public.admin_suspend(uuid, boolean, text), public.take_import(), public.admin_overview() to authenticated;
grant execute on function public.health(text) to anon;

commit;
