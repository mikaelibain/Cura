-- Cura database, part 2: recently deleted boards, kept for 30 days.
--
-- How to use: run cura-database.sql first. Then Supabase > SQL Editor > New query >
-- paste this whole file > Run. It is all-or-nothing and safe to run once.
--
-- What it changes
--   * a deleted board, with its products, can be brought back for 30 days
--   * nobody can delete their whole canvas by accident; it goes only when the account goes

begin;

create table public.deleted_boards (
  owner_id   uuid not null references auth.users (id) on delete cascade,
  board_id   text not null,
  board      jsonb not null,
  items      jsonb not null,
  deleted_at timestamptz not null default now(),
  primary key (owner_id, board_id)
);

create function public.keep_deleted_boards()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  keep_days  constant integer := 30;
  max_kept   constant integer := 50;       -- newest first
  max_bytes  constant integer := 5000000;  -- about 5 MB per person
begin
  if new.data -> 'outfits' = old.data -> 'outfits' then
    return null;
  end if;

  -- Boards that were there before this save and are gone after it.
  insert into public.deleted_boards as d (owner_id, board_id, board, items, deleted_at)
  select distinct on (o.board ->> 'id')
         old.owner_id, o.board ->> 'id', o.board,
         coalesce((select jsonb_agg(i) from jsonb_array_elements(old.data -> 'items') i
                    where (o.board -> 'itemIds') ? (i ->> 'id')), '[]'::jsonb),
         now()
    from jsonb_array_elements(old.data -> 'outfits') as o (board)
   where not exists (select 1 from jsonb_array_elements(new.data -> 'outfits') n
                      where n ->> 'id' = o.board ->> 'id')
  on conflict (owner_id, board_id)
  do update set board = excluded.board, items = excluded.items, deleted_at = excluded.deleted_at;

  -- Boards that came back (undo or restore) leave the list.
  delete from public.deleted_boards d
   where d.owner_id = old.owner_id
     and exists (select 1 from jsonb_array_elements(new.data -> 'outfits') n
                  where n ->> 'id' = d.board_id);

  -- Too old, too many or too large: the oldest go first.
  delete from public.deleted_boards d
   using (select k.board_id,
                 row_number() over newest as place,
                 sum(octet_length(k.board::text) + octet_length(k.items::text)) over newest as bytes
            from public.deleted_boards k
           where k.owner_id = old.owner_id
          window newest as (order by k.deleted_at desc, k.board_id)) ranked
   where d.owner_id = old.owner_id
     and d.board_id = ranked.board_id
     and (d.deleted_at < now() - make_interval(days => keep_days)
          or ranked.place > max_kept
          or ranked.bytes > max_bytes);
  return null;
end;
$$;

create trigger canvases_deleted_boards
  after update on public.canvases
  for each row execute function public.keep_deleted_boards();

-- Who may do what: read your own and erase your own. Nothing else.
alter table public.deleted_boards enable row level security;
revoke all on public.deleted_boards from public, anon, authenticated;
revoke all on function public.keep_deleted_boards() from public, anon, authenticated;
grant select, delete on public.deleted_boards to authenticated;

create policy read_own_deleted on public.deleted_boards
  for select to authenticated
  using (owner_id = (select auth.uid())
         and deleted_at > now() - interval '30 days'
         and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');

create policy erase_own_deleted on public.deleted_boards
  for delete to authenticated
  using (owner_id = (select auth.uid())
         and coalesce((select auth.jwt() ->> 'is_anonymous'), 'false') <> 'true');

revoke delete on public.canvases from authenticated;

commit;
