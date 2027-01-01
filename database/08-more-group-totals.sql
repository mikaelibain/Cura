-- Part 8: more group totals, and a clearer picture of who comes back.
-- Run this once in Supabase: SQL Editor, New query, paste, Run. It adds to what is there and changes nobody's boards.
--
-- New totals: the type of product, what it is made for, its format, scent, ingredients, claims and finish, and how often
-- a brand or type was bought, removed or price-checked. Also which two types sit on the same board.
-- As before, only a month, a word and how many times. Nothing about who, and no total is linked to another.
begin;

alter table private.trend_counts drop constraint trend_counts_name_check;
alter table private.trend_counts add constraint trend_counts_name_check check (name in (
  'brand', 'store', 'kind', 'price', 'save_country', 'visit_country',
  'saves', 'type', 'hair_type', 'hair_style', 'format', 'scent', 'ingredient', 'claim', 'finish', 'pair',
  'bought_brand', 'bought_type', 'removed_brand', 'removed_type', 'checked_brand', 'checked_type'));
alter table private.trend_counts drop constraint trend_counts_detail_check;
alter table private.trend_counts add constraint trend_counts_detail_check check (detail ~ '^[a-z0-9][a-z0-9.-]{0,79}$');

-- Takes the place of add_trends. That one stays, so an older website keeps working.
create function public.add_group_totals(server_key text, entries jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  this_month date := date_trunc('month', now() at time zone 'utc')::date;
  entry jsonb;
  asked_name text;
  asked_detail text;
begin
  if server_key is null or not exists (select 1 from private.settings s
       where s.name = 'counts_key' and s.value = encode(sha256(convert_to(server_key, 'UTF8')), 'hex')) then
    raise exception 'not_allowed' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) > 30 then
    raise exception 'bad_count' using errcode = 'check_violation';
  end if;
  for entry in select value from jsonb_array_elements(entries) loop
    asked_name := entry ->> 0; asked_detail := lower(entry ->> 1);
    continue when asked_name is null or asked_detail is null or asked_detail = '';
    -- These brands come from the page, not from a store, so only a brand that a store page already named is taken.
    continue when asked_name in ('bought_brand', 'removed_brand')
      and not exists (select 1 from private.trend_counts t where t.name = 'brand' and t.detail = asked_detail);
    -- Made-up words must not be able to fill the table.
    continue when not exists (select 1 from private.trend_counts t where t.month = this_month and t.name = asked_name and t.detail = asked_detail)
      and (select count(*) from private.trend_counts t where t.month = this_month and t.name = asked_name) >= 5000;
    insert into private.trend_counts as t (month, name, detail, total) values (this_month, asked_name, asked_detail, 1)
    on conflict (month, name, detail) do update set total = t.total + 1;
  end loop;
end;
$$;

-- How Cura is doing. Accounts are only counted, never listed.
-- "Used Cura" means opening it while signed in, or changing a canvas. The sign-in service already notes when a sign-in
-- was last used, so nothing new is written down about anyone.
create function public.admin_growth()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'utc')::date;
  this_week date := date_trunc('week', now() at time zone 'utc')::date;
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = 'insufficient_privilege'; end if;
  return (
    with people as (
      select u.id, u.created_at,
        greatest(u.created_at, u.last_sign_in_at,
          (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'utc')) from auth.sessions s where s.user_id = u.id),
          (select max(c.updated_at) from public.canvases c where c.owner_id = u.id)) as last_used
      from auth.users u
      where not exists (select 1 from private.admins a where a.user_id = u.id)
    )
    select jsonb_build_object(
      'people',      count(*),
      'used_day',    count(*) filter (where last_used > now() - interval '1 day'),
      'used_week',   count(*) filter (where last_used > now() - interval '7 days'),
      'used_month',  count(*) filter (where last_used > now() - interval '30 days'),
      -- Joined long enough ago to have had the chance, and used Cura again at least 7 (or 30) days after joining.
      'could_week',  count(*) filter (where created_at between now() - interval '60 days' and now() - interval '8 days'),
      'back_week',   count(*) filter (where created_at between now() - interval '60 days' and now() - interval '8 days' and last_used >= created_at + interval '7 days'),
      'could_month', count(*) filter (where created_at between now() - interval '120 days' and now() - interval '31 days'),
      'back_month',  count(*) filter (where created_at between now() - interval '120 days' and now() - interval '31 days' and last_used >= created_at + interval '30 days'),
      'weeks', (select jsonb_agg(jsonb_build_object('week', w.week,
           'joined', (select count(*) from people p where (p.created_at at time zone 'utc')::date >= w.week and (p.created_at at time zone 'utc')::date < w.week + 7),
           'visits', (select coalesce(sum(d.total), 0) from private.daily_counts d where d.name = 'visit' and d.day >= w.week and d.day < w.week + 7),
           'saves',  (select coalesce(sum(d.total), 0) from private.daily_counts d where d.name in ('import_complete', 'import_partly') and d.day >= w.week and d.day < w.week + 7)
         ) order by w.week)
         from (select this_week - 7 * n as week from generate_series(0, 7) n) w),
      'paid_this_month', (select coalesce(sum(d.total), 0) from private.daily_counts d where d.name = 'import_paid' and d.day >= date_trunc('month', today)::date)
    ) from people);
end;
$$;

revoke all on function public.add_group_totals(text, jsonb), public.admin_growth() from public, anon, authenticated;
grant execute on function public.add_group_totals(text, jsonb) to anon;
grant execute on function public.admin_growth() to authenticated;

commit;

select 'More group totals are ready' as done;
