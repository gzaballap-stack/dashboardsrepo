# Call Center Reporting Dashboard

> ## ⚠️ V1 is the priority — always
>
> **V1 (`app.tomsimedia.com`) is production, with real client data. It
> outranks V2 in every decision.** V2 is a demo environment running synthetic
> data; it is never worth degrading V1 for.
>
> - **Never make a change for V2's benefit that could harm V1** — not its data,
>   its numbers, its uptime, or its behaviour.
> - If a change helps V2 and carries *any* risk to V1, **stop and warn the user
>   before executing.** Explain the risk and let them decide. Do not proceed on
>   your own judgement.
> - When a trade-off between the two is unavoidable, V1 wins by default.
> - Both environments run the same code, so *any* push affects V1. A change
>   framed as "just for V2" still ships to production — treat it as a V1 change.
>
> See "Two environments" below for what is and isn't shared between them.

## ⚠️ How to talk to this user

# USE AS FEW WORDS AS POSSIBLE.

That is the single most important rule on this page. Every reply should be the
shortest thing that still answers the question. If a sentence can be cut, cut it.
If a reply can be three lines instead of thirty, make it three.

**The user is not a coder.** Never explain code, file names, function names, or
technical implementation. They don't read it and it wastes their time.

- **No narration.** Don't say what you're about to do or what you're doing as you
  do it. Do the work, then report.
- **Summarise the outcome only.** What changed, what it means for them, what they
  need to do next. Nothing else.
