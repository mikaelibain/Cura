-- Cura database, part 3: more than one canvas for signed-in people.
--
-- How to use: run cura-database.sql, then cura-database-2.sql, then this file, each once.
-- Supabase > SQL Editor > New query > paste this whole file > Run. It is all-or-nothing.
--
-- What it changes
--   * a signed-in person can have up to 5 canvases, each with a name and its own boards
--   * a deleted canvas can be brought back for 30 days, or erased for good
--   * earlier copies are capped at about 10 MB per person
-- Guests are not in the database. Their one canvas stays on their device.

begin;

alter table public.canvases drop constraint canvases_owner_id_key;
alter table public.canvases
  add column name text not null default 'My canvas' check (char_length(btrim(name)) between 1 and 80),
  add column deleted_at timestamptz;
create index canvases_owner on public.canvases (owner_id);

-- Deleted boards now remember which canvas they came from.
alter table public.deleted_boards add column canvas_id uuid references public.canvases (id) on delete cascade;
update public.deleted_boards d set canvas_id = c.id from public.canvases c where c.owner_id = d.owner_id;
alter table public.deleted_boards alter column canvas_id set not null;
alter table public.deleted_boards drop constraint deleted_boards_pkey;
alter table public.deleted_boards add primary key (canvas_id, board_id);
create index deleted_boards_owner on public.deleted_boards (owner_id);

-- ---------------------------------------------------------------------------
-- How many canvases, and what deleting one means
-- ---------------------------------------------------------------------------
create function public.check_canvas_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  max_canvases constant integer := 5;
begin
  if tg_op = 'INSERT' then
    new.deleted_at := null;
  elsif new.deleted_at is not null then
    if new.data is distinct from old.data then
      raise exception 'canvas_deleted' using errcode = 'check_violation';
    end if;
    new.deleted_at := coalesce(old.deleted_at, now());  -- the server sets the time
    return new;
  elsif old.deleted_at is null then
    return new;
  end if;

  -- A new or restored canvas. One at a time per person, so two devices cannot slip past the limit.
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 0));
  if (select count(*) from public.canvases c
       where c.owner_id = new.owner_id and c.deleted_at is null) >= max_canvases then
    raise exception 'too_many_canvases' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger canvases_a_count
  before insert or update on public.canvases
  for each row execute function public.check_canvas_count();

-- Renaming, deleting or restoring is not a save, so the save checks run only when boards change.
drop trigger canvases_check on public.canvases;
create trigger canvases_check_new
  before insert on public.canvases
  for each row execute function public.check_canvas();
create trigger canvases_check_save
  before update on public.canvases
  for each row when (new.data is distinct from old.data)
  execute function public.check_canvas();

-- Deleted canvases: 30 days, newest 5.
create function public.clear_deleted_canvases()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.canvases c
   using (select k.id, row_number() over (order by k.deleted_at desc, k.id) as place
            from public.canvases k
           where k.owner_id = new.owner_id and k.deleted_at is not null) ranked
   where c.id = ranked.id
     and (c.deleted_at < now() - interval '30 days' or ranked.place > 5);
  return null;
end;
$$;

create trigger canvases_clear_deleted
  after insert or update of deleted_at on public.canvases
  for each row execute function public.clear_deleted_canvases();

-- ---------------------------------------------------------------------------
-- Deleted boards, now per canvas
-- ---------------------------------------------------------------------------
create or replace function public.keep_deleted_boards()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  keep_days  constant integer := 30;
  max_kept   constant integer := 50;       -- per person, newest first
  max_bytes  constant integer := 5000000;  -- about 5 MB per person
begin
  if new.data -> 'outfits' = old.data -> 'outfits' then
    return null;
  end if;

  insert into public.deleted_boards as d (canvas_id, owner_id, board_id, board, items, deleted_at)
  select distinct on (o.board ->> 'id')
         old.id, old.owner_id, o.board ->> 'id', o.board,
         coalesce((select jsonb_agg(i) from jsonb_array_elements(old.data -> 'items') i
                    where (o.board -> 'itemIds') ? (i ->> 'id')), '[]'::jsonb),
         now()
    from jsonb_array_elements(old.data -> 'outfits') as o (board)
   where not exists (select 1 from jsonb_array_elements(new.data -> 'outfits') n
                      where n ->> 'id' = o.board ->> 'id')
  on conflict (canvas_id, board_id)
  do update set board = excluded.board, items = excluded.items, deleted_at = excluded.deleted_at;

  delete from public.deleted_boards d
   where d.canvas_id = old.id
     and exists (select 1 from jsonb_array_elements(new.data -> 'outfits') n
                  where n ->> 'id' = d.board_id);

  delete from public.deleted_boards d
   using (select k.canvas_id, k.board_id,
                 row_number() over newest as place,
                 sum(octet_length(k.board::text) + octet_length(k.items::text)) over newest as bytes
            from public.deleted_boards k
           where k.owner_id = old.owner_id
          window newest as (order by k.deleted_at desc, k.canvas_id, k.board_id)) ranked
   where d.canvas_id = ranked.canvas_id
     and d.board_id = ranked.board_id
     and (d.deleted_at < now() - make_interval(days => keep_days)
          or ranked.place > max_kept
          or ranked.bytes > max_bytes);
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Earlier copies: about 10 MB per person across all canvases
-- ---------------------------------------------------------------------------
create function public.cap_canvas_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.canvas_history h
   using (select k.id, sum(octet_length(k.data::text)) over (order by k.id desc) as bytes
            from public.canvas_history k where k.owner_id = new.owner_id) ranked
   where h.id = ranked.id and ranked.bytes > 10000000;
  return null;
end;
$$;

create trigger canvas_history_cap
  after insert on public.canvas_history
  for each row execute function public.cap_canvas_history();

-- ---------------------------------------------------------------------------
-- Who may do what. The own-rows-only rule from part 1 still applies to everything here.
-- ---------------------------------------------------------------------------
revoke all on function public.check_canvas_count(), public.clear_deleted_canvases(), public.cap_canvas_history()
  from public, anon, authenticated;
grant insert (name)             on public.canvases to authenticated;
grant update (name, deleted_at) on public.canvases to authenticated;
grant delete                    on public.canvases to authenticated;

-- Erasing for good works only on a canvas that was deleted first.
create policy erase_only_deleted on public.canvases
  as restrictive for delete to authenticated
  using (deleted_at is not null);

create policy hide_expired on public.canvases
  as restrictive for select to authenticated
  using (deleted_at is null or deleted_at > now() - interval '30 days');

commit;
