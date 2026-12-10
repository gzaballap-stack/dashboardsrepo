-- Phone Numbers (Clients menu) — NOTES.md 2026-12-10.
-- Each client's number(s) in GHL's Phone System, and every call placed from or
-- received on them, so a number that has stopped being answered shows up as
-- due for cycling. Filled by the app from GoHighLevel (src/lib/phone-numbers.ts);
-- nothing here is typed in by hand. Additive, safe to run again.
--   node scripts/migrate-phone-numbers.mjs v1

create table if not exists phone_numbers (
  number        text primary key,                       -- E.164, e.g. +15026608794
  friendly_name text not null default '',               -- as named in GHL: "2. <Company>"
  client_id     uuid references clients(id) on delete set null,
  added_at      timestamptz,                            -- when it was bought
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  gone_at       timestamptz,                            -- no longer in the phone system (cycled out)
  updated_at    timestamptz not null default now()
);
create index if not exists phone_numbers_client_idx on phone_numbers (client_id);

-- One row per call. Only OUR number is kept — never the lead's.
create table if not exists phone_calls (
  id               text primary key,                    -- GHL message id
  number           text not null,                       -- our number: the caller on outbound, the callee on inbound
  direction        text not null check (direction in ('outbound', 'inbound')),
  status           text,
  duration_seconds integer not null default 0,
  called_at        timestamptz not null,
  contact_id       text
);
create index if not exists phone_calls_number_idx on phone_calls (number, called_at desc);
create index if not exists phone_calls_called_idx on phone_calls (called_at desc);

-- Server only, like the rest: row security on with no policy, and the
-- browser-facing roles lose their table rights as well.
alter table phone_numbers enable row level security;
alter table phone_calls   enable row level security;
revoke all on phone_numbers, phone_calls from anon, authenticated;

-- One row per number: outbound calls and pickups over the last 7 and 30 days
-- and in all, inbound calls, and the last three weeks day by day. A pickup is a
-- call that lasted p_min_seconds or more. Days are Eastern days.
create or replace function public.phone_number_stats(p_min_seconds integer default 45)
returns table (
  number text,
  dials_7d bigint, pickups_7d bigint,
  dials_30d bigint, pickups_30d bigint,
  dials_all bigint, pickups_all bigint,
  inbound_30d bigint,
  first_call timestamptz, last_call timestamptz,
  daily jsonb
)
language sql stable
as $$
  with c as (
    select pc.number, pc.called_at, pc.direction, (pc.duration_seconds >= p_min_seconds) as picked
    from public.phone_calls pc
  ),
  tot as (
    select c.number,
      count(*) filter (where c.direction = 'outbound' and c.called_at >= now() - interval '7 days')              as dials_7d,
      count(*) filter (where c.direction = 'outbound' and c.picked and c.called_at >= now() - interval '7 days') as pickups_7d,
      count(*) filter (where c.direction = 'outbound' and c.called_at >= now() - interval '30 days')              as dials_30d,
      count(*) filter (where c.direction = 'outbound' and c.picked and c.called_at >= now() - interval '30 days') as pickups_30d,
      count(*) filter (where c.direction = 'outbound')                                                            as dials_all,
      count(*) filter (where c.direction = 'outbound' and c.picked)                                               as pickups_all,
      count(*) filter (where c.direction = 'inbound' and c.called_at >= now() - interval '30 days')               as inbound_30d,
      min(c.called_at) filter (where c.direction = 'outbound')                                                    as first_call,
      max(c.called_at) filter (where c.direction = 'outbound')                                                    as last_call
    from c group by c.number
  ),
  days as (
    select c.number, (c.called_at at time zone 'America/New_York')::date as d,
      count(*) as dials, count(*) filter (where c.picked) as pickups
    from c
    where c.direction = 'outbound' and c.called_at >= now() - interval '21 days'
    group by 1, 2
  )
  select t.number, t.dials_7d, t.pickups_7d, t.dials_30d, t.pickups_30d, t.dials_all, t.pickups_all,
    t.inbound_30d, t.first_call, t.last_call,
    coalesce((
      select jsonb_agg(jsonb_build_object('d', d.d, 'dials', d.dials, 'pickups', d.pickups) order by d.d)
      from days d where d.number = t.number
    ), '[]'::jsonb) as daily
  from tot t
$$;
revoke all on function public.phone_number_stats(integer) from public, anon, authenticated;
grant execute on function public.phone_number_stats(integer) to service_role;