- **Plain language.** Describe things as features and behaviour ("the campaign
  view now shows budget"), never as code ("updated the select in the route").
- **As few words as possible — always.** No preamble, no recap, no restating
  their request. Brevity outranks completeness; if in doubt, say less.
- **Keep what matters:** anything broken, anything still missing, anything
  needing their action, and any number that will visibly change.
- Only give technical detail if they explicitly ask for it.

## What This Is

A reporting dashboard for a call center / setter team. Tracks dials, leads,
appointments, shows, no-shows, ad spend, CSM health, and zip-level performance
across all lead sources.

**Data pipeline:** GHL → Railway (this app) → Supabase → Dashboard (Make.com retired 2026-10-26)

**Stack:** Next.js 16 (App Router) · React 19 · Tailwind 4 · Supabase (Postgres + SSR auth) · deployed on Railway.

> ⚠️ See `AGENTS.md` — this Next.js version has breaking changes vs. common
> training data. Check `node_modules/next/dist/docs/` before writing framework code.

---

## Two environments (V1 and V2)

**V1 is the priority environment — see the warning at the top of this file.**

Both run the **same code** off the `main` branch. Railway's GitHub integration
auto-deploys both on every push — there is no separate release step. This is why
a "V2-only" code change does not exist: every push lands on V1 too.

What is *not* shared: the two Supabase databases are entirely separate. Schema
changes are **not** applied by deploying — the `.sql` files in this repo are
inert text, and the build runs only `next build`. Each database must be migrated
explicitly, and V1 should be treated with the caution production deserves.

| | V1 (production) | V2 (demo) |
|---|---|---|
| URL | app.tomsimedia.com | dashboards.tomsimedia.com |
| Old URL | dashboard.tomsimedia.com (still live, don't remove) | — |
| Supabase ref | `fsebiwzgjenjwiyujexl` | `raboufpmctaeqgbrxppy` |
| Data | real client data | synthetic / seeded mock data |
| Env file | `.env.v1` | `.env.v2` |

Switch which one you point at locally:
```bash
npm run use:v1   # or use:v2  — rewrites .env.local from .env.vN
npm run dev:v1   # switch + start dev server
```
`scripts/switch-env.js` only swaps the Supabase URL + keys in `.env.local`; the
other vars stay put.

**Division of work across chat sessions:**
- **Code sessions (this repo):** make code changes, `git push` → deploys to V1 + V2.
- **V2 data session (separate chat):** manages V2's mock data — seeding via
  `POST https://dashboards.tomsimedia.com/api/cron/seed-daily`, backfills, demo
  client pipeline. If asked about V2 data seeding here, that work belongs in the
  V2 data session.

Work requested for V2 still has to clear the V1 bar. If a V2 request would mean
changing shared code, shared schema shape, or anything V1 reads, raise it before
acting — see the priority warning at the top.

---

## Deploy

`git push origin main` → Railway builds & deploys V1 and V2 automatically.
No preview environments. Check Railway dashboard for build logs.

---

## Auth model

- Browser routes: Supabase SSR auth, enforced in `src/middleware.ts`.
- `BYPASS_ROUTES` in the middleware skip session auth — webhooks, admin, cron,
  setup, login, `/report`. Those authenticate themselves with an API key or
  `ADMIN_WEBHOOK_SECRET` (see `src/lib/api-auth.ts`).
- First-run admin account: visit `/setup`.

---

## Folder structure

```
/
├── CLAUDE.md                    ← this file
├── NOTES.md                     ← running log of decisions / current state — READ IT
├── AGENTS.md                    ← Next.js version warning
├── .env.local                   ← active env (gitignored) — swapped by use:v1 / use:v2
├── .env.v1 / .env.v2            ← per-environment Supabase creds
├── .claude/commands/start.md    ← /start first-time setup skill
│
├── make-blueprints/             ← Make.com scenario blueprints (import into Make)
├── supabase/
│   ├── schema.sql               ← full schema (source of truth)
│   ├── seed.sql
│   └── migrations/              ← incremental SQL applied on top of schema.sql
├── scripts/                     ← migrate.mjs, setup-db.mjs, switch-env.js
│
└── src/
    ├── middleware.ts            ← auth + route bypass list
    ├── app/
    │   ├── api/                 ← ~60 API routes (see "API route groups")
    │   ├── dashboard/           ← main dashboard page
    │   ├── report/[token]/      ← public shareable report
    │   ├── setup/ · login/
    ├── components/              ← one component per dashboard view
    └── lib/                     ← metrics.ts, census.ts, api-auth.ts, db-helpers.ts, …
```

---

## API route groups (`src/app/api/`)

| Group | Purpose |
|---|---|
| `webhooks/*` | Ingestion from Make (dials, leads, appts, status, claims, ad-campaigns, b2b). `webhooks/sms` is posted **straight from GHL** (no Make): `sms_sent` → `sms_sends`, `sms_reply` → a `lead` on the SMS channel, `sms_inbound` → Claude reads the reply (`src/lib/sms-intent.ts`), tags the contact `sms-<intent>` in GHL, stores it in `sms_replies` and creates the lead if interested. `client_name = Tomsi Media` is the **B2B SMS acquisition system**: the lead goes through `webhooks/b2b` (B2B prompt, tagged with `GHL_API_KEY_B2B`). See `NOTES.md` 2026-10-19, 2026-11-04 and 2026-11-11 |
| `webhooks/ghl/[event]`, `webhooks/engagement` | **GHL → app direct (Make retired 2026-10-26).** One URL per GHL workflow with `?token=<DIRECT_WEBHOOK_TOKEN>`; builds the same body Make used to send and hands it to the routes above. Engagement is public (funnel-page snippet). Docs via the Apps Script bridge (`GOOGLE_DOCS_SCRIPT_URL`). See `NOTES.md` 2026-10-26 |
| `cron/sync-spend` | Meta spend for every client with `clients.meta_account_id` + B2B, 3× a day via pg_cron on V1. First links any new Facebook Ads client to its ad account by name and backfills a late link (`src/lib/ad-account-link.ts`, `NOTES.md` 2026-11-14) |
| `metrics`, `agent-stats`, `heatmap`, `report` | Core reporting reads. `metrics`, `b2b-metrics` and `b2b-stat-source` take `channel=ads\|sms` (`events.ad_platform = sms` is SMS) — the Clients dashboard's switch and the Tomsi Ads / SMS Dashboard pages |
| `ad-spend/*`, `b2b-ad-spend/*` | Ad spend sync — `sync-all` fetches + stores every ad level in one call |
| `campaign-overview`, `campaign-exclusions`, `client-ad-breakdown` | Campaign views |
| `creative-hub`, `creative-hub/folders`, `creative-hub/copy` (+ `copy/import`), `creative-hub/changes`, `creative-hub/push-names`, `creative-leaderboard` | **Creative & Copy Hub** — one record per creative, filed in a category / folder that gives it its code (`AI/SLOP/001`), ads bound by id in `creative_hub_links`; media + copy pulled live from Meta and cached in `creative_hub_meta`, run dates from `ad_campaigns`, prompt / script / tags in `creative_hub_entries`. Split B2B (Tomsi Media) / B2C (clients). Needs `META_ACCESS_TOKEN`; renaming ads in Meta needs `META_MANAGEMENT_TOKEN`. See `NOTES.md` 2026-10-01/02. |
| `onboarding`, `survey` | **Client surveys** (Clients > Submitted Surveys) — **Submit New Survey** copies **the one survey link** (`app_settings.survey_shared_link`, `src/lib/survey-links.ts`; the team reuses it for every client, each send gets its own `survey_links` row — `NOTES.md` 2026-12-18); whoever opens `/survey/<token>` (us or someone we send it to) fills in everything **without signing in**, page by page (`PublicSurvey.tsx`, public `api/survey`), straight into the terms, no welcome page (service, price, daily / weekly billing, prepaid, cash). Sent by someone not signed in, the terms wait on the survey until one of us presses Save Answers — never let them reach Client Billing straight from the public page (`NOTES.md` 2026-12-17). Links made before that carry the terms and skip the page. Submitting creates the roster client, the shared profile, the Client Billing price + Stripe customer, marks them closed in GHL, and can add one card to the vault. **Submitted Surveys** (Clients) lists every survey (`client_surveys`, `past_client_surveys` — a past client's answers kept for the record, read-only, **not** a roster client). The Onboarding board was removed from the menu 2026-11-20 (tables `onboarding_cards` / `onboarding_templates` and `webhooks/ghl/onboarding` still exist). Card numbers never go into the survey answers. A submitted survey also makes the client's **Facebook Setup** — zip codes in their radius (`client_surveys.audience`) and, for Facebook clients, a copy pack filled in from the active copy template (`src/lib/client-setup.ts`, `client-copy.ts`), shown on the Submitted Survey. See `NOTES.md` 2026-11-12, 2026-11-20 and 2026-11-23 |
| `card-vault` | **Card vault** — a client's full card (up to 5 per client since 2026-11-20, `card_vault.slot`), stored encrypted (owner's decision 2026-11-14, against advice; do not re-argue, do not weaken). Cards are locked **in the browser** with a public key and opened only with the owner's **vault password**, which is stored nowhere (`src/lib/vault-crypto.ts`); the server locks everything again under `CARD_VAULT_KEY` and never sees a readable card. Saved from the New client survey or the onboarding card by anyone with Onboarding access; opened only by an admin who knows the vault password, logged (`card_vault_log`). An admin can turn on **fingerprint unlock** (Touch ID / Face ID) on their own device with the vault password: a passkey-locked copy of the key in `card_vault_passkeys`, which the server cannot open either; changing the vault password turns it off for everyone (`NOTES.md` 2026-11-18). A **past client** (off the roster, survey kept in `past_client_surveys`) can have cards too: table `card_vault_past`, `past_id` in place of `client_id`, same locks and rules (`NOTES.md` 2026-11-20). A forgotten vault password is reset with the owner's **recovery code** (made in the browser, shown once, stored nowhere; never ask for it) — there is no email reset, on purpose (`NOTES.md` 2026-11-20). A **roster client's** card saved to the vault (dashboard or the client's survey link) is also handed **straight from the browser** to Stripe with the publishable key (`src/lib/stripe-browser.ts`) and put on their Stripe customer (made if missing; becomes the default card only if they have none) — only Stripe's `pm_…` id reaches the server (`addVaultCardToStripe`, `saveCardOnCustomer`; `NOTES.md` 2026-12-09). Never ask for the vault password, never try to open a card, never print the server key, never build an export. See `NOTES.md` 2026-11-14 |
| `phone-numbers`, `cron/sync-phones` | **Phone Numbers** (Clients) — every client's number(s) from GHL's Phone System ("Ultimate" sub-account, `GHL_API_KEY`) and each number's pickup rate from GHL's own call log, so a burned number shows as **Rotate**. Tables `phone_numbers` / `phone_calls` (our number only, never the lead's) + `phone_number_stats`; synced by the spend cron, on page load when stale, and the Refresh button. Facebook Ads / Both clients keep two numbers (in use + previous), SMS-only one; only the one in use is judged, against an admin-set KPI (`app_settings.phone_pickup_kpi`, starts at 10%). **A pickup is a call of 45 s or more** (`PICKUP_SECONDS`, also what stamps `events.is_pickup`). Rotating itself is `PHONE-NUMBER-CYCLING.md`. See `NOTES.md` 2026-12-10 |
| `csm-dashboard`, `client-csm-status`, `client-touchpoints`, `client-windows` | CSM health tracking |
| `zip-*` (`zip-lookup`, `zip-data`, `zip-radius`, `zip-neighborhoods`, `zip-performance`) | In-dashboard zip/territory features (uses `src/lib/census.ts` + `zip-score.ts`) |
| `calendar` | Calendar panel — fetches each user's private Google Calendar iCal feed server-side and parses it with `src/lib/ics.ts`. Feed URLs are secrets: stored in `calendar_feeds`, never returned to the browser. |
| `task-templates/*` | Task Board **Weekly Non-Negotiables** — the templates, `materialize` (turns them into that week's task rows, idempotent on `(template_id, template_date)`), and `counts` (live call lists from `b2b_events`). |
| `lift-log/*` | Health Tracker — weekly log, diet/split plans, and the public token-based CSV/JSON export |
| `whoop/*` | Health Tracker **Whoop** connection — `connect` → OAuth → `callback`, `sync` (POST, re-reads recent days), `GET` status + days, `DELETE` disconnect. Tokens in `whoop_connections` (server-only), days in `whoop_days`. Day = morning you woke. See `NOTES.md` 2026-10-13. |
| `profit-loss`, `profit-loss/clients`, `profit-loss/rate` | **Profit and Loss** (Payments menu) — one row per line of a month (client payment, business expense, personal expense) in `pnl_lines`, scoped to the signed-in user. Dollars only; an expense typed in euros is converted once at today's rate as it is saved (`src/lib/fx.ts`, ECB via frankfurter.dev). Totals, the Overview and the Clients tab are all summed from those lines in the browser. Client details (contact…) live in `pnl_clients`, tied to the lines by name and optionally to a Client Roster record (`client_id`); every roster client appears on the P&L Clients tab; P&L shows the roster name, else the client name; an empty month can start from last month's names with blank amounts. See `NOTES.md` 2026-10-04/05, 2026-11-05. |
| `billing`, `billing/stripe-customers` | **Client Billing** (Payments menu) — per roster client: which appointments (`events` rows) are charged or credited, the charges, and the credit balance that comes off the next charge. Tables `billing_clients` / `billing_charges` / `billing_appointments` / `billing_credits`. Charges go to Stripe (saved card or emailed invoice, `src/lib/stripe.ts`) or are recorded by hand; status is read back from Stripe when a client is opened (no webhook). Credit pays for the client's next booking on its own ("Paid with credit", a zero charge; only bookings made after the credit). **Give Credits** (client page and Today; the only way to give credits by count since 2026-11-24) charges for a number of appointments up front — card, invoice or recorded — and turns into that many credits once paid (`billing_charges.prepaid_count`, `billing_credits.charge_id`, `grantPrepaid`; `NOTES.md` 2026-11-23). **Take Away Credits** (client page > Credits) removes a number of credits given by mistake — a negative `billing_credits` row; more than they hold un-pays their latest bookings paid with credit (`remove_credits`, `NOTES.md` 2026-12-18). The page opens on **Track today's appointments** (booked today / yesterday / 7 days across every client, `?view=recent`); the **Billed** and **Paid** boxes open the period's money client by client, split into appointments billed / credits bought / other charges, beside what the source cards count (`RevenueModal`, `NOTES.md` 2026-12-18); a client set to **weekly** (`billing_clients.billing_cycle`, `scripts/migrate-billing-cycle.mjs`) is kept out of those and shown under **Weekly clients**, due on Saturday, by the day the appointment **happens** (`events.scheduled_at` + `raw.appointment_local`, captured from GHL since 2026-11-14 — `src/lib/appointment-time.ts`; no time known → the booked day). Appointments show as cards: **Not tracked** (no row yet) → Bill / Credit (a bad appointment: the client is given a credit worth one appointment, billed here or not — "Credit given") / Not billed (`cancelled_at`: no charge, nothing owed; asks why — Cancelled / No-Show / Card Declined, `not_billed_reason`). **The Clients dashboard's SMS view reads shows and no-shows from these decisions** (`src/lib/billing-outcome.ts`: billed or card declined = show, otherwise not billed = no-show; `NOTES.md` 2026-11-23). The same lead booking again with the same client is a **reschedule**, not a new appointment (`findReschedules`, worked out on read; and on arrival since 2026-11-14 — `src/lib/reschedule.ts` stores it as `event_type = rescheduled`, which no dashboard counts, `scripts/migrate-reschedules.mjs`): marked on the original, never billed again or paid with a credit unless billed in its own right. Each carries its source (FB Ads / SMS / No source, `sourceOf`); return by source counts **SMS cost only** — ad spend is the client's, never Tomsi Media's cost; the client details card is the Profit and Loss profile (`pnl_clients`). **Moves real money:** admins or accounts explicitly ticked only (`canBill`). See `NOTES.md` 2026-11-10/11 and 2026-11-13. |
| `sms-payout` | **Johnny's payout** (SMS Dashboard) — clients signed through B2B SMS, 30-day window from the first blast or first day of ad spend (whichever came first), paid billing charges × share. Tables `sms_payouts`, `app_settings` (`scripts/migrate-sms-payouts.mjs`). See `NOTES.md` 2026-11-12 |
| `funnels`, `webhooks/funnel` | **Funnels** (TM Dashboard) — the website funnel's versions (`funnel_versions`, one or more live, split by weight), a full-screen visual editor for drafts (the real page in a frame), and what each version produced (`funnel_events` + `b2b_events` by contact + a share of `b2b_ad_spend`). `webhooks/funnel` is public: the website (`~/AIs/tomsimedia-site`) reads the live versions from it and posts visitor steps to it. A version that has been live is frozen. `src/lib/funnel-content.ts` is shared with the website repo — keep both copies identical. **Funnel changes asked for in chat** are saved as a draft with `node scripts/funnel-draft.mjs` (get / create / update; `webhooks/funnel/draft`, admin secret) — never live; the user reviews it in the visual editor and makes it live. There is no AI inside the dashboard for this, by the user's choice. Tables via `scripts/migrate-funnels.mjs`. See `NOTES.md` 2026-11-13 |
| `sales-calls` | **Sales Tracker** (TM Dashboard) — Tomsi Media's sales-call log in `sales_calls`, shared by everyone with TM access. See `NOTES.md` 2026-10-04 (Sales Tracker). |
| `me` | Who is signed in and which features they're allowed to open |
| TM Dashboard access | Settings > Users: **Ads Dashboard** (`b2b_tracking`, every Tomsi page but SMS) and **SMS Dashboard** (`sms_dashboard`, that page + Johnny's payout) are separate ticks. See `NOTES.md` 2026-11-12 |
| `ai-campaign-chat` | Claude-powered chat over a campaign/client's data — see below |
| `admin/*` | One-off ops: seeds, backfills, schema/migration runners (bypass auth via secret) |
| `cron/seed-daily` | V2 demo-data daily seed (driven by the V2 data session) |
| `b2b-stat-source` | Records behind the TM Dashboard tiles — clicking any tile opens `StatSourceModal` (what it measures, the sum, the source system, the rows counted). Catalog in `src/lib/b2b-stat-sources.ts`, keyed by tile label. See `NOTES.md` 2026-10-03. |
| `campaign-builder` | **Build Campaign** (Submitted Survey > Facebook Setup, admins) — a Facebook client's first campaign built paused in their ad account: campaign, radius ad set, a copy of the standard instant form, one ad per Creative Hub creative picked with the client's current copy pack. Needs `META_MANAGEMENT_TOKEN` with ads_management etc. See `NOTES.md` 2026-11-23 |
| `meta-b2b-report` | Meta B2B prospecting report (L30/L7/L3 funnel summary, ad set + L7 ad tables with kill flags, creative map) built on demand — the **Meta report** button on the TM Dashboard. Needs `META_ACCESS_TOKEN`. See `NOTES.md` 2026-09-25. |

---

## AI Campaign Chat

Already built: `src/app/api/ai-campaign-chat/route.ts`. `POST { context, messages }`
→ `{ reply }`. Calls the Anthropic API directly (model `claude-haiku-4-5`), server-side.

- The route pulls the relevant client/campaign data into `context` — the model
  never touches Supabase directly.
- Requires `ANTHROPIC_API_KEY` in the environment (set locally since 2026-11-04; check Railway). Without it the route
  returns a 503 with a "add the key" message until it's filled in `.env.local`
  (local) **and** Railway env vars (both V1 and V2).
- Get a key at console.anthropic.com (usage-billed, no monthly fee). Haiku is
  ~$1 / $5 per 1M input/output tokens.

---

## Ad attribution & call recordings (GHL → Make → webhooks)

`ad_campaigns` records what each campaign/ad set/ad **spent**; `events` and
`b2b_events` record what the funnel **produced**. The join between them is the
attribution block below, sent by GHL through Make.

The webhooks accept every field already — anything absent is stored as `null`,
so partial coverage is fine and nothing breaks while GHL is only half wired.

**Set these as custom data on the GHL workflow** (names must match exactly; the
Make blueprints read `1.customData.\`<Name>\``):

| GHL custom data field | Webhook key | Notes |
|---|---|---|
| `Ad Platform` | `ad_platform` | meta / google / tiktok |
| `Campaign ID` · `Campaign Name` | `campaign_id` · `campaign_name` | joins to `ad_campaigns.campaign_id` |
| `Ad Set ID` · `Ad Set Name` | `adset_id` · `adset_name` | |
| `Ad ID` · `Ad Name` | `ad_id` · `ad_name` | |
| `UTM Source` · `UTM Medium` · `UTM Campaign` · `UTM Content` · `UTM Term` | `utm_*` | GHL fills these far more reliably than the numeric IDs — keep both |
| `Referrer URL` | `referrer_url` | |
| `Call Status` · `Agent Name` · `Call Summary` | `call_status` · `agent_name` · `call_summary` | dial events |
| `booked_by` (B2B only, on the Sales Call Booked workflow) | `booked_by` | `self` = the lead booked via the calendar link, `team` = we booked it. Drives the Self-Booked / Booked by You split on B2B Tracking. |

> **Call recordings are parked.** Getting a per-call recording URL out of GHL
> proved impractical, so `Call Recording URL` was removed from the dial
> blueprint. Whether a call happened, its duration, status and agent are still
> tracked. The recording plumbing (`events.recording_url`, `/api/recordings`,
> the drawer's Recordings tab, the CSM recordings view) is built and dormant —
> it will populate if a URL ever becomes available, and shows empty states
> until then. Don't invest further here without new information.

### Attribution only needs to be on the New Lead workflow

`/api/webhooks` inherits attribution automatically (`src/lib/attribution.ts`).
When an event arrives without attribution of its own, it copies it from that
contact's **earliest attributed event**, matched on `ghl_contact_id`.

This matters because of how Meta lead forms work: Meta attaches
`ad_id`/`adset_id`/`campaign_id` to the lead submission, but the appointment
booked three days later carries nothing. Without inheritance, spend could only
ever be tied to leads — never to appointments, closes or revenue.

So in practice:

- **Required:** attribution custom data on the **New Lead** workflow.
- **Optional:** the same fields on dial / appointment / show / no-show /
  callback. An event that carries its own attribution always wins over the
  inherited value; adding them is a refinement, not a prerequisite.

That reduces the GHL rollout from six workflows per location to one.

> `closed` is now an accepted `event_type` on `/api/webhooks` and carries
> `revenue`. Until GHL sends real closes, the only ones in the database are
> synthetic rows generated by `admin/backfill-closes` from shows — do not read
> them as real revenue.

---

## Tomsi Media (B2B) dashboard = the client dashboard, locked to an internal client

Tomsi Media's own funnel is modelled as a **client row** (`clients.is_internal =
true`, name `Tomsi Media`). The B2B intake and B2B Meta spend sync **mirror**
everything into the client-side tables under that client:

- `/api/webhooks/b2b` → `events` (lead→lead, sales_call_booked→appointment_booked,
  sales_call_shown→show (flips the booked row, like `appointment-status`),
  close→closed, call→dial; intro_* are not mirrored). `b2b_events` still gets
  every event — B2B Tracking reads it.
- `/api/b2b-ad-spend/sync-all` → `ad_spend` + `ad_campaigns` (all three levels).

The Tomsi Media section in `DashboardView` then **reuses the client views**
(Dashboard KPIs, Campaign Overview, Goal Tracker, Raw Data, Heat Maps; the
Creative Leaderboard now lives in the Creative & Copy Hub) with the client locked to the internal id (`lockClientId` /
`clientId` props; `client_id` on `campaign-overview` and `creative-leaderboard`).

Internal clients are excluded from `getLiveClientIds()`, the client selectors,
the roster and CSM. `src/lib/tomsi.ts` resolves the id server-side.

Dials and no-shows for B2B come through the **client** Make scenarios: the
Tomsi Media GHL sub-account runs the same All Dials / No Show workflows with
custom data `client_name = "Tomsi Media"`.

**B2B SMS acquisition** (the **SMS Dashboard** item under Tomsi Media; the old
B2B Dashboard is the **Ads Dashboard**): the SMS
webhook with `client_name = "Tomsi Media"` stores blasts in `sms_sends` and
posts positive replies to `/api/webhooks/b2b` as `lead`s with
`ad_platform = sms`; the demo, show and close that follow inherit the channel
(by contact id or phone). SMS cost = messages × `SMS_COST_PER_MESSAGE`. Under
the SMS stats, **Johnny's payout** (`SmsPayout.tsx`, `api/sms-payout`,
`src/lib/sms-payout.ts`, tables `sms_payouts` + `app_settings`): a share of each
SMS-signed client's first 30 days of Client Billing revenue, clock started by
the client's first text blast. See `NOTES.md` 2026-11-11 and 2026-11-12.

---

## Zip / territory features

Fully in-dashboard — there is no separate zip app. API routes `src/app/api/zip-*`
(`zip-lookup`, `zip-data`, `zip-radius`, `zip-neighborhoods`, `zip-performance`),
UI in `src/components/ZipTool.tsx` + `ZipMap.tsx`, scoring in `src/lib/zip-score.ts`,
Census fetching in `src/lib/census.ts` (needs `CENSUS_API_KEY`).

> An old standalone `zip-market-tool` prototype existed under `~/Downloads/zip-tool`
> and was briefly copied into `tools/zip-tool/` on 2026-08-29, then removed — its
> logic had already been ported into `zip-score.ts` and extended. See `NOTES.md`.

---

## Environment variables (`.env.local`)

| Var | Used for |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | Supabase (swapped per env) |
| `SUPABASE_ACCESS_TOKEN` | Management API — used by schema/migration scripts |
| `ADMIN_WEBHOOK_SECRET` | Auth for webhook + admin routes |
| `MAKE_API_KEY` / `MAKE_TEAM_ID` / `MAKE_REGION` | Make.com API (blueprint updates, scenario listing) |
| `RAILWAY_TOKEN` | Railway API |
| `CENSUS_API_KEY` | Census data for zip features |
| `ANTHROPIC_API_KEY` | AI Campaign Chat and the SMS reply classifier (`webhooks/sms` `sms_inbound`) |
| `GHL_API_KEY` | GoHighLevel Private Integration token for the **client** account — reads per-contact ad attribution |
| `GHL_API_KEY_SMS` | Private Integration token for the **SMS** sub-account (`IkXBO1I9L3kHUpwhGjP8`), contacts read/write — the app tags each reply's contact with its intent. Falls back to `GHL_API_KEY`. See `NOTES.md` 2026-11-04 |
| `GHL_API_KEY_B2B` | Private Integration token for the **Tomsi Media** sub-account (`jdBERcRjjBJ8dkPT9AOu`). B2B attribution — live in the B2B webhook and via `pull_b2b_attribution`. See `NOTES.md` 2026-09-28 |
| `WHOOP_CLIENT_ID` / `WHOOP_CLIENT_SECRET` | Health Tracker Whoop connection (personal developer app). Optional `WHOOP_REDIRECT_URI` to override the forwarded-host callback URL. Unset = the Whoop tab says "not set up" |
| `DIRECT_WEBHOOK_TOKEN` | Token in the GHL workflow URLs (`/api/webhooks/ghl/…?token=`) and the Apps Script docs bridge |
| `GOOGLE_DOCS_SCRIPT_URL` | The deployed `scripts/google-docs-bridge.gs` web app — territory doc + sales-call numbers fill |
| `SMS_COST_PER_MESSAGE` | Per-message rate the SMS channel multiplies by messages sent (default `0.01`). See `NOTES.md` 2026-10-19 |
| `CARD_VAULT_KEY` | Card vault **server** key — the second lock (32 random bytes, base64); the first is the owner's vault password, which is not stored anywhere. **V1 Railway only — never V2, never in the repo or chat.** Unset = card storage is off. Losing or changing it makes every saved card unreadable |
| `STRIPE_SECRET_KEY` | Client Billing — charge a client's saved card or email an invoice. **V1 only; never set it on V2** (demo clients, real cards). `sk_test_…` = test mode. Unset = charges can only be recorded by hand |
| `STRIPE_PUBLISHABLE_KEY` | `pk_live_…` — lets the browser hand a vault card to Stripe. **V1 only**, like the secret key; only given out when the secret key is set and the same mode |
| `META_MANAGEMENT_TOKEN` | Optional. A Meta system-user token with `ads_management` (+ business_management, pages_show_list, pages_read_engagement, pages_manage_ads, leads_retrieval for Build Campaign) — lets the Creative Hub rename ads in Meta and the survey build campaigns. Unset = those buttons explain what is missing |
| `META_ACCESS_TOKEN` | Creative & Copy Hub previews (all client accounts) and the Meta B2B report (`meta-b2b-report`) — the long-lived token the Make spend scenarios use. Optional `META_REPORT_CAMPAIGNS`, `META_KEPT_DEMO_EVENT` (legacy `META_KEPT_INTRO_EVENT` still works) |

Never commit `.env*` — they're gitignored. Production values live in Railway.

---

## Key files

| Task | File |
|------|------|
| First-run admin setup | `src/app/setup/page.tsx` (visit `/setup`) |
| Auth / route bypass list | `src/middleware.ts` |
| Webhook ingestion | `src/app/api/webhooks/route.ts` |
| Metrics calculation | `src/lib/metrics.ts` |
| Dashboard UI (nav + all views) | `src/components/DashboardView.tsx` |
| Database schema | `supabase/schema.sql` (+ `supabase/migrations/`) |
| Creative & Copy Hub (library, timeline, detail drawer) | `src/components/CreativeHub.tsx`, `src/lib/creative-hub.ts`, `src/lib/creative-key.ts` |
| Creative & Copy Hub — Copy sets | `src/components/CopyHub.tsx`, `src/app/api/creative-hub/copy/` |
| New client survey (questions, the client link, what a submission does) | `src/components/ClientSurvey.tsx`, `src/components/PublicSurvey.tsx`, `src/lib/survey-links.ts`, `src/lib/client-survey.ts`, `src/lib/client-survey-server.ts` |
| Card vault (locked card storage, vault password) | `src/lib/vault-crypto.ts` (browser), `src/lib/card-vault.ts` (server), `src/lib/card-format.ts`, `src/components/CardVault.tsx`, `src/app/api/card-vault/` |
| Phone Numbers (number health, rotation) | `src/components/PhoneNumbers.tsx`, `src/lib/phone-health.ts` (rules), `src/lib/phone-numbers.ts` (GHL + database), `src/app/api/phone-numbers/` |
| Per-user feature access | `src/lib/feature-access.ts` (+ `src/middleware.ts`, Settings > Users) |
| Health Tracker (log, diet plan, gym split, Whoop tab) | `src/components/HealthTracker.tsx`, `src/lib/health-tracker.ts` |
| Whoop OAuth, token refresh, day assembly | `src/lib/whoop.ts`, `src/app/api/whoop/` |
| Profit and Loss (month sheet, overview, clients, client details) | `src/components/ProfitLoss.tsx`, `src/app/api/profit-loss/` |
| Client Billing (charge / credit appointments, Stripe) | `src/components/ClientBilling.tsx`, `src/app/api/billing/`, `src/lib/billing.ts`, `src/lib/stripe.ts` |
| Funnels (versions, editor, stats) | `src/components/Funnels.tsx`, `src/lib/funnels.ts`, `src/lib/funnel-content.ts`, `src/app/api/funnels/`, `src/app/api/webhooks/funnel/` |
| Calendar (a panel inside the Task Board) + iCal parsing | `src/components/CalendarView.tsx`, `src/lib/ics.ts` |
| Env switching | `scripts/switch-env.js` |
| First-time setup skill | `.claude/commands/start.md` (`/start`) |
