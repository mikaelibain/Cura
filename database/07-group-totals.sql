-- Part 7: group totals, such as "the brands people save most this month".
-- Run this once in Supabase: SQL Editor, New query, paste, Run. It adds to what is there and changes nobody's boards.
--
-- What is kept: a month, a kind of total, a word such as a brand or a country, and how many times. Nothing about who.
-- One total is never linked to another, so "bought this brand" cannot be joined to "lives in this country".
begin;

create table private.trend_counts (
  month  date    not null,
  name   text    not null check (name in ('brand', 'store', 'kind', 'price', 'save_country', 'visit_country')),
  detail text    not null check (detail ~ '^[a-z0-9][a-z0-9.-]{0,59}$'),
  total  bigint  not null default 0,
  primary key (month, name, detail)
);
alter table private.trend_counts enable row level security;
revoke all on private.trend_counts from public, anon, authenticated;

-- Only Cura's own server can add, with the same key as the other counts.
create function public.add_trends(server_key text, entries jsonb)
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
  if jsonb_typeof(entries) is distinct from 'array' or jsonb_array_length(entries) > 8 then
    raise exception 'bad_count' using errcode = 'check_violation';
  end if;
  for entry in select value from jsonb_array_elements(entries) loop
    asked_name := entry ->> 0; asked_detail := lower(entry ->> 1);
    continue when asked_name is null or asked_detail is null or asked_detail = '';
    -- Made-up brands must not be able to fill the table.
    continue when not exists (select 1 from private.trend_counts t where t.month = this_month and t.name = asked_name and t.detail = asked_detail)
      and (select count(*) from private.trend_counts t where t.month = this_month and t.name = asked_name) >= 5000;
    insert into private.trend_counts as t (month, name, detail, total) values (this_month, asked_name, asked_detail, 1)
    on conflict (month, name, detail) do update set total = t.total + 1;
  end loop;
end;
$$;

-- What the admin page shows. Anything counted fewer than 20 times is left out here, in the database, not on the page.
create function public.admin_trends()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  this_month date := date_trunc('month', now() at time zone 'utc')::date;
begin
  if not public.is_admin() then raise exception 'not_allowed' using errcode = 'insufficient_privilege'; end if;
  return jsonb_build_object(
    'smallest', 20,
    'rows', (select coalesce(jsonb_agg(r order by r.month desc, r.name, r.total desc), '[]') from (
      select ranked.month, ranked.name, ranked.detail, ranked.total from (
        select t.*, row_number() over (partition by t.month, t.name order by t.total desc, t.detail) as place
        from private.trend_counts t where t.total >= 20 and t.month >= this_month - interval '12 months') ranked
      where ranked.place <= 50) r),
    'hidden', (select count(*) from private.trend_counts t where t.month = this_month and t.total < 20)
  );
end;
$$;

-- Once a month has ended, its small groups are erased for good. Everything goes after 2 years.
create function private.trends_cleanup()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.trend_counts t
  where t.month < (now() at time zone 'utc')::date - interval '2 years'
     or (t.total < 20 and t.month < date_trunc('month', now() at time zone 'utc')::date);
$$;

revoke all on function public.add_trends(text, jsonb), public.admin_trends(), private.trends_cleanup() from public, anon, authenticated;
grant execute on function public.add_trends(text, jsonb) to anon;
grant execute on function public.admin_trends() to authenticated;

select cron.schedule('cura-trends-cleanup', '27 8 * * *', 'select private.trends_cleanup()');

commit;

select 'Group totals are ready' as done;
