-- Reporting Dashboard — Single Agency
-- Run this ONE file in: Supabase Dashboard > SQL Editor > New query
-- Creates all tables, columns, indexes, and triggers from scratch.
-- Safe to re-run (all statements use IF NOT EXISTS / CREATE OR REPLACE).

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Profiles (team login)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists profiles (
  id         uuid    primary key references auth.users(id) on delete cascade,
  is_admin   boolean not null default false,
  created_at timestamptz default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Clients (lead sources or service lines)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists clients (
  id           uuid    primary key default gen_random_uuid(),
  name         text    not null unique,
  is_live      boolean not null default true,
  status       text    not null default 'live',  -- live | paused | offline | setup (only live is live)
  service      text,                             -- facebook_ads | sms | both | null = not set
  -- Internal client (Tomsi Media itself): its B2B funnel is mirrored into events/ad_spend so
  -- the client dashboard views work for it, but it is hidden from client-facing lists.
  is_internal  boolean not null default false,
  share_token  text,
  created_at   timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Agents (setters)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists agents (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  phone      text not null unique,
  created_at timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Events (all GHL events: dials, leads, bookings, shows, no-shows, callbacks)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists events (
  id          uuid    primary key default gen_random_uuid(),
  client_id   uuid    not null references clients(id) on delete cascade,
  event_type  text    not null,
  occurred_at timestamptz default now(),

  -- Call fields
  duration_seconds   int,
  is_pickup          boolean,
  is_conversation    boolean,
  speed_to_lead_seconds numeric,
  direction          text,       -- inbound | outbound
  call_status        text,       -- completed | voicemail | canceled | no_answer
  recording_url      text,
  progress_pct       int,           -- funnel engagement: % of the VSL/pre-call watched
  call_summary       text,
  phone_number_used  text,

  -- Appointment fields
  scheduled_at   timestamptz,   -- when the appointment is scheduled for
  external_id    text,          -- GHL appointment ID — used to flip booked → show/no_show
  calendar_name  text,          -- GHL calendar name
  stage_booked   text,          -- e.g. "Day 1 AM"

  -- Lead identity
  lead_name   text,
  lead_phone  text,
  lead_email  text,
  zip_code    text,          -- lead's postal code — rolls events up per zip


  -- Agent
  agent_name      text,
  ghl_contact_id  text,
  raw             jsonb,


  -- Ad attribution (from GHL contact attribution via Make)
  ad_platform   text,             -- meta | google | tiktok | other
  campaign_id   text,
  campaign_name text,
  adset_id      text,
  adset_name    text,
  ad_id         text,
  ad_name       text,
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  utm_content   text,
  utm_term      text,
  referrer_url  text,

  -- Closed deal
  revenue         numeric not null default 0,

  constraint events_event_type_check check (
    event_type in ('dial', 'lead', 'appointment_booked', 'show', 'no_show', 'callback_booked', 'closed', 'funnel_visit', 'vsl_watch', 'precall_watch', 'visit_landing', 'visit_calendar', 'visit_thankyou', 'spam_lead', 'spam_appointment', 'rescheduled')
  )
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Ad Spend (daily Meta / Google / Local Services spend by client)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists ad_spend (
  id          uuid    primary key default gen_random_uuid(),
  client_id   uuid    not null references clients(id) on delete cascade,
  spend_date  date    not null,
  platform    text    not null,
  amount      numeric not null default 0,
  created_at  timestamptz default now(),
  constraint ad_spend_platform_check check (platform in ('meta', 'google', 'local_services')),
  unique(client_id, spend_date, platform)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Setter Availability (recurring weekly windows per agent)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists setter_availability (
  id          uuid    primary key default gen_random_uuid(),
  agent_id    uuid    not null references agents(id) on delete cascade,
  weekday     text    not null,   -- Monday | Tuesday | ... | Sunday
  time_start  text    not null,   -- HH:MM 24-hour
  time_end    text    not null,
  is_live     boolean not null default true,
  created_at  timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Client Calling Windows (when each client/lead-source is dialled each week)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists client_calling_windows (
  id          uuid    primary key default gen_random_uuid(),
  client_id   uuid    not null references clients(id) on delete cascade,
  weekday     text    not null,
  time_slot_1 text,              -- HH:MM 24-hour
  time_slot_2 text,
  is_live     boolean not null default true,
  created_at  timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 8. Watch Schedule (manager assigns setters to specific dates + hours)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists watch_schedule (
  id             uuid primary key default gen_random_uuid(),
  agent_id       uuid not null references agents(id) on delete cascade,
  scheduled_date date not null,
  slot_hour      int  not null,   -- 8–20 (8am–8pm)
  created_at     timestamptz default now(),
  unique(agent_id, scheduled_date, slot_hour)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 9. PD Schedule (generated power dialer schedule from watch schedule)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists pd_schedule (
  id             uuid    primary key default gen_random_uuid(),
  client_id      uuid    not null references clients(id) on delete cascade,
  agent_id       uuid    references agents(id) on delete set null,
  scheduled_date date    not null,
  slot_time      text    not null,   -- HH:MM 24-hour
  status         text    not null default 'pending',  -- pending | done | skipped | no_setters
  notes          text,
  created_at     timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- 10. Indexes
-- ─────────────────────────────────────────────────────────────────────────────
create index if not exists events_client_occurred  on events(client_id, occurred_at desc);
create index if not exists events_type             on events(event_type);
create unique index if not exists events_external_id_unique on events(external_id) where external_id is not null;
create index if not exists events_agent_name_idx   on events(agent_name)   where agent_name is not null;
create index if not exists events_lead_phone_idx   on events(lead_phone)   where lead_phone is not null;
create index if not exists ad_spend_client_date    on ad_spend(client_id, spend_date desc);
create index if not exists watch_schedule_date     on watch_schedule(scheduled_date);
create index if not exists pd_schedule_date        on pd_schedule(scheduled_date);

-- ─────────────────────────────────────────────────────────────────────────────
-- 11. Zip Performance (per-client, per-zip tracking)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists zip_performance (
  id           uuid    primary key default gen_random_uuid(),
  client_id    uuid    not null references clients(id) on delete cascade,
  zip_code     text    not null,
  leads        int     not null default 0,
  appointments int     not null default 0,
  shows        int     not null default 0,
  closes       int     not null default 0,
  revenue      numeric(12,2) not null default 0,
  notes        text,
  created_at   timestamptz default now(),
  updated_at   timestamptz default now(),
  unique(client_id, zip_code)
);

create index if not exists zip_perf_client on zip_performance(client_id);

create index if not exists events_client_zip on events(client_id, zip_code) where zip_code is not null;

-- ─────────────────────────────────────────────────────────────────────────────
-- 12. Client Sessions (zip-tool territory sessions attached to a client — the
--     database record teammates share, vs. unattached prospecting sessions
--     which stay local to a browser via localStorage)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists client_sessions (
  id          uuid    primary key default gen_random_uuid(),
  client_id   uuid    references clients(id) on delete cascade,
  name        text    not null,
  pins        jsonb   not null default '[]'::jsonb,
  pin_counter int     not null default 0,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create index if not exists client_sessions_client on client_sessions(client_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- 13. Ad Campaigns (campaign/ad-set/ad level performance, fed by Make.com from
--     each platform's native ads reporting — see ccm-ad-campaigns.blueprint.json.
--     One row per client/date/platform/level/entity; level distinguishes which
--     tier of the hierarchy a row describes.)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists ad_campaigns (
  id             uuid    primary key default gen_random_uuid(),
  client_id      uuid    not null references clients(id) on delete cascade,
  report_date    date    not null,
  platform       text    not null,
  level          text    not null,
  campaign_id    text    not null,
  campaign_name  text    not null,
  adset_id       text    not null default '',
  adset_name     text,
  ad_id          text    not null default '',
  ad_name        text,
  status         text,
  objective      text,
  budget         numeric,
  spend          numeric not null default 0,
  impressions    integer not null default 0,
  reach          integer not null default 0,
  frequency      numeric,
  link_clicks    integer not null default 0,
  unique_clicks  integer,
  cpm            numeric,
  cpc            numeric,
  ctr            numeric,
  unique_ctr     numeric,
  leads          integer not null default 0,
  created_at     timestamptz default now(),
  updated_at     timestamptz default now(),
  constraint ad_campaigns_platform_check check (platform in ('meta', 'google', 'local_services')),
  constraint ad_campaigns_level_check    check (level in ('campaign', 'adset', 'ad')),
  unique(client_id, report_date, platform, level, campaign_id, adset_id, ad_id)
);

create index if not exists ad_campaigns_client_date on ad_campaigns(client_id, report_date desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- 14. Ad Campaign Exclusions (per-client hidden campaigns -- ad accounts often carry
--     other agencies' or legacy campaigns alongside the ones actually run by the
--     agency. Opt-out list: absence of a row = included, so new daily syncs never
--     need to re-apply a hidden state on incoming rows.)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists ad_campaign_exclusions (
  client_id    uuid not null references clients(id) on delete cascade,
  campaign_id  text not null,
  created_at   timestamptz default now(),
  primary key (client_id, campaign_id)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-Level Security — every table blocks the public anon key by default (no
-- policies defined); the app only ever reads/writes via the service-role key
-- server-side, which bypasses RLS. Keeps a fresh install from being publicly
-- readable/writable the moment it's created.
-- ─────────────────────────────────────────────────────────────────────────────
alter table profiles               enable row level security;
alter table clients                enable row level security;
alter table agents                 enable row level security;
alter table events                 enable row level security;
alter table ad_spend               enable row level security;
alter table setter_availability    enable row level security;
alter table client_calling_windows enable row level security;
alter table watch_schedule         enable row level security;
alter table pd_schedule            enable row level security;
alter table zip_performance        enable row level security;
alter table client_sessions        enable row level security;
alter table ad_campaigns           enable row level security;
alter table ad_campaign_exclusions enable row level security;

-- ─────────────────────────────────────────────────────────────────────────────
-- 15. B2B Events (intros, sales calls, closes, cash collected — single campaign)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists b2b_events (
  id              uuid    primary key default gen_random_uuid(),
  event_type      text    not null,
  occurred_at     timestamptz default now(),
  lead_name       text,
  lead_phone      text,
  lead_email      text,
  ghl_contact_id  text,
  post_call_status text,          -- Close / No Close / Follow Up (GHL field, hourly sync)
  external_id     text,
  revenue         numeric not null default 0,
  raw             jsonb,


  -- Ad attribution (from GHL contact attribution via Make)
  ad_platform   text,             -- meta | google | tiktok | other
  campaign_id   text,
  campaign_name text,
  adset_id      text,
  adset_name    text,
  ad_id         text,
  ad_name       text,
  utm_source    text,
  utm_medium    text,
  utm_campaign  text,
  utm_content   text,
  utm_term      text,
  referrer_url  text,

  -- Call / recording fields (event_type = 'call')
  client_id        uuid references clients(id) on delete set null,  -- set once the lead converts
  csm_name         text,
  agent_name       text,
  recording_url    text,
  duration_seconds int,
  call_status      text,
  call_summary     text,
  is_pickup        boolean,
  is_conversation  boolean,
  external_id_call text,
  booked_by        text,   -- 'self' (lead booked via the calendar link) | 'team' (booked by us)

  constraint b2b_events_event_type_check check (
    event_type in ('lead', 'intro_booked', 'intro_shown', 'sales_call_booked', 'sales_call_shown', 'close', 'call', 'funnel_visit', 'vsl_watch', 'precall_watch', 'visit_landing', 'visit_calendar', 'visit_thankyou', 'spam_lead', 'spam_appointment')
  )
);

-- The B2B webhook upserts on external_id (GHL appointment id) so a reschedule
-- updates the row instead of duplicating it. Without this index every event
-- that carries an appointment id is rejected with "no unique or exclusion
-- constraint matching the ON CONFLICT specification".
create unique index if not exists b2b_events_external_id_key
  on b2b_events (external_id);  -- not partial: ON CONFLICT (external_id) can't use a partial index

-- ── CSM tracking ─────────────────────────────────────────────────────
create table if not exists client_touchpoints (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid references clients(id) on delete cascade,
  occurred_at timestamptz default now(),
  type        text,                -- call | email | meeting | text | other
  summary     text,
  csm_name    text,
  created_at  timestamptz default now(),

  -- Recording fields, for touchpoints logged as calls
  recording_url    text,
  duration_seconds int,
  agent_name       text,
  call_status      text,
  external_id      text            -- upstream call id, keeps webhook replays idempotent
);

create unique index if not exists client_touchpoints_external_id_key
  on client_touchpoints (external_id) where external_id is not null;

create table if not exists client_csm_status (
  client_id       uuid primary key references clients(id) on delete cascade,
  cadence_days    integer,
  csm_name        text,
  left_review     boolean,
  review_date     date,
  review_platform text,
  review_link     text,
  upsell_status   text,
  upsell_notes    text,
  upsell_date     date,
  updated_at      timestamptz default now()
);

create unique index if not exists b2b_events_external_id_unique
  on b2b_events(external_id) where external_id is not null;

create index if not exists b2b_events_type_date on b2b_events(event_type, occurred_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- 16. B2B Ad Spend (daily Meta / Google spend for the B2B campaign)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists b2b_ad_spend (
  id          uuid    primary key default gen_random_uuid(),
  spend_date  date    not null,
  platform    text    not null,
  amount      numeric not null default 0,
  impressions integer,
  reach       integer,
  link_clicks integer,
  ctr         numeric,
  cpc         numeric,
  cpm         numeric,
  created_at  timestamptz default now(),
  constraint b2b_ad_spend_platform_check check (platform in ('meta', 'google', 'local_services')),
  unique(spend_date, platform)
);

-- Migration: add Meta ad metric columns if they don't exist yet (safe to re-run)
alter table b2b_ad_spend add column if not exists impressions   integer;
alter table b2b_ad_spend add column if not exists reach         integer;
alter table b2b_ad_spend add column if not exists link_clicks   integer;
alter table b2b_ad_spend add column if not exists ctr           numeric;
alter table b2b_ad_spend add column if not exists cpc           numeric;
alter table b2b_ad_spend add column if not exists cpm           numeric;

-- Migration: add campaign-level attribution columns (safe to re-run)
alter table b2b_ad_spend add column if not exists campaign_id   text not null default '';
alter table b2b_ad_spend add column if not exists campaign_name text;
-- Drop the old (spend_date, platform) unique constraint and replace with one that
-- includes campaign_id so multiple campaigns can coexist for the same date/platform.
alter table b2b_ad_spend drop constraint if exists b2b_ad_spend_spend_date_platform_key;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'b2b_ad_spend_spend_date_platform_campaign_key'
  ) then
    alter table b2b_ad_spend
      add constraint b2b_ad_spend_spend_date_platform_campaign_key
      unique(spend_date, platform, campaign_id);
  end if;
end$$;

create index if not exists b2b_ad_spend_date on b2b_ad_spend(spend_date desc);

alter table b2b_events    enable row level security;
alter table b2b_ad_spend  enable row level security;

-- 17. B2B Ad Sets (adset-level daily spend, fed by Make.com from Meta)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists b2b_ad_sets (
  id            uuid    primary key default gen_random_uuid(),
  spend_date    date    not null,
  platform      text    not null,
  campaign_id   text    not null,
  campaign_name text,
  adset_id      text    not null,
  adset_name    text,
  spend         numeric not null default 0,
  impressions   integer,
  reach         integer,
  link_clicks   integer,
  ctr           numeric,
  cpc           numeric,
  cpm           numeric,
  created_at    timestamptz default now(),
  constraint b2b_ad_sets_platform_check check (platform in ('meta', 'google', 'local_services')),
  unique(spend_date, platform, campaign_id, adset_id)
);

create index if not exists b2b_ad_sets_date on b2b_ad_sets(spend_date desc);
alter table b2b_ad_sets enable row level security;

-- 18. B2B Ads (ad-level daily spend, fed by Make.com from Meta)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists b2b_ads (
  id            uuid    primary key default gen_random_uuid(),
  spend_date    date    not null,
  platform      text    not null,
  campaign_id   text    not null,
  campaign_name text,
  adset_id      text    not null default '',
  adset_name    text,
  ad_id         text    not null,
  ad_name       text,
  spend         numeric not null default 0,
  impressions   integer,
  reach         integer,
  link_clicks   integer,
  ctr           numeric,
  cpc           numeric,
  cpm           numeric,
  created_at    timestamptz default now(),
  constraint b2b_ads_platform_check check (platform in ('meta', 'google', 'local_services')),
  unique(spend_date, platform, campaign_id, adset_id, ad_id)
);

create index if not exists b2b_ads_date on b2b_ads(spend_date desc);
alter table b2b_ads enable row level security;

-- SMS blasts sent per client (SMS service line). See migrations/add_sms_sends.sql.
CREATE TABLE IF NOT EXISTS sms_sends (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references clients(id) on delete cascade,
  sent_date    date not null,
  occurred_at  timestamptz not null default now(),
  messages     integer not null default 1,
  external_id  text unique,
  ghl_contact_id text,
  raw          jsonb,
  created_at   timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS sms_sends_client_date_idx ON sms_sends (client_id, sent_date);

-- Every inbound SMS reply, classified by Claude and tagged in GHL. See migrations/add_sms_replies.sql.
CREATE TABLE IF NOT EXISTS sms_replies (
  id               uuid primary key default gen_random_uuid(),
  client_id        uuid not null references clients(id) on delete cascade,
  external_id      text unique,
  occurred_at      timestamptz not null default now(),
  ghl_contact_id   text,
  lead_name        text,
  lead_phone       text,
  message          text not null,
  outbound_message text,
  intent           text not null,   -- interested | question | later | not_interested | wrong_number | stop | unclear | needs_review
  confidence       numeric,
  reason           text,
  suggested_reply  text,
  tag              text,
  tagged           boolean not null default false,
  tag_error        text,
  lead_created     boolean not null default false,
  needs_review     boolean not null default false,
  raw              jsonb,
  created_at       timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS sms_replies_client_time_idx ON sms_replies (client_id, occurred_at desc);
CREATE INDEX IF NOT EXISTS sms_replies_contact_idx ON sms_replies (ghl_contact_id);
ALTER TABLE sms_replies ENABLE ROW LEVEL SECURITY;

-- ─────────────────────────────────────────────────────────────────────────────
-- Client Billing (Payments) — which appointments each client was charged for or
-- credited, the charges, and credit held. See migrations/add_client_billing.sql.
-- ─────────────────────────────────────────────────────────────────────────────
-- Per-client billing settings.
create table if not exists billing_clients (
  client_id             uuid primary key references clients(id) on delete cascade,
  price_per_appointment numeric not null default 0,
  stripe_customer_id    text,
  -- daily: bookings show in "Track today's appointments"; weekly: kept out of
  -- it and shown together at the end of the week (migrations/add_billing_cycle.sql)
  billing_cycle         text not null default 'daily' check (billing_cycle in ('daily', 'weekly')),
  updated_at            timestamptz not null default now()
);

-- One row per charge: a batch of appointments, or a one-off amount.
-- Billing history outlives the roster record, so the client's name is kept.
create table if not exists billing_charges (
  id                 uuid primary key default gen_random_uuid(),
  client_id          uuid references clients(id) on delete set null,
  client_name        text not null default '',
  kind               text not null check (kind in ('appointments', 'custom')),
  description        text not null default '',
  appointment_count  integer not null default 0,
  subtotal           numeric not null default 0,   -- before credit
  credit_applied     numeric not null default 0,   -- credit used on this charge
  total              numeric not null default 0,   -- what the client pays
  method             text not null check (method in ('card', 'invoice', 'manual')),
  status             text not null check (status in ('draft', 'pending', 'paid', 'failed', 'void')),
  stripe_customer_id text,
  stripe_invoice_id  text,
  stripe_invoice_url text,
  error              text,
  request_id         text unique,                  -- one per confirm dialog: a double click can't charge twice
  created_by         uuid,
  created_at         timestamptz not null default now(),
  paid_at            timestamptz
);
create index if not exists billing_charges_client_idx on billing_charges (client_id, created_at desc);

-- One row per appointment that has been charged or credited. event_id is the
-- appointment's row in `events`; unique, so an appointment is never charged twice.
-- No foreign key on purpose: the record survives the event being removed.
create table if not exists billing_appointments (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid references clients(id) on delete set null,
  event_id       uuid not null unique,
  lead_name      text,
  appointment_at timestamptz,
  charge_id      uuid references billing_charges(id) on delete set null,  -- null = never charged
  price          numeric not null default 0,
  credited_at    timestamptz,                      -- set = credited
  credit_amount  numeric not null default 0,       -- what the credit gave back (0 if it was never charged)
  credit_reason  text,
  cancelled_at   timestamptz,                      -- set = cancelled: never billed, nothing owed
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists billing_appointments_client_idx on billing_appointments (client_id);
create index if not exists billing_appointments_charge_idx on billing_appointments (charge_id);
-- Why an appointment was not billed (NOTES.md 2026-11-23): cancelled, no_show
-- or card_declined. The Clients dashboard's SMS view reads its shows and
-- no-shows from billing: card_declined still counts as a show (the appointment
-- happened), the other two — and an older row with no reason — as a no-show.
alter table billing_appointments add column if not exists not_billed_reason text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'billing_appointments'::regclass and conname = 'billing_appointments_not_billed_reason_check') then
    alter table billing_appointments add constraint billing_appointments_not_billed_reason_check
      check (not_billed_reason is null or not_billed_reason in ('cancelled', 'no_show', 'card_declined'));
  end if;
end $$;

-- Credit added by hand, not tied to an appointment.
create table if not exists billing_credits (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid references clients(id) on delete set null,
  amount     numeric not null,
  reason     text not null default '',
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists billing_credits_client_idx on billing_credits (client_id);
-- Charging for a number of appointments up front (NOTES.md 2026-11-23): the
-- charge says how many it bought, and the credit it turns into once it is paid
-- points back at it — unique, so one charge can never give its credits twice.
alter table billing_charges add column if not exists prepaid_count integer not null default 0;
alter table billing_credits add column if not exists charge_id uuid references billing_charges(id) on delete set null;
create unique index if not exists billing_credits_charge_idx on billing_credits (charge_id) where charge_id is not null;

-- Only the server (service role) reads or writes these tables; with no
-- policies, the browser keys can't touch them.
alter table billing_clients      enable row level security;
alter table billing_charges      enable row level security;
alter table billing_appointments enable row level security;
alter table billing_credits      enable row level security;

-- Johnny's payout (SMS Dashboard, NOTES.md 2026-11-12): a share of the first
-- month's revenue from each client signed through the B2B SMS system.
--
-- One row per client signed. The 30-day window starts at the client's first SMS
-- blast (sms_sends) unless started_on is set by hand; revenue is the client's
-- paid Client Billing charges inside that window; payout = revenue × pct.
create table if not exists sms_payouts (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null unique references clients(id) on delete cascade,
  close_event_id uuid,                              -- the b2b_events close that signed them; null = added by hand (no FK: V2 has no b2b_events)
  signed_on      date not null,                     -- the close date, or the day it was added by hand
  started_on     date,                              -- set by hand; null = first SMS blast sent for the client
  pct            numeric not null default 30,       -- Johnny's share, per client (starts from app_settings sms_payout_pct)
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists sms_payouts_signed_idx on sms_payouts (signed_on);

-- Small key / value store for dashboard-wide settings (first use: the default payout %).
create table if not exists app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table sms_payouts  enable row level security;
alter table app_settings enable row level security;

-- Onboarding board (Clients > Onboarding, NOTES.md 2026-11-12).
--
-- One card per client being onboarded. `items` is the card's own copy of the
-- checklist (taken from the Facebook or SMS template when the service is
-- picked), so editing a template never rewrites a card that is under way.
create table if not exists onboarding_cards (
  id             uuid primary key default gen_random_uuid(),
  client_name    text not null,
  client_id      uuid references clients(id) on delete set null,   -- the Client Roster record, once added
  track          text check (track in ('facebook', 'sms')),        -- null = not picked yet
  stage          text not null default 'not_started' check (stage in ('not_started', 'in_progress', 'done')),
  position       double precision not null default 0,              -- order inside its column
  items          jsonb not null default '[]'::jsonb,
  notes          text,
  contact_name   text,
  contact_email  text,
  contact_phone  text,
  ghl_contact_id text,                                             -- set when the GHL onboarding form made the card
  source         text not null default 'manual',                   -- manual | ghl_form
  created_by     uuid,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  completed_at   timestamptz
);
create index if not exists onboarding_cards_stage_idx on onboarding_cards (stage, position);

-- The two checklists. No row = the built-in list in src/lib/onboarding.ts.
create table if not exists onboarding_templates (
  track      text primary key check (track in ('facebook', 'sms')),
  items      jsonb not null,
  updated_at timestamptz not null default now()
);

alter table onboarding_cards     enable row level security;
alter table onboarding_templates enable row level security;

-- New client survey (NOTES.md 2026-11-12): one set of answers per roster client.
-- Never holds card details — cards go on file through Stripe's own page.
create table if not exists client_surveys (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null unique references clients(id) on delete cascade,
  answers           jsonb not null default '{}'::jsonb,
  submitted_by      uuid,
  submitted_by_name text,
  audience          jsonb,   -- the client's zip codes (migrations/add_client_setup_pack.sql)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
alter table client_surveys enable row level security;

-- Past clients' surveys (NOTES.md 2026-11-20): answers kept for the record for
-- someone who is NOT on the Client Roster — no client, no billing, no card.
create table if not exists past_client_surveys (
  id                uuid primary key default gen_random_uuid(),
  name              text not null,
  answers           jsonb not null default '{}'::jsonb,
  submitted_by_name text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create unique index if not exists past_client_surveys_name_idx on past_client_surveys (lower(name));
alter table past_client_surveys enable row level security;

-- Client survey links (NOTES.md 2026-11-20): page one of the New Client
-- Survey (service, price, prepaid, cash) is filled in by us and saved here;
-- the client gets a link with this row's token and fills in the rest without
-- signing in. A link is used once. Only the server reads this table.
create table if not exists survey_links (
  id              uuid primary key default gen_random_uuid(),
  token           text not null unique,
  setup           jsonb not null default '{}'::jsonb,
  created_by      uuid not null,
  created_by_name text,
  client_id       uuid references clients(id) on delete set null,
  result          jsonb,
  submitted_at    timestamptz,
  card_saved_at   timestamptz,
  expires_at      timestamptz not null default now() + interval '30 days',
  created_at      timestamptz not null default now()
);
create index if not exists survey_links_client_idx on survey_links (client_id);
alter table survey_links enable row level security;
revoke all on survey_links from anon, authenticated;
revoke all on past_client_surveys from anon, authenticated;

-- ── SMS totals ──────────────────────────────────────────────────────────────
-- See migrations/add_sms_totals.sql.
--   select * from sms_totals('2026-11-01', '2026-11-30', '<id>');  -- one client

create or replace function public.sms_totals(
  p_start  date default null,
  p_end    date default null,
  p_client uuid default null
)
returns table (client_id uuid, messages bigint)
language sql
stable
as $$
  select s.client_id, coalesce(sum(s.messages), 0)::bigint as messages
  from public.sms_sends s
  where (p_start  is null or s.sent_date >= p_start)
    and (p_end    is null or s.sent_date <= p_end)
    and (p_client is null or s.client_id = p_client)
  group by s.client_id
$$;

-- Only the server reads it, like the table itself.
revoke all on function public.sms_totals(date, date, uuid) from public, anon, authenticated;
grant execute on function public.sms_totals(date, date, uuid) to service_role;

-- 2026-11-23: adding up a month of texts scanned the whole table (139 MB — each
-- row carries its raw payload) and took ~6 s, past the 8 s limit under load, so
-- the Clients dashboard's SMS view came back as zeros. This index holds just
-- what the totals need, so they are answered from it alone (~0.3 s).
-- On a live database build it with CONCURRENTLY (not inside a transaction) so
-- incoming texts are not blocked; V1 was done that way on 2026-11-23.
create index if not exists sms_sends_date_totals_idx on public.sms_sends (sent_date, client_id) include (messages);

-- So the API sees the new function straight away.
notify pgrst, 'reload schema';

-- Card vault (NOTES.md 2026-11-14): a client's card, encrypted by the app
-- before it gets here. The key is in the server's environment, never in this
-- database — these rows are unreadable on their own. Only brand + last four
-- are kept readable. Read lib/card-vault.ts before touching this.
create table if not exists card_vault (
  client_id     uuid not null references clients(id) on delete cascade,
  slot          smallint not null default 1 check (slot between 1 and 5),   -- a client can have several cards (2026-11-20)
  ciphertext    text not null,
  iv            text not null,
  tag           text not null,
  key_version   integer not null default 1,
  brand         text,
  last4         text,
  saved_by      uuid,
  saved_by_name text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (client_id, slot)
);

-- Every save, view, refused attempt and removal. Outlives the card and the client.
create table if not exists card_vault_log (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid,
  client_name text,
  user_id     uuid,
  user_name   text,
  action      text not null check (action in ('saved', 'replaced', 'revealed', 'denied', 'deleted')),
  at          timestamptz not null default now()
);
create index if not exists card_vault_log_client_idx on card_vault_log (client_id, at desc);
create index if not exists card_vault_log_user_idx on card_vault_log (user_id, at desc);

-- Server only: row security on with no policy, and the browser-facing roles
-- lose their table rights as well.
alter table card_vault     enable row level security;
alter table card_vault_log enable row level security;
revoke all on card_vault, card_vault_log from anon, authenticated;

-- Card vault, second layer (NOTES.md 2026-11-14): the vault password. Cards are
-- locked in the browser with public_key; the private key is here locked with a
-- password that is stored nowhere, and locked again with the server key.
create table if not exists card_vault_keys (
  id              smallint primary key default 1 check (id = 1),   -- there is one vault
  public_key      text not null,
  ciphertext      text not null,
  iv              text not null,
  tag             text not null,
  created_by      uuid,
  created_by_name text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
alter table card_vault_keys enable row level security;
revoke all on card_vault_keys from anon, authenticated;

-- The log also records the vault password being set and changed.
alter table card_vault_log drop constraint if exists card_vault_log_action_check;
alter table card_vault_log add constraint card_vault_log_action_check
  check (action in ('saved', 'replaced', 'revealed', 'denied', 'deleted', 'vault_set', 'password_changed'));

-- Fingerprint unlock (NOTES.md 2026-11-18): an admin's device can open the vault
-- with Touch ID / Face ID. Each row is a copy of the vault's private key locked
-- with a secret that stays on that device, and locked again with the server key.
create table if not exists card_vault_passkeys (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null,
  user_name     text,
  credential_id text not null unique,
  rp_id         text not null,
  ciphertext    text not null,
  iv            text not null,
  tag           text not null,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);
create index if not exists card_vault_passkeys_user_idx on card_vault_passkeys (user_id);
alter table card_vault_passkeys enable row level security;
revoke all on card_vault_passkeys from anon, authenticated;

alter table card_vault_log drop constraint if exists card_vault_log_action_check;
alter table card_vault_log add constraint card_vault_log_action_check
  check (action in ('saved', 'replaced', 'revealed', 'denied', 'deleted', 'vault_set', 'password_changed', 'fingerprint_added', 'fingerprint_removed'));

-- Recovery code (NOTES.md 2026-11-20): a second copy of the vault's private key,
-- locked in the browser with a long random code the owner keeps, and locked
-- again with the server key. The way back in if the vault password is forgotten.
alter table card_vault_keys add column if not exists recovery_ciphertext text;
alter table card_vault_keys add column if not exists recovery_iv         text;
alter table card_vault_keys add column if not exists recovery_tag        text;
alter table card_vault_keys add column if not exists recovery_at         timestamptz;

alter table card_vault_log drop constraint if exists card_vault_log_action_check;
alter table card_vault_log add constraint card_vault_log_action_check
  check (action in ('saved', 'replaced', 'revealed', 'denied', 'deleted', 'vault_set', 'password_changed', 'fingerprint_added', 'fingerprint_removed', 'recovery_set', 'password_reset'));

-- Past clients' cards (NOTES.md 2026-11-20): someone kept off the Client Roster
-- (only their survey is on file) can have cards too. Their own table, keyed by
-- the survey, so the roster clients' card_vault is not touched. Locked exactly
-- like card_vault rows; read lib/card-vault.ts before touching this.
create table if not exists card_vault_past (
  past_id       uuid not null references past_client_surveys(id) on delete cascade,
  slot          smallint not null default 1 check (slot between 1 and 5),
  ciphertext    text not null,
  iv            text not null,
  tag           text not null,
  key_version   integer not null default 2,
  brand         text,
  last4         text,
  saved_by      uuid,
  saved_by_name text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (past_id, slot)
);
alter table card_vault_past enable row level security;
revoke all on card_vault_past from anon, authenticated;
alter table card_vault_log add column if not exists past_id uuid;
create index if not exists card_vault_log_past_idx on card_vault_log (past_id, at desc);

-- Card vault log (NOTES.md 2026-12-09): an opening is logged as 'attempted'
-- when the locked card is handed out, then turned into 'revealed' (it opened)
-- or 'failed' (wrong password / fingerprint) by the browser that tried.
alter table card_vault_log drop constraint if exists card_vault_log_action_check;
alter table card_vault_log add constraint card_vault_log_action_check
  check (action in ('saved', 'replaced', 'revealed', 'denied', 'deleted', 'vault_set', 'password_changed', 'fingerprint_added', 'fingerprint_removed', 'recovery_set', 'password_reset', 'attempted', 'failed'));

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
