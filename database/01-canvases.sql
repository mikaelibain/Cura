-- Cura database, part 1: saved canvases, private by default.
--
-- How to use: Supabase > SQL Editor > paste this whole file > Run.
-- Run it once, on a new project. It is all-or-nothing: if a line fails, nothing changes.
--
-- What it gives you
--   canvases        one saved canvas per signed-in person, stored the way the app saves it
--   canvas_history  up to 10 earlier copies, so a deleted board can be brought back
--   import_usage    how many automatic product imports each person used this month
--
-- Rules that hold even if someone skips the website and calls the database directly
--   * visitors who are not signed in can read and write nothing
--   * a signed-in person can only reach their own rows
--   * size, board and product limits (the numbers are in check_canvas below)

begin;

-- ---------------------------------------------------------------------------
-- Saved canvases
-- ---------------------------------------------------------------------------
create table public.canvases (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  data           jsonb not null,
  format_version integer not null default 1 check (format_version between 1 and 1000),
  revision       bigint not null default 1,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- Checks every save.
create function public.check_canvas()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- The limits. Change the numbers here.
  max_bytes     constant integer := 2000000;  -- about 2 MB per canvas
  max_boards    constant integer := 100;
  max_products  constant integer := 500;      -- everything on one canvas
  max_per_board constant integer := 50;       -- same as MAX_BOARD_ITEMS in the app
  previous        jsonb := '{"items": [], "outfits": []}';
  empty_spots     text[];
  previous_empty  text[];
begin
  if tg_op = 'UPDATE' then
    if old.updated_at > now() - interval '1 second' then
      raise sqlstate 'PT429' using message = 'save_too_soon';
    end if;
    previous := old.data;
  end if;

  if octet_length(new.data::text) > max_bytes then
    raise exception 'canvas_too_large' using errcode = 'check_violation';
  end if;

  if jsonb_typeof(new.data) is distinct from 'object'
     or jsonb_typeof(new.data -> 'items') is distinct from 'array'
     or jsonb_typeof(new.data -> 'outfits') is distinct from 'array' then
    raise exception 'canvas_bad_shape' using errcode = 'check_violation';
  end if;

  if jsonb_array_length(new.data -> 'outfits') > max_boards then
    raise exception 'too_many_boards' using errcode = 'check_violation';
  end if;
  if jsonb_array_length(new.data -> 'items') > max_products then
    raise exception 'too_many_products' using errcode = 'check_violation';
  end if;

  if exists (select 1 from jsonb_array_elements(new.data -> 'items') i
             where jsonb_typeof(i) <> 'object' or jsonb_typeof(i -> 'id') is distinct from 'string')
     or exists (select 1 from jsonb_array_elements(new.data -> 'outfits') o
             where jsonb_typeof(o) <> 'object'
                or jsonb_typeof(o -> 'id') is distinct from 'string'
                or jsonb_typeof(o -> 'itemIds') is distinct from 'array') then
    raise exception 'canvas_bad_shape' using errcode = 'check_violation';
  end if;

  -- Empty template spots do not count as products, the same as in the app.
  select coalesce(array_agg(i ->> 'id'), '{}') into empty_spots
    from jsonb_array_elements(new.data -> 'items') i
   where jsonb_typeof(i -> 'placeholder') = 'object';
  select coalesce(array_agg(i ->> 'id'), '{}') into previous_empty
    from jsonb_array_elements(previous -> 'items') i
   where jsonb_typeof(i -> 'placeholder') = 'object';

  -- Reject only a change that pushes a board past the limit.
  if exists (
    select 1
      from (select o ->> 'id' as board, count(*) as n
              from jsonb_array_elements(new.data -> 'outfits') o
             cross join lateral jsonb_array_elements_text(o -> 'itemIds') ref
             where ref <> all (empty_spots)
             group by 1) after_save
      left join (select o ->> 'id' as board, count(*) as n
              from jsonb_array_elements(previous -> 'outfits') o
             cross join lateral jsonb_array_elements_text(o -> 'itemIds') ref
             where ref <> all (previous_empty)
             group by 1) before_save using (board)
     where after_save.n > max_per_board and after_save.n > coalesce(before_save.n, 0)
  ) then
    raise exception 'board_full' using errcode = 'check_violation';
  end if;

  if tg_op = 'UPDATE' then
    new.revision := old.revision + 1;
    new.created_at := old.created_at;
  else
    new.revision := 1;
    new.created_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger canvases_check
  before insert or update on public.canvases
  for each row execute function public.check_canvas();

-- ---------------------------------------------------------------------------
-- Earlier copies (the undo safety net)
-- ---------------------------------------------------------------------------
create table public.canvas_history (
  id        bigint generated always as identity primary key,
  canvas_id uuid not null references public.canvases (id) on delete cascade,
  owner_id  uuid not null references auth.users (id) on delete cascade,
  data      jsonb not null,
  revision  bigint not null,
  saved_at  timestamptz not null default now()
);
create index canvas_history_latest on public.canvas_history (canvas_id, id desc);
create index canvas_history_owner on public.canvas_history (owner_id);

-- Keeps the state from before a change: every 10 minutes,
-- or every minute when something is being removed.
create function public.keep_canvas_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_copy timestamptz;
  removing  boolean;
begin
  if new.data = old.data then
    return null;
  end if;

  removing := jsonb_array_length(new.data -> 'items') < jsonb_array_length(old.data -> 'items')
           or jsonb_array_length(new.data -> 'outfits') < jsonb_array_length(old.data -> 'outfits');

  select max(h.saved_at) into last_copy from public.canvas_history h where h.canvas_id = old.id;

  if last_copy is null
     or last_copy < now() - interval '10 minutes'
     or (removing and last_copy < now() - interval '1 minute') then
    insert into public.canvas_history (canvas_id, owner_id, data, revision)
    values (old.id, old.owner_id, old.data, old.revision);

    delete from public.canvas_history h
     where h.canvas_id = old.id
       and h.id not in (select k.id from public.canvas_history k
                         where k.canvas_id = old.id order by k.id desc limit 10);
  end if;
  return null;
end;
$$;

create trigger canvases_history
  after update on public.canvases
  for each row execute function public.keep_canvas_history();

-- ---------------------------------------------------------------------------
-- Automatic product imports per month
-- ---------------------------------------------------------------------------
create table public.import_usage (
  owner_id uuid not null references auth.users (id) on delete cascade,
  month    date not null,
  used     integer not null default 0 check (used >= 0),
  primary key (owner_id, month)
);

-- Uses up one import. Returns how many are left, or -1 if there were none.
-- The server will call this before it pays for a product lookup.
create function public.take_import()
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

  insert into public.import_usage as u (owner_id, month, used)
  values (who, date_trunc('month', now() at time zone 'utc')::date, 1)
  on conflict (owner_id, month)
  do update set used = u.used + 1 where u.used < monthly_limit
  returning u.used into now_used;

  if now_used is null then
    return -1;
  end if;
  return monthly_limit - now_used;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may do what
-- ---------------------------------------------------------------------------
alter table public.canvases       enable row level security;
alter table public.canvas_history enable row level security;
alter table public.import_usage   enable row level security;

-- Start from nothing, then hand out only what the app needs.
revoke all on public.canvases, public.canvas_history, public.import_usage from public, anon, authenticated;
revoke all on function public.check_canvas(), public.keep_canvas_history(), public.take_import()
  from public, anon, authenticated;

grant select, delete              on public.canvases       to authenticated;
grant insert (data, format_version) on public.canvases     to authenticated;
grant update (data, format_version) on public.canvases     to authenticated;
grant select, delete              on public.canvas_history to authenticated;
grant select                      on public.import_usage   to authenticated;
grant execute on function public.take_import() to authenticated;

-- Own rows only. Throwaway "anonymous" accounts are refused even if switched on by mistake.
create policy own_canvas on public.canvases
  for all to authenticated
  using      (owner_id = (select auth.uid()) and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true')
  with check (owner_id = (select auth.uid()) and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');

create policy read_own_history on public.canvas_history
  for select to authenticated
  using (owner_id = (select auth.uid()) and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');

create policy delete_own_history on public.canvas_history
  for delete to authenticated
  using (owner_id = (select auth.uid()) and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');

create policy read_own_usage on public.import_usage
  for select to authenticated
  using (owner_id = (select auth.uid()));

commit;
