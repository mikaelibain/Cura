-- Cura database, part 4: delete my account, and a daily clean-up.
--
-- How to use: run parts 1, 2 and 3 first, each once. Then Supabase > SQL Editor > New query >
-- paste this whole file > Run. It is all-or-nothing.

begin;

-- Deletes the person who asks, and with them every canvas, copy, deleted board and import count.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := auth.uid();
begin
  if who is null or coalesce(auth.jwt() ->> 'is_anonymous', 'false') = 'true' then
    raise exception 'sign_in_required' using errcode = 'insufficient_privilege';
  end if;
  delete from auth.users where id = who;
end;
$$;
revoke all on function public.delete_my_account() from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;

-- Really removes what is past its 30 days, also for people who never come back.
create function public.daily_cleanup()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.canvases where deleted_at < now() - interval '30 days';
  delete from public.deleted_boards where deleted_at < now() - interval '30 days';
  delete from public.import_usage where month < (now() - interval '3 months')::date;
end;
$$;
revoke all on function public.daily_cleanup() from public, anon, authenticated;

create index canvases_deleted on public.canvases (deleted_at) where deleted_at is not null;
create index deleted_boards_age on public.deleted_boards (deleted_at);

-- Runs every day at 08:17 UTC.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
  end if;
  perform cron.schedule('cura-daily-cleanup', '17 8 * * *', 'select public.daily_cleanup()');
end;
$$;

commit;
