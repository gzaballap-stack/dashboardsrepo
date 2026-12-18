## 2026-12-18 — Client Billing: the Billed and Paid boxes open, client by client

Owner: wanted to click the revenue box and see where it comes from per client,
and asked why Facebook Ads + SMS add up to less than Paid.

- **Billed** and **Paid** (all-clients page) are buttons ("By client"). They
  open **Where the Money Comes From**: per client — Appointments Billed, Credits
  Bought, Other Charges, Billed, Paid, Not Paid Yet, On Source Cards — with a
  total row. A row opens the client.
- Under it, **why the source cards differ**: Billed counts *charges made* in
  the period; the cards count *appointments booked* in it, billed or paid with
  credit, at their price. Credits bought are in Billed the day they are paid
  and on the cards only as bookings use them; other charges are never on the
  cards; a no-source appointment is on neither.
- The list API gives each client `from_appointments` / `from_credits` /
  `from_other` (a charge with appointments; a charge with none whose
  description starts "Prepaid"; the rest) and `on_sources` / `no_source`.
  No database change.
- Checked: types, lint, build. Not run locally (local is V2, needs a sign-in);
  looked at on V1 after going live.

## 2026-12-18 — Client survey: one link for the whole team

Owner: "one link … send it to my employees, and they can go to that link each
time they need to onboard a client." And no Welcome Aboard page.

- The button on Submitted Surveys is **Submit New Survey**. It copies the same
  link every time — made once, kept in `app_settings` (`survey_shared_link`:
  token + who made it). It never expires and is never used up.
- Each survey sent through it gets a `survey_links` row of its own (made at
  send time), so everything after — result notes, held terms, the card step —
  works exactly as with a per-client link. The page uses that row's token for
  the card (`submit` returns it).
- Older per-client links still work, once.
- The page opens straight on "What We Are Setting Up".
- Same rules: sent by someone not signed in, the terms wait for Save Answers.
- Anyone holding the link can create clients. To cut it off, delete the
  `survey_shared_link` row in `app_settings`; the next press makes a new link.

## 2026-12-18 — Client Billing: Take Away Credits

Owner: Super Floor Store And Remodeling had two credits too many; take them
away so they hold none, and leave today's last booking not paid with credit.
Their credits were all given in batches (prepaid 5, 5, 3, 7), so removing a
batch would have un-paid a week of bookings. There was no way to take away two.

- **Take Away Credits** (client page > Credits): a count, then a confirm line
  in the page (no browser pop-up). Writes a **negative row** in
  `billing_credits` worth count x their price (`remove_credits`). No database
  change: `amount` never had a "more than zero" rule.
- Taking away more than they hold un-pays their most recent bookings paid with
  credit (back to Not Tracked), and says so before it does. Only with `uncover`.
- Credit taken away counts as used when working out which bookings a credit
  pays for (`coverWithCredit`), or the next booking would still be paid with it.
- Credits tab: "Credit taken away" line with **Undo** (`delete_credit`), and a
  "Taken away" total beside Issued / Used.
- Checked: types, lint, build. No simulated run.

## 2026-12-17 — Client survey: one Create New Survey button, no page one first

Owner: picking the service and price in the dashboard and then "Create Client
Link" was a weird process. Wanted one button on Submitted Surveys that makes a
survey, to fill in himself or send to someone else.

- **Create New Survey** (Submitted Surveys) makes an empty link and copies it to
  the clipboard ("Link Copied"); nothing is added to the page. The list of links
  not filled in yet was taken off the same day (owner did not want it; the
  `link_list` / `link_delete` actions still exist). The **New Client Survey** page is gone from the menu
  (old addresses open Submitted Surveys).
- The terms (service, price, billing, prepaid, cash) are now the survey's own
  first page, for whoever fills it in: 8 pages. Service and billing needed.
- **Who sent it decides what reaches Client Billing.** Signed in with Client
  Surveys access → submitted as that person, as before. Anyone else → client,
  roster, Stripe customer, setup all happen, but price / billing / prepaid /
  cash stay on the survey with a "Needs a Look" note (`TERMS_HELD`) until one of
  us presses Save Answers, which applies them. Otherwise anyone with a link
  could give themselves free credits.
- Links made before this still carry their terms (`survey_links.setup`), skip
  that page, and submit exactly as they did. No database change.
- Checked with a fake database (signed in, signed in without access, not signed
  in, owner saves afterwards, sent twice, old link, no service) and on screen
  with made-up data. Not submitted on V1 — it would create a real client.

## 2026-12-13 — Weekly clients list: only appointments that have happened

Owner, with a screenshot taken on a Sunday: USA Windows And Doors' weekly list
showed Daphene Adams, "For Dec 17", beside three untracked ones from the week
before. "The weekly tab should be untracked appointments for that week, not
future weeks."

- **Cause**: the list took everything in the current week (Sunday → Saturday).
  On a Sunday the "current week" is the one just starting, so an appointment
  four days ahead counted as "this week". My first guess — that her booking had
  arrived with no time and fell back to the booked day — was **wrong**; the
  card said "For Dec 17, 6:00 PM".
- **Fix** (`inSpan` in `ClientBilling.tsx`): a weekly client's appointment is
  listed only once **its day has come** (`whenDay <= today`). Still: this
  week's so far, plus any earlier one not tracked yet. A later one appears on
  its own day. The count in the panel's sub-line reads "so far this week".
- **Confirmed by that screenshot, for the first time**: GHL **is** sending
  appointment times — every card on it reads "For <date>, <time>" (2026-11-14's
  open question).
- Not looked at on screen after the change; reading V1 from the session is
  still refused.

## 2026-12-10 — Numbers rotated (Renown Baths, Luxury Renovations, SAS); advanced settings audited

Owner's yes for the purchases and deletions, given in chat. Done in his Chrome
per `PHONE-NUMBER-CYCLING.md`.

| Client | New number (in use) | Kept as `1.` | Deleted |
|---|---|---|---|
| Renown Baths (SMS-only) | +1 747-210-0018 `Renown Baths` | — | +1 747-832-2869 |
| Luxury Renovations | +1 423-873-7850 `2.` | +1 423-216-4002 | +1 423-205-6745 |
| SAS Home Solutions | +1 502-864-8915 `2.` | +1 502-660-8794 | +1 502-385-3860 |
| Super Floor Store | (unchanged, +1 936-243-5341 `2.`) | — | +1 936-251-4143 |

- The three numbers quoted to the owner were gone at purchase time; the next
  one in the same area code was bought, as agreed. $1.15 a month each.
- Super Floor Store's `1.` went on the owner's rule "delete the `1.` for anyone
  whose `2.` has been in use over 8 days and is not being rotated" — it was the
  only one that fit. It now has one number.
- Workflows switched to the new numbers (8): Appointment Confirmed + No
  Response for all three, New Lead for Luxury and SAS. Still Published.
- **Advanced settings audit, all 15 numbers:** every one had Call Recording on
  with the recording message off. Whisper Message was missing on two — Luxury
  Renovations' then-current number (+1 423-216-4002) and Everyday Bath And
  Kitchen (+1 848-279-9316); both set to `{{contact.client_name}}` and
  re-opened to confirm. The three new numbers got theirs (SAS copies its old
  `{{contact.name}} from {{contact.client_name}}`) and were re-opened too.
- Phone System: 14 numbers. The Phone Numbers page picked it all up on the
  next sync; the four deleted numbers stay on record as retired.

## 2026-12-10 — Phone Numbers page (Clients): number health and when to rotate; a pickup is 45 s+

Owner: a page under Clients that tracks every client's phone number(s), each
number's pickup rate, and which are under KPI and need changing. Facebook Ads
and Both clients keep two numbers (the one in use + the previous one, kept so
leads it already texted can still reply); SMS-only clients have one. And a
pickup is now a call of **45 seconds or more**, not 40.

- **Where the data comes from: GoHighLevel, not `events`.** A dial event never
  said which of our numbers placed the call. The "Ultimate" sub-account
  (`WdWjvYixD0zSLmXFUMUb`, the existing `GHL_API_KEY`) answers both halves:
  `GET /phone-system/numbers/location/<id>` (number, friendly name, date
  bought) and `GET /conversations/messages/export?channel=Call` (every call:
  direction, from, to, status, `meta.call.duration`; 500 a page, newest first,
  `nextCursor`). Nothing is typed in by hand.
- **Tables** (`migrations/add_phone_numbers.sql`, `scripts/migrate-phone-numbers.mjs`;
  V1 2026-12-10, **not V2**): `phone_numbers` (one per number; `gone_at` once it
  leaves the phone system) and `phone_calls` (one per call — **only our own
  number is stored, never the lead's**), plus `phone_number_stats(p_min_seconds)`,
  one row per number: outbound calls and pickups over 7 / 30 days and all time,
  inbound, and 21 days day by day. Server-only like the rest.
- **First fill 2026-12-10:** 18 numbers, 14,691 calls (back to February 2025), 184 s.
  After that a sync reads newest-first and stops a day past the newest call it
  already has (a call's length is only final once it ends).
- **Kept fresh three ways:** the scheduled spend sync calls it (3× a day), the
  page refreshes itself when its data is over 30 minutes old, and the Refresh
  button. `POST /api/cron/sync-phones` (admin secret; `{ full: true }` refills
  everything) is there for a refill.
- **Rules** (`src/lib/phone-health.ts`, pure): which number is in use = the
  highest numbered name (`2.` over `1.`), else the newest; the rest are
  "previous" and are not judged. A number in use is judged on the **last 7
  days** when it placed 30+ calls, else the **last 30**, else "Too Few Calls".
  Under the KPI = **Rotate**. A number is tied to a roster client by its
  friendly name (`1. Greystone Design` → Greystone Design + Build; same forgiving
  match the ad-account link uses); one that names nobody is listed as not tied
  to a client (today: `Israel Flores`, a past client — still paid for monthly).
- **KPI:** the owner did not name a number. It starts at **10%**
  (`DEFAULT_PICKUP_KPI`) and an admin changes it on the page
  (`app_settings.phone_pickup_kpi`). On day one at 10%: Renown Baths (4.9%) and
  Luxury Renovations (9.8%) read Rotate; fleet rate over 7 days 14.0%.
- **Permission:** new `phone_numbers` (Clients group). Admins and unrestricted
  accounts see it; a restricted account needs it ticked in Settings > Users.
- **Rotation dates** come from when each number was bought. An SMS-only client's
  old number is deleted when it is cycled, so rotations before today are not on
  record for them ("No rotation on record"); from now on a deleted number stays
  in `phone_numbers` with `gone_at`.
- **Pickup = 45 s+ everywhere.** `ghl-direct.ts` stamps `is_pickup` at
  `PICKUP_SECONDS` (45) as dials arrive; labels read "Pickups (45s+)". Past
  dials were brought into line on V1 the same day: 181 calls of 40–44 s no
  longer count (all-time pickups 901 → 720). Reversible — the call lengths are
  kept. `is_conversation` (120 s+) is unchanged.
- **Not done here:** rotating a number is still the chat playbook
  (`PHONE-NUMBER-CYCLING.md`) — the page says which, not how. The "Ready"
  numbers the SMS blasts go out from (Gonzalo Zaballa sub-account) are a
  different system and are not on this page.
- Side note: the same GHL export carries a recording link for each call
  (`attachments`, a Twilio URL). Call recordings are parked (CLAUDE.md); this is
  the "new information" that note asks for, untested.

## 2026-12-09 — Card vault: eye in the password box; failed openings logged as failed

Owner: the Show button both showed and submitted; and the log said "Opened" for
wrong-password attempts too (it logged when the locked card was handed out —
the server cannot know whether the password was right).

- Every vault password box has an eye inside it (show / hide what was typed);
  the open-card button is now **Submit**.
- Opening is logged as `attempted` when the locked card is handed out; the
  browser then reports (`action: 'opened'`, `log_id`, `ok`) and the entry
  becomes `revealed` (Opened) or `failed` (Failed attempt, red). Never
  reported → stays "Tried to open (result unknown)", amber — so skipping the
  report cannot hide an opening. Only the same user's own entry, once, within
  the hour. The hourly limit counts all three.
- The card's history is shown as three separate lists — **Opened By**, **Failed
  Attempts** (wrong password; "result unknown"; "not an admin" = Refused), and
  Saved / Replaced / Deleted — each fetched apart (12 each) so one never crowds
  out another.
- Needs `migrations/card_vault_log_attempts.sql` (wider action check): **run on
  V1 2026-12-09**. Not on V2 (token can't reach it) — there the insert of
  `attempted` fails and it logs `revealed` as before.

## 2026-12-09 — Card vault: a roster client's card also goes on their Stripe customer

Owner: adding a card to the vault (and the client's survey link) should put it
on the client's Stripe customer too.

- The browser that locks the card for the vault also hands it **straight to
  Stripe** with the publishable key (`src/lib/stripe-browser.ts`, POST
  /v1/payment_methods — Stripe accepts raw cards from the browser on this
  account; checked with a test number in live mode, which it refused only as a
  test card). Only Stripe's `pm_…` id is sent to our server; the vault is
  unchanged and the server still never sees a card.
- After the vault save succeeds: `addVaultCardToStripe` (client-survey-server)
  finds or makes the Stripe customer (`ensureStripeCustomer`), then
  `saveCardOnCustomer` (stripe.ts) confirms a SetupIntent (bank check, no
  charge, off-session use). It becomes the customer's default card **only if
  they have none**. Bank wants 3-D Secure → cancelled, "send the card link".
- Roster clients only (not past clients). Never blocks the vault save: the
  dashboard shows the Stripe outcome under the card; the client is told nothing.
- Vault and Stripe are not linked afterwards: deleting or replacing a vault
  card does not remove it from Stripe.
- `STRIPE_PUBLISHABLE_KEY` on **V1 Railway only**; given to the browser only
  when the secret key is set and the same mode. V2 has neither → nothing sent.
- Not run with a real card (no test keys here); request shapes checked against
  Stripe with fake ids.

## 2026-11-24 — Client Billing: one Give Credits (the charge window), the old one removed

Owner, the day after Charge Appointments shipped: the old Give Credits was the
same thing as Charge Appointments with "already paid" picked, so keep one.

- **Give Credits** (client page, and each client's row in Today) now opens the
  charge window in its credits form: how many, at their price, then **charge
  their card / email an invoice / already paid for these — just record it**.
  Credits are given once it is paid (2026-11-23 entry: `prepaid_count`,
  `grantPrepaid`). "Charge Appointments" is gone as a name.
- **Removed from the screen:** the old Give Credits window (`IssueCreditsModal`),
  which gave credits with no charge and an optional "also record the payment"
  tick. The `issue_credits` API action is still there, unused by the screen.
- **What that drops:** credits for nothing with no payment on record. For a
  free or goodwill credit use **Add Credit** in the client's credit ledger (a
  dollar amount) — "already paid" here always records the money as received.
- Only `ClientBilling.tsx` changed. Committed from a clean copy because another
  session had unfinished edits in the same file (credit reasons); those were
  left in the working tree, uncommitted.

## 2026-11-24 — Client Billing: crediting a billed appointment asks No-Show or Cancelled

Owner (dictated, so partly a reading): "when you [credit] an appointment that's
been billed, I want the same thing as when you click Not Billed, where the
options are No Show or Cancelled — it lets us track whether someone actually
showed up."

- **Read as**: **Credit It** on a billed appointment. The dialog's free-text
  "Reason (optional)" is replaced by the question, and the answer is the
  button: **No-Show** or **Cancelled** (no Card Declined — it was billed, the
  card worked). The other reading — keep it billed but mark it a no-show — was
  **not** built; if that is what he meant, it is a different change (a billed
  appointment that counts as a no-show while the money stays).
- Stored in the same column Not Billed uses, `billing_appointments.not_billed_reason`
  (`CREDIT_REASONS` in `lib/billing-outcome.ts`); the credit's reason in words
  is set to match, so the Credits tab shows it. The card reads "Credit Given ·
  $200 · No-Show". Undo Credit clears it. No schema change.
- **Dashboard counts do not move**: a credited appointment was already a
  no-show (`billedOutcome`), whichever of the two is picked. What is new is
  that the reason is on record.
- Not changed: **Credit** on an appointment not tracked yet (the backlog case)
  still asks nothing; the bulk "Credit N" neither.
- Tested on a simulated database (3 scenarios). Not looked at on screen.

## 2026-11-23 — New Client Survey page one: daily or weekly billing

Owner: set the billing cycle when making the client link. Page one now has
**Billing: Daily / Weekly** (`billing_cycle` in `client-survey.ts`); a link
can't be made without it. On submit it is written to
`billing_clients.billing_cycle` as its own write (a database without the column
only gets a warning; the price is still saved). Links made before this have no
answer and leave Client Billing as it is (daily). The link summary and the
waiting-links list show "billed daily / weekly".

## 2026-11-23 — Client Billing: charge for a number of appointments up front

Owner: next to "charge a specific amount", charge a specific **number of
appointments** — and those appointments are credited to the client.

- **Charge Appointments** (client page, beside Give Credits and Charge Another
  Amount): how many, at their price per appointment (fixed once they have one;
  typed here it becomes their price). Card now, emailed invoice, or already
  paid — the same window and the same "are you sure" as any other charge.
  Credit they already hold is never spent on it.
- **The credits follow the money.** The charge carries `prepaid_count`; the
  moment it becomes **paid** it turns into a credit worth what was charged
  (`grantPrepaid`, called from `setCharge`, the one place every charge becomes
  paid: recorded by hand, card accepted, or an emailed invoice found paid when
  the client is next opened). Card declined or invoice unpaid → no credits.
  From then on it is the existing credit machinery: their next bookings are
  "Paid With Credit", a bad one gives its credit back.
- **Never twice:** `billing_credits.charge_id` (unique where set) ties the
  credit to its charge. Checked on V1 with a test that undid itself.
- **Undo:** a prepaid charge recorded by hand can be undone from Charges while
  none of its credits is used; the credit goes with it. One paid through
  Stripe is refunded in Stripe, as before (then delete the credit by hand).
- Database (V1, 2026-11-23; `add_client_billing.sql` + `schema.sql`; not V2):
  `billing_charges.prepaid_count`, `billing_credits.charge_id`. Without them
  the button answers "needs a one-off database update".
- **Give Credits is unchanged** — it gives credits without charging (optionally
  recording a payment made elsewhere). This is the one that takes the money.
- Not clicked through signed in (no session here): typecheck, lint and the
  database rule only. The first real one is the test — start with "Already
  Paid" or a small count.

## 2026-11-23 — SMS view: shows and no-shows come from Client Billing; "Not Billed" asks why

Owner: the SMS view has Cost per Show, Show Rate, Shows and No Shows, but
clients never report an outcome, so all four were empty. His rule: **a show is
any appointment that is billed, a no-show any that is not** — decided where the
appointment is already handled, in Client Billing.

- **Not Billed now asks why** (card, the "Return the Credit" button on a
  paid-with-credit card, and the bulk "Not Billed N" bar): **Cancelled**,
  **No-Show**, **Card Declined**. Stored in `billing_appointments.not_billed_reason`
  (new column, check-constrained; V1 2026-11-23, in `add_client_billing.sql` +
  `schema.sql`; **not on V2** — there the choice is asked but not kept). The
  card reads "Not Billed · No-Show" and says which way it counts. To change the
  reason: Undo, then Not Billed again.
- **The rule** (`src/lib/billing-outcome.ts`, pure, shared by screen and API):
  billed or paid with credit → show · not billed as cancelled / no-show, or an
  older row with no reason → no-show · not billed as **card declined → show**
  (the appointment happened) · **credit given → no-show** (my reading: a bad
  appointment the client got its price back for; say if it should not count) ·
  not tracked → neither, it stays in Appts To Take Place.
- **`api/metrics`, `channel=sms`, real clients only:** shows, no-shows, show
  rate, CPS and Appts To Take Place are worked out from the billing rows of the
  SMS bookings in the period (by booking date, like every other tile). Tomsi
  Media's own SMS Dashboard (internal client) is untouched — it has real shows.
  Without billing tables the numbers stay as they were. The response carries
  `shows_from: 'billing'`.
- **Not changed:** the Facebook Ads side of the Clients dashboard (same empty
  Shows / No Shows — same rule could apply, owner asked for SMS), Campaign
  Overview, Goal Tracker, the public report.
- V1, November so far, SMS: 40 bookings → **30 shows, 5 no-shows** (4 not
  billed + 1 credit given), 5 not tracked yet → show rate 85.7%.

## 2026-11-23 — Survey: miles or a pasted zip list; onboarding playbook; USA Windows email

- **Survey service area:** the miles question stays the default; a "Use a list
  of zip codes instead" link swaps it for a box to paste zip codes (any
  separator; `parseZips` in `client-survey.ts`, answer `area_mode = zips`,
  `zip_codes`). The Facebook Setup zip list and Build Campaign then use that
  list as-is (no radius). Commit a0f4548.
- **`ONBOARDING.md`** (repo root): the full onboarding playbook — SMS,
  Facebook, both — written to be handed to another AI or a new chat with no
  context. `/onboard` keeps the per-run on-screen details and points to it.
- **USA Windows And Doors:** an `Email Notification` step (Internal
  notification → Email to leads@usawindowsanddoors.com, lead details) added
  after the last step of all 12 branches of their Send Message To Contractor
  (2 Numbers) workflow, alongside the text alerts. Published workflow, saved.

## 2026-11-23 — Build Campaign (Facebook) from the Submitted Survey

Owner asked for a one-click first campaign. In the **Facebook Setup** box on a
Facebook client's Submitted Survey: **Build Campaign** → page, daily budget
(survey ad spend), form thank-you link, creatives ticked from the B2C Creative
Hub → **Preview** (names + anything missing) → **Build (Paused)**. Admins only.
`src/lib/campaign-builder.ts`, `/api/campaign-builder`, `CampaignBuilder.tsx`.

- Copies how the owner's campaigns are built (read off Super Floor Store's and
  Luxury Renovations' live ones): campaign "Tomsi Media | Qualified Estimates |
  MM/DD/YY", OUTCOME_LEADS, campaign daily budget, lowest cost; ad set "<City>
  <N> Miles (Radius) | Feeds, Stories, Reels", LEAD_GENERATION / ON_AD, page as
  promoted object, ages 25–65 with Advantage+ audience, FB + IG feed / story /
  reels / profile feed, 1-day click. **Radius** around the survey's zip centre
  (owner's choice), the survey's zip list when over 50 miles or "specific zip
  codes". Ads: each picked creative's image / video copied into the client's ad
  account, the client's **current copy pack** as flexible texts, Learn More →
  the form; named like the source ad so the hub pools them.
- **Form:** a copy of a standard instant form (default Super Floor Store's form
  1754800585608166 on page 1386164391238217; override in `app_settings`
  key `campaign_builder` {form_id, page_id, client_name}) with that client's
  name swapped for the new one and the thank-you link set to
  `https://<companyname>.remodelwithexperts.com` (editable).
- Everything **PAUSED**. Stops at the first failing step and says what was made;
  one bad creative does not stop the other ads. Last build kept in
  `app_settings` `campaign_build:<client_id>` and shown in the box.
- **Form, as actually made for Star Construction (2026-11-23, form 28978983605063955):**
  Super Floor Store's form has no intro card or thank-you screen — just 10
  questions (90-minute-travel-time-of-<city>, service, timing, description,
  email, name, phone, street, city, zip), headline "We Will Use this
  Information To Contact You", Facebook's privacy page with "Visit <client>'s
  Privacy Policy.", and after submitting → `<funnel>/bookingpage`. Named
  "M / D / YY | Tomsi Media | Full". The builder copies exactly that.
- **Limit:** Build Campaign's copied form has the questions but **no
  conditional logic or end pages** — Meta's API can't read or write them. Star's
  real form (with logic) was built by hand in Business Suite; see
  `.claude/commands/meta-ads.md`. Until the builder is changed, fix the form by
  hand after a build, or pick an existing form.
- **Token in place 2026-11-23:** `META_MANAGEMENT_TOKEN` in `.env.local` and
  V1 Railway (not V2), system user Make Integration, all 13 permissions,
  **expires 2027-01-22** — regenerate before then. Pages must be assigned to
  Make Integration in Business Settings (the API call to assign them was
  blocked here; the owner did it by hand).
- **Needs `META_MANAGEMENT_TOKEN`** (V1 Railway): a system-user token with
  ads_management, business_management, pages_show_list, pages_read_engagement,
  pages_manage_ads, leads_retrieval, and the system user assigned to the
  client's page + ad account. `META_ACCESS_TOKEN` is read-only (ads_read,
  read_insights — checked 2026-11-23) and cannot. Untested against Meta until
  that token exists: first real build should be watched.

## 2026-11-23 — Survey makes the client's Facebook setup: zip codes + copy pack

Owner: after the survey is submitted, the client's zip codes and (Facebook
clients) their copy should already exist, ready to copy and paste.

- **Where:** Clients > Submitted Surveys > the client — a **Facebook Setup** box
  above the answers: the zip codes (Copy All) and the copy pack (a Copy button
  per text). **Make Again** redoes both from the latest answers (asks first if a
  pack exists: it refills the pack from the template, losing edits).
- **When:** on every survey submit (`client-survey-server.ts` step 7 →
  `src/lib/client-setup.ts` `makeSetup`), only what is missing or changed;
  25 s cap, never fails the submission (warnings instead).
- **Zip codes** (`client_surveys.audience`): every zip touching the circle of
  `miles_out` miles (first number in the answer, capped at 200) around the
  company `postal_code`, from Census TIGERweb (`census.ts`, `strict` so a failed
  page never saves a half list). "Specific zip codes" or no number → empty list
  with a note to add them by hand (owner's choice). All clients, any service.
- **Copy pack:** Facebook clients only (survey service or roster service is
  Facebook Ads / both). A copy of the **active template** — a B2C copy set with
  `is_template` + `active` — saved as the client's own set
  (`creative_hub_copy_sets.client_id`, label "Client Pack"), blanks filled in
  (`src/lib/client-copy.ts`): `{company} {first_name} {city} {state}
  {bath_price} {kitchen_price}`. Prices are read from the survey's free-text
  starting prices (partial jobs skipped) and written the way the ads do: just
  under the next thousand (15k → $14997, 8.5k → $8997); one missing falls back
  to the other; a blank with no answer stays visible and is listed as a warning.
- **Template:** made automatically the first time ("New Client Pack") from the
  client ads running in Nov 2026 — price shock, branded bathroom / kitchen,
  "{city} Homeowners…", us vs them. Edited on Creative Hub > B2C > Copy; the
  editor's **Active template** tick moves the one active template.
- Tables: migration `add_client_setup_pack.sql` (`node scripts/migrate-client-setup-pack.mjs`),
  **applied to V1 only** (the token cannot reach V2). On V2 the box shows "Not
  made yet" and Make Again returns the database-update warning; nothing else changes.
- Made for Star Construction And Renovation on 2026-11-23 (125 zips, 25 mi of 98034).
- **Copy page, B2C: Templates | Clients** switch (Templates by default: sets
  with no client). Clients: pick a client, see their packs (current first);
  **Make Current** picks the pack their survey shows (`active` on a client pack
  = current); **+ New Copy Set** there makes a pack for that client; **Pull
  Packs From Their Ads** (`/api/creative-hub/copy/from-ads`) reads every ad the
  client ran in Meta in full (`src/lib/ad-texts.ts` — the hub cache keeps one
  headline per ad, which is why the template first had 2 headlines, not 3) and
  makes one pack per combination of texts, skipping ones already there. A
  client pack's results count only that client's ads. Make Again refills only
  the template-made pack (label "Client Pack").

## 2026-11-23 — Clients dashboard SMS view showed zeros: the SMS total timed out

Owner: "Everything appears as zero" on the B2C dashboard's SMS side. The data
was fine (blasts and replies arriving all day). Railway's HTTP log showed
`/api/metrics` on the SMS channel answering **500 after ~9 s** two times out of
three — 56 bytes, i.e. "canceling statement due to statement timeout". The page
shows an error answer as zeros.

- **Cause:** `sms_sends` holds a row per text — 86,000 rows, **139 MB** because
  each row keeps its raw payload. Adding up a month meant scanning all of it:
  ~6 s on V1 even fully cached, against the database's 8 s limit. `api/metrics`
  also downloaded every row (70,000 this month) to add them up itself — the
  thing the 2026-11-12 note said it "could" stop doing.
- **Fix 1 (V1 database, 2026-11-23):** index `sms_sends_date_totals_idx`
  `(sent_date, client_id) include (messages)`, built CONCURRENTLY, then
  `vacuum (analyze)`. `sms_totals` for the month went **5.9 s → 0.28 s** (index
  only). Client Billing's SMS cost read is the same function, so it sped up too.
  In `migrations/add_sms_totals.sql` + `schema.sql`; **not run on V2** (small
  demo table, no need).
- **Fix 2:** `api/metrics` (`channel=sms`) asks `sms_totals` for the totals and
  leaves out internal / non-live clients itself; without the function it still
  reads the rows as before.
- Still true: the table grows ~9,000 rows (≈15 MB) a day because of `raw`. If
  the database ever gets tight on space, dropping `raw` on old rows is the
  lever — not needed for speed any more.

## 2026-11-21 — Johnny's payout: clock starts at first blast OR first ad spend

Owner: SAS Home Solutions started on ads before their first text. The 30-day
window now starts on the earlier of the client's first SMS blast (`sms_sends`)
and first day of ad spend (`ad_spend`, amount > 0), shown as "First Blast" /
"First Ad Spend"; a start set by hand still wins, and "Use First Blast / Ads"
puts it back to automatic. SAS's hand-set start (10-27) was cleared on V1 so it
follows ads (10-28). `computeRow(..., firstAds)` in `src/lib/sms-payout.ts`.

## 2026-11-20 — Onboarding board removed; New Client Survey is a client link, page by page

Owner: no VAs any more (AI does the setup), so the Notion-style checklist board
is gone from the menu. Clients now has **New Client Survey** and **Submitted Surveys**.

- **New Client Survey** = page one only, filled in by us: service, price per
  appointment, prepaid appointments, cash collected → **Create Client Link**.
  Saved in `survey_links` (token, `setup`, `created_by`), 30-day expiry, used once.
- The client opens `/survey/<token>` **without signing in** (public, bypassed in
  middleware with `/api/survey`) and fills in the rest one page at a time:
  Contact, Business, Address, Appointments, Services They Want Sent (+ Card on
  File underneath), Financing, The Business in Numbers. Page one is taken from
  the link on submit, never from the browser — a client cannot change their price.
- Submit runs the same `submitSurvey` as before, **as the person who made the
  link** (their billing access decides the prepaid credits). It no longer opens
  onboarding cards. Result (done / warnings) kept on the link and shown on the
  survey in Submitted Surveys as "Needs a Look".
- Card from the link: locked in the client's browser with the vault public key,
  tied to the new client id, sent within 2 hours of submitting, **once**, always a
  new slot (never replaces or reads). Same two locks as every other card.
- **Submitted Surveys**: links waiting for the client (copy / delete), every survey
  (open → card vault, Stripe card link by client, correct the answers).
- Questions: "how many appointments per week" dropped; explanations dropped;
  Ad spend only asked for Facebook Ads / Both; section titles in Title Case.
- Permission: still the `onboarding` feature id, now labelled "Client Surveys".
- The board's tables, the GHL onboarding webhook and the card API are left in
  place (unused by the menu). V2 does not have `survey_links` (token can't reach V2).
- Not tested end to end: the final Submit on a real link (it creates a real
  client on V1; blocked in the session). Everything up to Submit was checked.

## 2026-11-20 — Card vault: past clients can have cards too

Owner (asking why Alexi Moncada / Redwood Renovation had no Card on File box):
"I don't want to add them to the roster, but I still want to be able to have
their card information stored." Past clients' surveys were read-only with no
card, because cards were stored per roster client.

- **`card_vault_past`** — a past client's cards, keyed by the id of their saved
  survey (`past_client_surveys.id`) + slot, up to 5. A separate table on
  purpose: the roster clients' `card_vault` (and its key) was not altered.
  Server-only like the rest (row security on, no policy, browser roles revoked).
  `card_vault_log` gained `past_id` so a past client has their own history.
  Run on V1 2026-11-20 (the new block of `migrations/add_onboarding.sql` only).
- **Nothing about the locks changed.** Same browser lock, same vault password,
  same server key, same admin-only opening, same 20-an-hour limit, same log. A
  past client's card is locked to `past:<survey id>` (browser and server both),
  a roster client's to the client id as before — so neither can be read back
  under the other's name.
- `/api/card-vault` takes `past_id` in place of `client_id`; `CardVaultPanel`
  takes `pastId`. The box shows above a past client's survey in Submitted
  Surveys. Their survey stays read-only and they stay off the roster.
- **If a past client is ever moved onto the roster**, their cards do not follow
  by themselves (the lock names the survey, and the server cannot re-lock a
  card): an admin opens each and saves it again on the client. Deleting a past
  client's survey deletes their cards with it.

## 2026-11-20 — Card vault: several cards per client; billing zip no longer asked

- **A client can have up to 5 cards** (owner: "add a second credit card for a
  specific client"). Each sits in a numbered slot (`card_vault.slot`, key is now
  `client_id + slot`). The Card on File box lists every card with its own Show
  Card / Replace / Delete, and **Add Another Card** under them.
- **The locks did not change.** Same browser lock, same server lock. Slot 1 is
  tied to the client id exactly as before (cards saved before this day open
  unchanged); slots 2+ are tied to `clientId:slot`, so a stored card cannot be
  moved onto another client or slot. `save` takes `slot` (a number = replace,
  `'new'` = one more, left out = the first card); `open` / `delete` take `slot`
  (left out = 1). Fingerprint, vault password, recovery code, the 20-an-hour
  limit and the log are as they were (the log is per client, not per card).
- **Billing zip code removed from the card form** the same day (owner did not
  want it asked). A card saved earlier with a zip still shows it when opened.
- Migration in `migrations/add_onboarding.sql`, run on V1 2026-11-20 in two
  steps (column first, code deployed, then the key change) so saving never broke.

## 2026-11-20 — GHL onboarding-form submissions brought into the dashboard; Submitted Surveys list

- **Where they are in GHL:** Tomsi Media sub-account → Sites → Forms →
  Submissions → form **Remodeling Onboarding Form**. 32 submissions, all 2026
  (none in 2025). The form has four card fields (name on card, number, CVC,
  expiry): they were **left out when reading** and never copied anywhere — a
  card only gets into the dashboard by the owner typing it into Card on File.
- **Imported (V1, 2026-11-20):** the 14 submissions that match a roster client
  (every roster client had one) were saved as that client's survey
  (`client_surveys`, dated as submitted), and blank contact details on the client profile were filled
  (`pnl_clients`, blanks only). Service came from the roster — the GHL form
  never asked. Nothing else was touched: no onboarding cards, no Stripe, no
  billing, no GHL changes. One-off script, not kept in the repo.
- **GHL's "Amount Collected" column is current monthly revenue** (the form's
  question; it reuses that contact field). It was saved as *Current monthly
  revenue* — never as Cash collected, which would have created billing payments.
- **The 5 new signings (14–19 Nov) were added the same day** on the owner's
  word, as roster clients in `setup` (not live) with their answers: Renown
  Baths, American Home Improvement, USA Windows And Doors = **SMS**; Star
  Construction And Renovation, one man and a mower llc = **Facebook Ads**
  (names exactly as on the form). No onboarding cards, Stripe customers or GHL
  changes were made for them.
- **The 13 past clients: answers saved, no roster client** (owner, same day:
  "add all the 13 past clients' information, but don't add them to the
  roster"). They live in their own table, `past_client_surveys` (name +
  answers, nothing else — no client, billing, profile or card), and show in
  Submitted Surveys tagged **Past client**, read-only (`survey_get` with
  `past_id`). To make one a client, fill in a new survey for them.
- **"GHL form (imported)" label removed** (owner did not want it): those
  surveys now have no `submitted_by_name`. The list shows
  **Company — Contact name** (first + last name read out of the answers).
- **Cards were not brought over, and will not be by Claude.** The owner asked
  for the cards to be added too; typing or moving card numbers is something
  Claude does not do, whoever asks. He adds each one himself: Submitted Surveys
  → the client → Card on File → Add Card (the box is there for every saved
  survey since this day; saving needs no vault password).
- **New: Submitted Surveys** on Clients > New Client Survey — a list of every
  saved survey above the blank one; click to read or correct (`survey_list`).
  Until now a saved survey could only be opened from an onboarding card.

## 2026-11-20 — Card vault: recovery code (a forgotten vault password is no longer the end)

Owner found "forget the password and the cards are gone" too much and asked for
a safety net "like email".

- **Not email, and why.** For the dashboard to reset the vault password by
  email, the server would need a way to open the vault's key — and then a
  Railway + Supabase leak opens every card, which is exactly what the vault
  password exists to prevent. Do not build an email / server-side reset.
- **What was built instead: a recovery code.** 160 random bits, written as 32
  letters and digits in groups of four, made **in the browser** when the vault
  password is set and shown **once**. A second copy of the vault's private key
  is locked with it and stored under the server key
  (`card_vault_keys.recovery_*`). The code itself is never sent or stored.
  "Forgot the Password?" (in the Show Card box and in Change Vault Password)
  takes the code and a new password. Setting the password now ends on the code
  screen, in the survey and on the onboarding card alike.
- **Rules.** Admins only. The code is as good as the password — paper or a
  password manager, never an email or a chat; **never ask for it, never print
  or log it**. It keeps working after it has been used. "New Recovery Code"
  (needs the vault password) replaces it; the old one stops working. A reset
  turns fingerprint unlock off for everyone, like any password change. Lose the
  password **and** the code and the cards are still gone for good.
- A vault with no code shows an amber line to admins and a "Make a Recovery
  Code" link. Log actions `recovery_set`, `password_reset`.
- Checked locally end to end (code never leaves the browser, wrong / old codes
  refused, non-admin refused). Columns + log actions in
  `migrations/add_onboarding.sql`, run on V1 2026-11-20. On that day the vault
  password had still not been set on V1 (no cards saved).

## 2026-11-19 — Return by source: revenue is what was billed

Owner: the revenue figure was counting appointments not tracked yet. He wants
revenue to be the billed money only, and the same big green number on both
cards.

- `returnsBySource` (`lib/billing.ts`): **revenue = billed**. Not-tracked
  appointments are still shown on their own line ("not in revenue") but are in
  neither revenue, profit, margin nor the return. So on SMS the profit and the
  return (revenue ÷ SMS cost) drop wherever appointments are still untracked —
  the return read 13x partly on money not billed yet.
- Cards: the big green number is **revenue** on both Facebook Ads and SMS. On
  SMS the return moved to a green line under Profit and Margin. The separate
  "Billed" line is gone (it is the revenue line now).
- **Cost per appointment** on the SMS card is SMS cost ÷ **billed**
  appointments (billed or paid with a credit), no longer ÷ every appointment
  in the period — "that's the only revenue we know we have for sure". It
  rises wherever appointments are untracked, and reads "—" when none is billed.
- **Appointment times (2026-11-14)**: that work went out in `589f4f6` (another
  session's commit swept it in). Whether real bookings now arrive with a time
  was **not checked** — reading V1 from the session was refused on 2026-11-19.
  Tell: a new booking's card in Billing reads "For <date>, <time>" when the
  time arrived, "Booked <date>" when it did not.

## 2026-11-18 — New client survey: appointment capacity

- New question in the survey's **Appointments** section: "How many appointments
  can they take per week?" (`appointment_capacity`, free text). Stored with the
  other answers and shown on the onboarding card; nothing else reads it yet.

## 2026-11-18 — Card vault: fingerprint unlock for Show Card (Touch ID / Face ID)

Owner asked for Touch ID / Face ID instead of typing the vault password each
time. Also decided the same day: **the non-card survey answers stay visible**
to anyone with Onboarding access — no password on them.

- **What it is.** An admin who knows the vault password can turn on
  **Fingerprint Unlock** on their own device (link under any Card on File
  panel). It takes the vault password once; after that **Show Card** asks the
  sensor instead. The vault password keeps working and is still the only way in
  on a device that has not been set up. Saving a card is unchanged (no password).
- **How it stays as strong as before.** The device makes a passkey; a second
  copy of the vault's private key is locked with a secret only that passkey can
  produce (WebAuthn `prf`), in the browser, and stored in
  `card_vault_passkeys` under the server key. The server can open that copy no
  more than the password copy, so a Railway + Supabase leak still opens nothing.
  What changes: a card can now be opened by the vault password **or** by that
  admin's signed-in dashboard plus their unlocked device (a passkey may sync
  through iCloud Keychain / Google Password Manager — the owner's own account).
- **Rules kept.** Admins only; one's own devices only; sensor first, so nothing
  is fetched or logged until it has been touched; a fingerprint opening returns
  only that admin's own copy, never the password copy; same 20-an-hour limit
  and "Opened" log line. **Changing the vault password turns fingerprint unlock
  off for everyone** (`rewrap` deletes every row) — it is turned on again with
  the new password. "Turn Off Fingerprint Unlock" removes that admin's devices.
- **Per address.** A passkey belongs to the address it was made on, so
  app.tomsimedia.com and the old dashboard.tomsimedia.com are set up separately
  (`rp_id` on the row; the panel only offers the ones for the current address).
- **Not tested with a real sensor.** Checked end to end locally against a
  stand-in sensor (on, show, cancel → password box, password change, off,
  non-admin refused). The real Touch ID prompt, and whether the owner's
  browser hands over the `prf` secret, can only be seen by him on V1. A device
  that cannot do it says so and the password still works.
- Table `card_vault_passkeys` + two new log actions (`fingerprint_added`,
  `fingerprint_removed`) in `migrations/add_onboarding.sql`; run on V1
  2026-11-18. Not on V2 (no vault there).

## 2026-11-14 — When an appointment is for; weekly clients go by the day it happens

Owner: until now only the day a lead **booked** was stored, never the day the
appointment is **for**. He wants that stored, and weekly clients' Saturday list
to be the appointments that **happened that week**, not the ones booked that
week ("booked one week, happens the next → shows on next week's").

- **Captured on arrival** (`src/lib/appointment-time.ts`, read in
  `ghl-direct.ts` for `appointment_booked`): GHL's workflow webhook carries
  `calendar.startTime` as a wall-clock time in `calendar.selectedTimezone`, no
  offset. Custom Data `appointment_time` (+ `appointment_timezone`) wins if a
  workflow sends it. Stored as `events.scheduled_at` (the instant, UTC) **and**
  `raw.appointment_local` ("2026-11-20T14:00", the day and time where the
  appointment is) — the local one decides which day/week it is on, so a
  Saturday-evening appointment in the US is not pushed into Sunday by UTC or by
  the timezone the dashboard is read in. `raw.ghl_calendar` keeps what GHL said
  (times, timezone, ids, status — never notes or address) so the reading can be
  checked against real bookings.
  - ⚠️ **The field names come from GHL's documentation and a third-party mirror,
    not from a real payload.** Nothing has been seen arrive yet. After the first
    real booking: `select raw->'ghl_calendar', scheduled_at, raw->>'appointment_local'
    from events where event_type = 'appointment_booked' order by occurred_at desc limit 3`.
    If `ghl_calendar` is empty, GHL is not sending it: add Custom Data
    `appointment_time` = the appointment start time to the booking workflow.
  - No time sent → stored exactly as before (`scheduled_at` null).
  - The 238 bookings already stored have no time and are not backfilled.
- **Moved under the same GHL appointment** (same row): the new time replaces the
  old, `raw._moved_from` / `_moves` remember it, the booked day does not change;
  sent again with no time, the known one is kept. Billing's card says
  "Rescheduled · was <day>". A lead booking again under a new id is unchanged
  (`rescheduled` row), and now "Rescheduled **to** <day>" when it carries a time.
- **Billing shows it**: cards read "For Nov 20, 2:00 PM · booked Nov 13", or
  "Booked Nov 13" when no time is known. The API adds `appointment_day`,
  `appointment_time`, `when_day` (the day it now stands on — its own, or the one
  a reschedule moved it to), `when_fallback_at`, `moved_from_day`.
- **Weekly clients tab** (Track today's appointments): an appointment is listed
  in the week (Sunday → Saturday) **it happens**; one happening next week waits
  until then; one from before still not tracked stays. **No time known → the
  day it was booked stands in**, i.e. the old behaviour, so nothing changes for
  existing bookings. `?view=recent` now also reads weekly clients' appointments
  by `scheduled_at` (start of last week → `until`, the end of this week) —
  whenever they were booked — and brings in the first booking of one that was
  moved into the window. Daily clients, the client page and its period tabs
  still go by the booked day.
- **Reading the time out of `events.raw`** uses `raw->>appointment_local` in the
  REST select. It could not be tried against V1 from the session (blocked), so
  it is **probed once per server start** on one row; if the database refuses
  it, Billing carries on without appointment times instead of failing
  (`probeWhen`, a warning in the logs).
- The 8 old double bookings were relabelled `rescheduled` on V1 today
  (3 Mr Handy Plus, 3 Carpets By Conrad, 1 Greystone, 1 Legacy).
- Tested on a simulated database (5 scenarios: reading GHL's time, storing it,
  moves, the old no-time path, the weekly list) and a made-up-data preview. The
  earlier test files were lost when the app restarted and were not re-run.

## 2026-11-14 — Title Case on buttons, labels and headings; typed names capitalised on screen

Owner's request: capital first letters on buttons, names and headlines.
Choices made with the owner: **every word capitalised, small words (a, an,
the, and, of, to, for, in, on, per, by, vs…) lowercase** ("Add a Client",
"Profit Margin"), and **typed client / expense names capitalised on screen**.

- **Wording**: applied once across `src/components` and `src/app` pages by a
  one-off script — text of buttons, headings, table headers, options,
  labels, tabs, tile / field / nav `label`s, heading-style `title`s on
  Modal / Sheet / Panel / BarChart, and short placeholders. Left alone on
  purpose: sentences and help text, tooltips and aria-labels, "Loading…" /
  "No … yet" messages, units beside numbers ("12 m", "3 d ago"), text inside
  (parentheses), anything already capitalised (SMS, GHL, iPhone). Every
  changed line differs from the old only in letter case. **New wording should
  follow the same style.**
- **Names**: `src/lib/display-name.ts` → `displayName()`; display only, the
  stored name is untouched. Only all-lowercase words change ("dave" →
  "Dave"; "AEGIS (Matt)", "iFood" as typed); short forms like llc / ghl / sms
  come out as LLC / GHL / SMS. Used for client names on the Client Roster,
  Profit and Loss (clients, month lines, suggestions — an edited line saves
  only if its text really changed), Client Billing, Onboarding, CSM, Campaign
  Overview, SMS payout and the client pickers.
- The Tomsi stat-tile catalog is keyed by tile label; those labels were
  already Title Case, so nothing there moved.

## 2026-11-14 — Card vault: the vault password (cards locked in the browser)

Owner asked whether a Railway or Supabase leak would expose the cards. With the
first build (below) a Railway leak would have: Railway held both the encryption
key and the database password. He chose to close that with a **vault password
that only he knows and that is stored nowhere**. This replaces how cards are
locked; the entry below still holds for the decision, where the feature lives,
and who may do what.

- **How it works** (`lib/vault-crypto.ts` in the browser, `lib/card-vault.ts`
  on the server):
  - Setting the vault password makes a public / private key pair *in the
    browser*. The public key goes to the server. The private key is locked with
    the vault password (PBKDF2-SHA256, 600k rounds → AES-GCM) before it leaves
    the browser.
  - **Saving** a card locks it in the browser with the public key (RSA-OAEP
    3072 wrapping a one-off AES-GCM key, bound to the client id). No password —
    a VA can save and still cannot read it back.
  - **Showing** a card: the browser fetches the locked card and the locked
    private key, and the vault password typed there opens them. **The server
    never sees the vault password, the private key, or a readable card** — at
    save or at show.
  - Everything is locked a second time on the server with `CARD_VAULT_KEY`
    before it reaches the database (`card_vault`, `card_vault_keys`), so a
    database copy alone gives nothing to even guess passwords against.
- **What a leak gives:** database only → nothing. Railway (with the database)
  → locked cards and the locked private key; still needs the vault password.
  The owner's Mac → same. Only the vault password opens a card.
- **Forgotten vault password = the stored cards are gone for good.** Nobody can
  recover it, the assistant included. There is no reset button; if it ever
  happens, empty `card_vault` and `card_vault_keys` and he sets a new one.
- **Never ask the owner for the vault password, never have him type it
  anywhere but the dashboard's own prompt, never write it down in a file,
  note or memory.** The assistant cannot open a card and must not try.
- Admin-only: set the password (once), change it (re-locks the same private
  key — saved cards keep working), fetch a card to open (20 an hour at most,
  each logged as "Opened" whether or not the password then worked), delete.
  The dashboard-password prompt and its 5-tries lockout from the first build
  are gone — the vault password replaces them.
- Until the vault password is set nothing can be saved. Admins get **Set Vault
  Password** wherever a card would go — the survey's Card on File section and
  the onboarding card (`VaultSetup`; since 2026-11-18, after the owner found the
  survey only told him to go elsewhere). Everyone else is told it is waiting.
  Saving a card never asks for a password; only opening one does.
- **Schema:** `card_vault_keys` (one row) + two new log actions, in
  `migrations/add_onboarding.sql`; run on V1 2026-11-14.
- **Checked:** local preview on a made-up database with the real locking code —
  set / change the password, VA saves but cannot fetch, right and wrong
  password, a record moved to another client, wrong or missing server key,
  hourly cap, delete, nothing readable anywhere in the stored data; the
  set-password, add, show screens. Production build. Not checked signed in on
  V1 (the owner has to set the password himself).

## 2026-11-14 — Card vault: clients' cards stored encrypted (owner's decision)

**Decision.** The owner wants full card details kept in the dashboard, to add a
client's card to their Facebook ad account. He was told three times that this
is not a certified card store (card rules forbid keeping a security code at
all; a leak is his liability; Stripe may object) and that a password manager
is the better home, and chose to build it anyway. This **supersedes** the
2026-11-12 "card details are deliberately not asked / do not add card fields
back" note. Do not re-argue it; do keep every safeguard below.

- **Where:** a **Card on file** section in the New client survey (optional),
  and on every onboarding card whose client is on the roster (add / replace /
  show / delete). `CardVault.tsx`, `lib/card-vault.ts`, `lib/card-format.ts`,
  `/api/card-vault`.
- **How it is kept** (`lib/card-vault.ts`):
  - AES-256-GCM under **`CARD_VAULT_KEY`** (32 random bytes, base64), which
    lives only in Railway's V1 variables — never in the database, the repo,
    `.env` files in the repo, or chat. A database copy alone is unreadable.
  - Each record is bound to its client id; a row copied to another client
    does not open.
  - Only brand + last four are stored readable (`card_vault`). The card is
    **never** in `client_surveys`, the survey request, logs, or any response
    other than a reveal.
  - **Saving:** anyone with Onboarding access. **Viewing / deleting:** admins
    only; viewing also needs the admin's own password re-entered (checked on a
    throwaway session, `signOut({ scope: 'local' })` — never the global scope,
    which would sign the person out everywhere). 5 wrong passwords = locked
    for 15 minutes. A shown card hides itself after 60 seconds.
  - `card_vault_log`: every save, replace, view, refusal and delete, with who
    and when. Admins see it under "Who has touched this card". It outlives the
    card and the client.
  - No key = off: nothing can be saved or read, the survey shows no card
    boxes. **Never set the key on V2.**
- **Switched on 2026-11-14.** Tables created on V1 and `CARD_VAULT_KEY` set on
  the V1 Railway service by the assistant through the Railway CLI (generated in
  the shell and piped in — never printed). V2 has no key, on purpose. A backup
  copy of the key is in the owner's Mac login Keychain, item "CARD_VAULT_KEY -
  Tomsi dashboard card vault (V1)". The owner asked for updates like these to
  be done for him rather than handed over as commands.
- **Kept until deleted** — the owner asked to store them, so there is no
  auto-delete. Offered; not chosen.
- **If the key is lost or changed, every saved card is unreadable for good.**
  The owner keeps a copy outside Railway. To rotate: `key_version` exists for
  it, but no re-encrypt tool is written yet.
- **The assistant must not** read a stored card, print the key, generate the
  key into chat, or build an export / bulk-reveal. One client at a time, by an
  admin, with a password.
- **Card → Stripe automatically: not possible as things stand** (asked
  2026-11-14). Stripe refuses card numbers typed into another system unless the
  account is approved for "raw card data" access, which needs the card-security
  certification the owner does not have. So the Stripe customer is created with
  name, email and (since today) phone, and the card itself still goes in through
  the Stripe link. If Stripe ever grants that access, the place to send the card
  on is the vault's save. Do not send a card number to Stripe's API without it —
  Stripe rejects it and warns the account.
- The Stripe card link stays as it was — Client Billing can only charge a card
  that is in Stripe, so that step is unchanged (the survey's result screen now
  calls it "Card for billing (Stripe)").
- **Schema:** `card_vault`, `card_vault_log` in `migrations/add_onboarding.sql`
  (browser roles' table rights revoked as well as row security) — same command
  again: `node scripts/migrate-onboarding.mjs v1`.
- **Checked:** local preview on a made-up database with a throwaway key and a
  stand-in password — save (Visa, Amex), bad number / expired / short code
  refused, nothing readable stored, VA cannot view or delete, wrong password,
  lockout (also refuses the right password), moved row and wrong key do not
  open, replace, delete, log kept, key missing = off; survey with a card; show
  / copy / auto-hide on the card; production build. **Not checked:** the real
  password check against Supabase, and nothing signed in on V1.

## 2026-11-14 — Ad spend sets itself up for a new client; Campaign Overview is ads-only

**Why.** SAS Home Solutions went live 2026-10-28 and showed $0 ad spend until
2026-11-11: the spend sync only reads clients with `clients.meta_account_id`,
and the only ways to fill it were a database edit or pasting it on the
Onboarding card. Nobody did. (Fixed by hand on 2026-11-11 — linked
`act_1040858231640825`, backfilled Oct 28 →; the same day the sync stopped
reading only Meta's first page of 25 ads.) Owner: "the setup is done
automatically without having to tell you".

- **`src/lib/ad-account-link.ts`** — `linkAdAccounts()` lists every ad account
  our Meta token can see and matches it to roster clients with no account, by
  name (`nameKey`: lowercase, `&`/`+` → and, drops "ad account", LLC, Inc…;
  same name, or one is the start of the other and ≥ 8 characters; the account's
  business name counts too). It links only a **one-to-one** match and only ever
  fills an **empty** `meta_account_id`; SMS-only, offline and internal clients
  are skipped. Dry-run against V1's 11 linked clients: 9 picked correctly, 0
  wrong, 3 not found by name (those still need pasting on the card).
- **Where it runs:** every scheduled spend sync (`cron/sync-spend`, 3× a day —
  the response lists `auto_linked` / `waiting_for_account`); when the new client
  survey is submitted (Facebook Ads or Both); when "Facebook access received"
  is ticked on a card. It ticks the card's "Ad account ID" step itself.
- **Late links lose nothing:** `missedSpendDays()` — a linked client with no
  stored spend at all gets the days it already spent (from its first event or
  roster date, 30 days at most), on the next scheduled sync. Covers a pasted
  account too.
- **Still by hand:** an account whose name on Facebook does not read like the
  client's (e.g. "Do Your Bath") — paste it on the card. WRH Craft has no
  account visible to our token yet.
- **Campaign Overview** counted every lead and booking of a client, SMS
  included (SAS, November: 29 leads = 9 ads + 20 SMS). It now leaves out
  `ad_platform = sms`, like the Facebook Ads side of the dashboard.

## 2026-11-14 — A reschedule is not a new booking — main dashboard (on arrival)

Owner: the main dashboard must not count a reschedule as a new booking either
("some sort of system that fixes that"). Billing was done on 2026-11-13.

- **What V1 actually holds** (`node scripts/appointment-repeats.mjs v1`, last 90
  days, run by the owner 2026-11-14): 238 `appointment_booked`, **every one with
  an appointment id and a lead**; **no `show` / `no_show` rows at all** for
  clients (so the "outcome row" worry of 2026-11-13 does not occur — that code
  is harmless and stays); 235 leads, **3 of whom booked twice** (2 at Mr Handy
  Plus, 1 at Greystone), each under a new appointment id; **no appointment time
  is ever stored** (`scheduled_at` is null — `ghl-direct.ts` does not send one).
- **The rule, applied as a booking arrives** (`src/lib/reschedule.ts`, called
  from `webhooks/route.ts` for `appointment_booked` only):
  - **Same appointment id** already stored → still one row (as before), but it
    now **keeps the day it was first booked**. Before, the upsert overwrote
    `occurred_at` with "now", so a moved appointment jumped to the day it was
    moved and looked like that day's booking. `raw._rebooked` counts the times.
  - **Same lead** (GHL contact, else last 10 digits of the phone), same client,
    a booking in the **last 60 days**, different id → stored with
    `event_type = 'rescheduled'` and `raw._reschedule_of`. Every metric filters
    on the types it counts, so nothing counts it; it is still on record.
    Beyond 60 days it is a new booking.
  - Best effort: any failure working it out, or a database that refuses the
    type (`events_event_type_check`), and the booking is stored exactly as
    before. Nothing is ever dropped.
- **Where a `rescheduled` row shows**: Raw Data → Appointments, Status
  "Rescheduled"; Client Billing reads it (`APPOINTMENT_TYPES`) and folds it
  into the lead's appointment like any other reschedule ("Rescheduled on
  <day>" — "to" only when a time is known, which today it never is).
- **Database** (`migrations/add_rescheduled_type.sql`,
  `node scripts/migrate-reschedules.mjs v1`): adds `'rescheduled'` to the
  allowed types **by reading the constraint as it stands on that database and
  appending** — it never rewrites the list from the repo. It then lists the
  bookings already stored that the rule would have caught, and changes none.
  `--fix-existing` relabels those (never one Client Billing has dealt with in
  its own right, never Tomsi Media's), stamping `raw._retagged_from` so it can
  be undone; nothing is deleted. **Until it is run the new type is refused and
  second-id reschedules are stored as bookings, as before** — the same-id fix
  works without it.
- **Not done**: the appointment's time is still not sent by GHL, so nothing can
  say *when* it was moved to. Stored phones are matched as `%<10 digits>`, so a
  phone stored with punctuation only matches through the contact id. B2B
  (`webhooks/b2b`) is untouched.
- Tested on a simulated database (6 intake scenarios + the billing ones). The
  SQL has **not been run anywhere** before the owner runs it.

## 2026-11-14 — Funnels: visual editor, AI edits, old-funnel row (phases 2 and 3)

- **Tables are live on V1** (the user ran `migrate-funnels.mjs v1` on 2026-11-14;
  V2 still has none, the page there says "not set up"). Ads were pointed at
  `tomsimedia.com/check-your-market` on 2026-11-13 evening; counting started
  when the tables were created, so the gap's visits were never counted and its
  leads / spend sit under the old-funnel row.
- **Old funnel row** (`legacyStats`, `src/lib/funnels.ts`): the GoHighLevel pages
  as one comparison line = `b2b_events` (ads only) minus everything that
  belongs to a version of the new funnel, from the first `visit_landing` on.
  Checked against the Ads Dashboard for the same dates: identical.
- **Visual editor** (`Editor` in `Funnels.tsx`, drafts only): full screen, the
  real website page in an iframe (`?preview=tomsi&version=<id>&edit=1` →
  `FunnelEditView` in the website repo). The editor posts the draft to the frame
  as it is typed (`tm-funnel:content` / `:select` / `:step`), the frame reports
  `tm-funnel:ready` and the section clicked (`tm-funnel:picked`). The frame only
  listens to the dashboard's own origins (list in `FunnelEditView.tsx`).
  Sections list with drag / arrows, add under the picked one, phone / desktop,
  undo for structural changes, form step switcher.
- **AI edits happen in a Claude chat session, not in the dashboard** (user's
  decision, 2026-11-14: no paid API calls for this; the in-editor "Ask AI" and
  `/api/funnels/ai` were built and removed the same day). When the user asks
  for a funnel change in chat: `node scripts/funnel-draft.mjs get --out <file>`
  reads the live wording, edit the JSON, `create --file <file> --name "..."
  --notes "..."` saves it as a **draft** (`/api/webhooks/funnel/draft`, admin
  secret). It cannot publish: the user opens the draft in Funnels, checks it,
  and presses Make live. Never write invented facts, results or video ids.
- Live check visitor `wtestclaude0001` is in `remove_website_funnel_tests`.
- Not built: typing straight onto the page (edits happen in the side panel),
  images, colours / fonts per version, free-form AI pages, client funnels.

## 2026-11-13 — Funnels: versions of the website funnel and what each produced (phase 1)

Tomsi Media > **Funnels** (`src/components/Funnels.tsx`, gated on `b2b_tracking`).
The start of the funnel builder the user asked for (a GHL / Lovable-style
builder): **phase 1 = versions + per-version stats + a field editor**; phase 2
= a visual editor (live preview, click to edit, drag sections); phase 3 = an AI
chat that edits a version. User's choices: sections + AI chat (not free-form
code), Tomsi's own funnels first with client funnels possible later
(`funnels.client_id`), one live version by default with optional split tests,
ads move to the new funnel once phase 1 works.

- **Tables** (`supabase/migrations/add_funnels.sql`, `node scripts/migrate-funnels.mjs v1|v2`,
  additive): `funnels`, `funnel_versions` (content jsonb, status draft / live /
  paused / archived, weight), `funnel_events` (one row per person per step per
  version). The funnel `check-your-market` and version 1 "Original" create
  themselves on first use (`ensureDefaultFunnel`). Without the tables every
  route answers "not set up" and the website shows the built-in funnel.
- **Content** = `src/lib/funnel-content.ts`, the same file in the website repo
  (`~/AIs/tomsimedia-site/src/lib/funnel-content.ts`) — **keep the two
  identical**. Two pages (landing, booked) as ordered sections + the form's
  wording + which revenue answers disqualify. `*asterisks*` = highlight. The
  revenue options themselves are fixed (they are a GHL field's options).
- **A version that has been live is frozen** (`published_at` set): content can
  no longer be saved, so its numbers always describe one page. Change = copy →
  edit → Make live (pauses the others) or Add to split test (shares traffic by
  `weight`). The last live version cannot be paused.
- **Website side**: `/check-your-market` asks `GET /api/webhooks/funnel?slug=`
  which versions are live (answer kept 30 s, stale answer reused if the
  dashboard is down, built-in content if there is none), picks one by weight,
  keeps it per visitor in the `tm_fv` cookie, and posts steps to
  `POST /api/webhooks/funnel` (`visit`, `step` 1–3, `disqualified`, `calendar`,
  `booked` from the browser; `lead` from the website's `/api/lead` with the GHL
  contact id). `?preview=tomsi&version=<id>` opens any version; a browser that
  has used the preview key is never counted.
- **Ads Dashboard continuity**: `visit` / `calendar` / `booked` of Tomsi's own
  funnel are also passed to `/api/webhooks/b2b` as `visit_landing` /
  `visit_calendar` / `visit_thankyou` (external id `<type>:<visitor>`), as the
  old funnel page's snippet did, so those tiles keep counting when ads move.
- **Stats** (`funnelStats`, `src/lib/funnels.ts`): people once per version;
  booked / shown / closed / revenue come from `b2b_events` by the lead's
  contact id (cohort: they belong to the version the lead came in on); ad spend
  is `b2b_ad_spend` shared out per day by the version's share of that day's
  landing visitors (old funnel's `visit_landing` rows included in the total).
- Test data: `run-cleanup.mjs remove_website_funnel_tests` removes the named
  test contacts' rows from `b2b_events` / `events`.

## 2026-11-13 — Website funnel (tomsimedia.com/check-your-market): leads, UTMs, attribution

The new Tomsi Media funnel lives in the **website repo** (`~/AIs/tomsimedia-site`,
`/check-your-market`), not in GHL. Its leads are created through the GHL API
(tag `funnel`), so GHL does **not** fill `attributionSource` for them — GHL only
does that on its own forms / surveys / calendars, and the API cannot write it.

- The funnel writes its UTMs into five contact fields in the Tomsi Media
  sub-account: `UTM Source` / `Medium` / `Campaign` / `Content` / `Term`
  (ids in `UTM_CUSTOM_FIELDS`, `src/lib/ghl-attribution.ts`). It also fills the
  two fields the old survey filled (yearly revenue, the Yes/No question).
- `fetchGhlAttribution` falls back to those fields **only when GHL's own record
  is empty**. `b2bEvent` (`src/lib/ghl-direct.ts`) turns Meta ids riding in the
  UTM slots into `campaign_id` / `adset_id` / `ad_id` when the payload has none.
- The old GHL survey funnel (`clients.tomsimedia.com/check-area-availability`,
  survey "Remodelers Area Availability Opt-In Survey") is still live and
  unaffected.
- A funnel lead only reaches the dashboard if the GHL "Ads - Leads" workflow
  also fires for it (trigger: tag `funnel` added).

## 2026-11-13 — Client Billing: a reschedule is not a new appointment

Owner: rescheduled appointments were showing up in billing as new ones to
bill. He wants them marked on the original and never billed again.

- **Why they appeared**: GHL sends a reschedule as a booking of its own — a new
  `events` row — unless it kept the same appointment id (then `webhooks`
  upserts on `external_id` and it is the same row). Nothing in billing knew the
  two rows were one appointment.
- **The rule** (`findReschedules` / `leadKey` in `lib/billing.ts`, worked out
  when the page is read — **nothing is stored, ingestion is untouched**): the
  same lead (GHL contact id, else the last 10 digits of the phone) booking
  again with the same client is a reschedule of the appointment they already
  have. Two exceptions:
  - it was billed / credited / marked not billed in its own right → it stands
    alone. That is also the override: **Bill it anyway** on its card.
  - the earlier one had already been credited or marked not billed when this
    one was booked → the lead coming back is a fresh appointment (so a
    credited no-show who rebooks is billed, or paid with that credit).
- **What a reschedule does in billing**: not counted in Appointments, Not
  tracked, the money "if billed" or Return by source; not offered by Bill all
  or Tick all; **never uses up a credit** (`coverWithCredit` skips it). The
  original's card says **Rescheduled to <date>** (× times). The reschedule
  itself shows greyed as **Rescheduled** in today's panel, and on the client
  page only under a **Rescheduled (N)** filter that appears when there are any.
  The client list shows "+N rescheduled" under Appointments.
- **Reads added**: the list and today's panel look up earlier bookings for the
  leads on screen only (by contact id / phone, chunks of 150) — one more round
  trip each; a client page reads that client's booking history alongside what
  it already reads. A failed lookup just means a reschedule is not recognised.
- **A show / no-show is that appointment's outcome, not an appointment.**
  Found while reading the ingestion code: since Make was retired (2026-10-26)
  `ghl-direct.ts` sends `external_id` on `appointment_booked` only, so a show
  or no-show reaches `/api/webhooks` with none and is **inserted as a row of
  its own** beside the booking (the Make blueprints sent one and upserted, i.e.
  flipped the booking in place). Billing lists `appointment_booked`, `show` and
  `no_show`, so a booking that showed would be listed twice. `findReschedules`
  now folds such a row into the lead's booking (`kind: 'outcome'`): never
  listed, counted, billed or paid with credit, and the booking's card takes its
  Showed / No-show from it. **Unverified on V1** — nobody has looked at the
  rows; `node scripts/appointment-repeats.mjs v1` (read-only, counts only)
  shows whether it is so and how reschedules arrive.
- **Cards**: an appointment still to deal with is amber and raised with a
  filled "Not tracked" badge; one already dealt with is grey and flat ("✓
  Billed"). In today's panel the ones to do come first. Owner: billed and
  untracked looked too alike.
- **Not done / to know**:
  - The **main dashboard still counts a reschedule as a booking**. The owner
    wants that fixed ("some sort of system"). **Deliberately not built blind**:
    it means changing `webhooks/route.ts` (every client's bookings on V1) and
    the right rule depends on what the report above shows — whether a
    reschedule is a second `appointment_booked`, how long after, and whether
    shows are separate rows (then `booked − shows − no_shows` in `metrics.ts`
    is the intended model and a "pending" booking is one with no outcome row).
    Next step: read that report, then fold reschedules on arrival (keep the
    first booking's date, move its time, keep the payload) and decide about
    rows already stored.
  - A reschedule that kept its GHL appointment id is the same row: it never
    showed twice, but it is not labelled "Rescheduled" either (the old time is
    overwritten on arrival, and its booked date moves to the day it was
    moved). Labelling it needs a change in `webhooks/route.ts`.
  - A lead with neither contact id nor phone can't be matched.
  - A genuine second job from the same lead is treated as a reschedule until
    someone presses Bill it anyway.
- Tested on a simulated database (10 scenarios) and a made-up-data preview.
  **Not run against real data** — how many existing bookings it reclassifies
  on V1 is unknown.

## 2026-11-13 — Client Billing: weekly clients, SMS margin, period buttons show they are loading

- **Billed daily or weekly, per client** (`billing_clients.billing_cycle`,
  `migrations/add_billing_cycle.sql`, `node scripts/migrate-billing-cycle.mjs
  v1` — **must be run on each database**; until then everyone is daily and
  switching says a database update is needed, nothing else breaks: settings
  are read with `select('*')`). Set on the client page next to the price.
  - A weekly client's bookings are **kept out of Today / Yesterday / 7 days**
    in Track today's appointments and shown under a **Weekly clients** tab:
    this week's (Sunday → Saturday, the browser's clock) plus any from last
    week still not tracked. The panel reads back to the start of last week.
  - They are **due on Saturday** — the panel turns amber, says so, and opens
    on that tab once today's are done — and stay due while last week's are
    still waiting. Other days the tab is there, quiet.
  - Nothing else changes for them: the client list still counts their
    untracked appointments, and credit still pays for their bookings.
- **SMS margin**: the SMS card in Return by source has a **Margin** line
  (profit ÷ revenue) under Profit.
- **"The period buttons don't change anything"** (owner). Not reproduced: the
  browser pane was not signed in, so the live page was never looked at. On a
  simulated database the four periods do return different figures. What was
  found and done:
  - Pressing a period left the old figures up with no sign of loading until
    the new ones arrived (seconds for 90 days / All time). Now they dim and
    the header says "Loading …" — list and client page.
  - Not changed, and can read as "nothing changed": **Billed / Paid go by the
    day the charge was recorded**, not the appointment's date, so a backlog
    recorded this month is all "this month" (and This month = 90 days = All
    time while billing is weeks old); Return by source goes by the
    appointment's date. Inside a client, Paid / Credit given / Paid with credit
    / Credits owed are all-time by design. **If he still sees it frozen, look
    at the live page signed in before changing anything else.**

## 2026-11-13 — Client Billing: Bill / Credit / Not billed; Match with Stripe removed

Owner's list, in his words: drop Match with Stripe, drop the "This month + all
SMS" and "30 days" tabs, and make credit a real system with the two credit
states told apart.

- **Match with Stripe is gone** — button, screen, `billing/stripe-match`,
  `src/lib/stripe-match.ts`, `StripeMatch.tsx`, and the Stripe payment-listing
  code. Charges it already made stay as they are (manual, `request_id =
  stripe:<charge>`): they still show "Stripe" / "Receipt ↗" on the Charges tab,
  and removing one still clears the note on the Stripe payment (`notePayment`,
  the only piece kept). It is all in git history (last present in `1a6bf70`).
- **Period tabs** are This month / Last month / 90 days / All time. The backlog
  tab and its `sms_all` / `older_sms` plumbing are removed from page and API.
- **The three choices on an untracked card are Bill / Credit / Not billed.**
  - **Not billed** is what "Cancelled" was: no charge, nothing owed. Still
    stored as `cancelled_at` and the `cancel` / `uncancel` actions.
  - **Credit now always gives the client a credit worth one appointment**,
    whether or not the dashboard billed it (`credit` action: `credit_amount` =
    the price it was billed at, else the client's price). That is the backlog
    case: an appointment paid for outside the dashboard that turned out bad.
    Before, crediting an unbilled appointment was worth 0 — that meaning is now
    Not billed. No price per appointment → refused, nothing written.
  - Credit only pays for bookings made **after** it (unchanged). For an
    appointment already on the page the card's Bill button reads **Use a
    credit** while the client holds one, and the charge dialog applies it.
    Deliberate: dating a credit back to its appointment would auto-cover older
    untracked ones, and Undo would just re-cover them — no way out.
- **Two credit states, never to read alike** (`STATE` in `ClientBilling.tsx`):
  - **Credit given** (red edge) — a bad appointment; the client got a credit.
  - **Paid with credit** (blue edge) — a good appointment a credit paid for,
    so it was not billed. Was "Covered by credit". Its button is **Return the
    credit** (→ Not billed, credit back).
  Each card carries a one-line explanation; the client page has a tile for
  each and a legend; the list has a column for each.
- **Give credits** (was "Issue credits"; same `issue_credits` action): on the
  client page and now on each client in **Track today's appointments**. The
  panel shows **Holds N credits** per client (`credits_owed` on `?view=recent`,
  three extra reads for the clients listed), its untracked cards read **Use a
  credit** while the client holds one, and a booking a credit paid for shows
  there as Paid with credit.
- **Source** (owner: "I want to know where the appointments came from", then
  "too many options" inside a client): the split under Appointments in the
  **client list** always shows now, even when it is all one source. Inside a
  client the Every source / FB Ads / SMS buttons are **removed for good** —
  each card keeps its source tag, and Return by source stays. A booking with
  nothing recorded on it, counted by what the client runs (`sourceOf`'s
  fallback), reads **"· assumed"** on its tag (`source_assumed`,
  `sourceRecorded` in `lib/billing.ts`; `assumed_appointments` in the list).
- **Old records**: a row "credited" for nothing (`credited_at`, amount 0, no
  charge) is read as **Not billed** everywhere (`notBilled` in the route) and
  its Undo removes it. No data was rewritten; no schema change.
- Tested on a simulated database (11 scenarios) and a made-up-data preview.
  Not run against real data.

## 2026-11-13 — New client survey: prepaid appointments, cash collected, closed in GHL

Owner: the survey should capture what a client paid on signing — how many
credits to issue and how much cash came in — and mark them closed in GHL.

- **Two new questions**, section "Paid up front": **Prepaid appointments** (a
  whole number) and **Cash collected** (dollars). Both optional. They show on
  the onboarding card with the other answers.
- **On submit → Client Billing, once per client** (`applyPrepaid` in
  `client-survey-server.ts`):
  - prepaid appointments → one `billing_credits` row, count × the price per
    appointment (the survey's, else the one already in Client Billing), reason
    `Onboarding survey — N prepaid appointments`. Their next bookings are then
    Covered by credit, exactly as with **Issue credits** (2026-11-12). No price
    anywhere → not issued, with a warning saying to use Issue credits.
  - cash collected → one paid `billing_charges` row (`custom`, `manual`,
    `request_id = survey-cash:<client id>`). Nothing is sent to Stripe.
  - **Never twice**: a survey credit already on the client, or that request id,
    means it is skipped — so correcting or resubmitting the survey changes
    nothing in billing. A different number later is changed in Client Billing.
  - **Needs Client Billing access** (`canBill`). Without it the answers are
    kept on the survey and a warning says so; someone with access opening the
    survey and saving it applies them.
  - Nothing ties this payment to the one in Stripe; it is a hand record.
- **Closed in GHL** (`src/lib/ghl-close.ts`): on a new submission (not a
  correction) the client's contact in the **Tomsi Media** sub-account is found
  by the survey's emails, then phones (`/contacts/search/duplicate`), its
  **"Post-Call Status?"** field is set to **Close** (the field the owner fills
  in after a demo, `DWkVhnxJV4Q8ufLrScZ1`), and a note is left with the cash
  and prepaid count. Uses `GHL_API_KEY_B2B`. Best effort, 6 s per call: not
  found / refused / down → a warning on the confirmation, the survey still
  saves. No key (local, V2) → skipped silently. Does not need billing access.
  - It does **not** record a close or cash on the Tomsi dashboard — those still
    come from GHL's own close workflow (`webhooks/ghl/close`). Recording one
    here too would double-count whenever that workflow also fires. I asked the
    owner how he marks a close in GHL and where the cash should count; the
    question was dismissed, so this is the conservative default. Revisit if he
    wants the survey to be the close.
- Tested against a simulated database and a fake GHL (8 scenarios) and a
  made-up-data preview of the form. **Never run against the real GHL account**
  — the lookup and the field write are unverified live. No schema change.

## 2026-11-12 — Client Billing: prepaid credits ("Issue credits"); a covered booking can be cancelled

Owner: clients who pay for a batch up front need credits issued ahead of the
bookings, a counter of credits not yet used, and — when a booking their credit
covered cancels — the credit back.

- **Issue credits** button on the client page, left of "Charge another
  amount". Asks how many appointments were paid for up front; the credit is
  count × the client's price per appointment (`issue_credits` action → one
  `billing_credits` row, reason "Prepaid — N appointments"). A client with no
  price yet gets the price typed there as their price. Optional tick: also
  record the payment as already paid (a `custom` manual charge, nothing sent to
  Stripe; off by default so a payment later matched from Stripe isn't counted
  twice).
- Nothing new was needed for the rest — it is the credit machinery of
  2026-11-10: each booking made after the credit is marked **Covered by
  credit** on the next load (never billed), and the counter is the existing
  **Credits still owed** tile / column (balance ÷ price, in appointments).
  Appointments booked before the credits are not touched.
- **Covered → Cancelled.** The `cancel` action now also takes a booking that
  credit paid for (a paid charge of 0 fully covered by credit): the row becomes
  cancelled and lets go of the charge, and the "credit used" record is deleted
  (or reduced by that one appointment's share when the charge held several).
  The credit is back in the balance and goes straight to the next booking
  waiting. The card shows **Cancelled — return the credit**. A booking billed
  for real money still can't be cancelled — it has to be credited.
- Counts stay true only while the client's price is unchanged: credit is held
  in dollars, so changing the price changes how many appointments it is worth.
- Tested against the simulated database (72 scenarios across six suites) and a
  made-up-data preview. No schema change.

## 2026-11-12 — Client Billing was slow because it downloaded every SMS row

Measured on V1, signed in, from the browser pane (timings only):

- The list call took **6–12 s**; the same call over an empty period took 2 s;
  the Today panel (no SMS read) 1.3–1.6 s. The difference was the SMS cost read.
- `sms_sends` holds **a row per text sent** — 35,768 this month. `readSms` paged
  through them a thousand at a time, one trip after another, sorting each time,
  just to add up `messages`. The earlier "run reads side by side" change could
  not help: this one read was the whole wait.
- Fix: **`sms_totals(p_start, p_end, p_client)`** — a read-only database function
  returning one row per client (`supabase/migrations/add_sms_totals.sql`,
  `scripts/migrate-sms-totals.mjs <v1|v2>`; additive, no table or index
  touched). `readSms` calls it; where the function doesn't exist yet it still
  reads the rows, but in wide reads that stop only on an empty answer (correct
  whatever the database's row cap is). Totals are identical either way.
- Not changed: every request to V1 costs ~0.8–1 s before its own work
  (`/api/me`, `/api/clients` and `/api/alerts` each take that long), and the
  page waits for `/api/me` before Client Billing starts. That is the sign-in
  check plus distance between the visitor, Railway and Supabase — a whole-app
  matter, not billing's.
- The Clients dashboard's SMS tiles (`api/metrics`, `channel=sms`) read the same
  table in one unpaged request and showed the same 35,768, so V1 is not capping
  that read today. It would silently undercount if a row cap were ever applied —
  it could use `sms_totals` too. Left alone for now.

## 2026-11-12 — New client survey (replaces the GHL onboarding form)

The owner's GHL form (`widget/form/7nrpwBEv3KtdtT2mRLDJ`) rebuilt inside the
dashboard, so one submission sets the client up everywhere.

- **Where:** the black **New client survey** button on the Onboarding board,
  and its own page **Clients > New Client Survey**
  (`/dashboard/clients/new-client-survey`) — the link he keeps open on
  onboarding calls ("Copy survey link" on the board). Same access as
  Onboarding. Adding a card by name is still there, as the secondary option; a
  card without a survey offers "Fill in the survey", which uses that card.
- **Questions:** the same ones as the GHL form (contact, business, address,
  appointment numbers, services, starting prices, miles out, availability,
  financing, years, revenue, ad spend), plus two the form never asked and the
  dashboard needs: **Service** (Facebook Ads / SMS / Both — required) and
  **Price per appointment** (optional). Only Service and Business name are
  required, so a half-known client can still be submitted.
- **⚠️ Card details are deliberately NOT asked.** The GHL form took the card
  number, CVC and expiry as plain text. That must never be stored in our
  database (card rules forbid keeping a CVC at all), and a number sitting in a
  form cannot be charged anyway. Instead: **Card on file in Stripe**, a
  checklist step. "Get secure card link" opens Stripe's own page (Checkout in
  setup mode, 24-hour link) — typed in on the call or sent to the client — and
  the card lands on the client's Stripe customer, which is what Client
  Billing's saved-card charge uses. "Check Stripe" ticks the step once a card
  is really there. Do not add card fields back.
- **What a submission does** (`lib/client-survey-server.ts`):
  1. Client Roster — links the client with that name or creates it in Setup;
     service set (a client on the other service becomes Both).
  2. Answers saved in `client_surveys` (one per roster client), shown on the
     card under "Client survey", with Edit.
  3. Client profile (`pnl_clients`: contact, email, phone, website) — written
     for the person submitting **and every admin**, because profiles are per
     user and a VA's survey would otherwise never reach the owner's Profit and
     Loss / Client Billing. Only blanks are filled; nothing typed by hand is
     overwritten.
  4. Client Billing — price per appointment, and the **Stripe customer**
     (linked if Stripe already has exactly one customer with that email, else
     created). No charge is ever made from here.
  5. Onboarding board — one card per service (Both = two cards), survey and
     roster steps ticked, in In progress. A checklist that already has a card
     under way keeps it; "Edit" on a survey never opens cards.
- **Stripe from Onboarding is not gated on Client Billing access** — creating a
  customer and a card link moves no money, and a VA doing onboarding needs it.
  Charging still needs Client Billing access.
- Nothing is sent to GHL: if the old form fed a GHL workflow (contact creation,
  welcome messages), that no longer fires from here.
- Checklist editor: step types now include the three automatic ones (roster, ad
  account, card on file). Starter lists gained "Card on file in Stripe"; cards
  already open offer "Update this card".
- **Schema:** `client_surveys`, added to `migrations/add_onboarding.sql` — the
  same command again (`node scripts/migrate-onboarding.mjs v1`, safe to
  re-run). Until then submitting says a database update is needed.
- **Checked:** local preview on a made-up database with the real logic — new
  client (Both → two cards), existing roster client adding a service, a VA
  submitting, validation, junk / card fields dropped, survey from a card,
  editing, resubmitting, phone width; production build. **Not checked: anything
  against real Stripe** (no key locally — customer creation, the card link and
  "Check Stripe" are untested live), and nothing signed in.

## 2026-11-12 — TM Dashboard permissions: Ads Dashboard / SMS Dashboard

Settings > Users, TM Dashboard group, two separate ticks. **Ads Dashboard** is
the old B2B Tracking permission (id stays `b2b_tracking`, already in accounts'
allowed_views): Ads Dashboard, B2B Tracking, Campaign Overview, Goal Tracker,
Sales Tracker, the Weekly breakdown and the Download (Meta report) menu.
**SMS Dashboard** (`sms_dashboard`) is only that page (SMS stats + Johnny's
payout). Neither includes the other. Gates: `/api/metrics`, `b2b-metrics`,
`b2b-stat-source` accept either; `sms-payout` needs `sms_dashboard`.
Unrestricted accounts and admins see both as before.

## 2026-11-12 — Onboarding board (Clients > Onboarding)

First item in the Clients menu. The owner's onboarding process, moved into the
dashboard so he — and later VAs — work it from one place.

- **Board:** three columns (Not started / In progress / Done), one card per
  client being onboarded. Add a card by typing the client name; drag cards
  between columns or up and down (native drag; the card also has the three
  stage buttons, which is what a phone uses). The first tick moves a card to In
  progress on its own; Done is a drag, or the green button that appears when
  everything is ticked.
- **Card:** open it and pick **Facebook Ads or SMS** — that loads that
  checklist onto the card. Steps are ticked or filled in as you go; each shows
  who did it and when. Notes box, contact details (when the GHL form made the
  card), delete. Switching service keeps the ticks on steps both lists share.
- **Checklists** are two templates (Facebook Ads, SMS), edited by admins from
  **Edit checklists**: tick steps, fill-in steps, headings, reorder, reset. A
  card keeps its own copy, so editing a template never rewrites a card under
  way — the card offers "Update this card" instead (ticks kept).
- **The starter lists are placeholders** — the owner's process up to the split
  (form submitted, onboarding call booked, call done, calendar connected,
  Facebook access) plus the two automatic steps. He said he would send the real
  Facebook and SMS checklists; put them in `DEFAULT_TEMPLATES`
  (`src/lib/onboarding.ts`) or let him type them into the editor.
- **Automatic steps** (`auto` on a step):
  - *Added to the Client Roster* — ticking it links the roster client with that
    name (same forgiving match the webhooks use) or creates it in **Setup**
    with the service set; a client already on the other service becomes Both.
    Setup still flips to Live on the first event, as before.
  - *Ad account ID* — paste `act_…`, bare digits or a whole Ads Manager link.
    The app asks Meta whether our token can see the account (shows its name, or
    says access has not come through), then saves it to
    `clients.meta_account_id`, which is all the scheduled spend sync needs.
    Saving it also puts the client on the roster. An account already on the
    roster record is shown as done rather than asked for again.
    **This replaces `scripts/onboard-client.mjs`**, which predates the Make
    retirement and should not be used.
- **GHL onboarding form → card (built, not wired):** a Webhook action on the
  form's workflow to `/api/webhooks/ghl/onboarding?token=<DIRECT_WEBHOOK_TOKEN>`
  opens the card on its own, with "form submitted" already ticked. Custom data
  `client_name` (exact roster name) and optionally `service` = facebook | sms.
  Same contact twice, or a name that already has a card under way, changes
  nothing. The owner still has to add that action in GHL.
- **Access:** new feature `onboarding` (Clients group) in Settings > Users —
  tick it for a VA. `/api/onboarding` is gated on it. Editing checklists is
  admin-only.
- **Code:** `OnboardingBoard.tsx`; rules in `lib/onboarding.ts` (pure, shared
  with the browser), database side in `lib/onboarding-server.ts`, the API's
  actions in `lib/onboarding-api.ts` (the route is a thin wrapper so the logic
  can be run against a fake database).
- **Schema:** `onboarding_cards`, `onboarding_templates`
  (`migrations/add_onboarding.sql`, `node scripts/migrate-onboarding.mjs v1`).
  Until it is run the page says a database update is needed and nothing else
  changes.
- **Checked:** in a local preview on a made-up in-memory database running the
  real API logic — add, pick service, tick, fill-in, roster (new / fuzzy match
  / Both), ad account (pasted link, bad format, no access; a real read-only
  Meta lookup), switch service, edit a template and update a card, reorder,
  move to Done, phone width; production build. Drag was exercised with
  simulated drag events, not a real mouse. Not checked signed in, and the GHL
  webhook only as far as its refusals (V2 has no tables yet).

## 2026-11-12 — SMS Dashboard as its own page, and Johnny's payout tracker

Owner's follow-up to the entry below: not a switch — two menu items. Under
Tomsi Media the **B2B Dashboard is now "Ads Dashboard"** and **"SMS Dashboard"**
sits under it (same page, `tomsiView = sms_dashboard`, channel `sms`). The
header Ads / SMS toggle described below is gone; the Clients dashboard keeps
its switch (`ChannelToggle`).

**Johnny's payout** sits under the SMS stats (`SmsPayout.tsx`,
`/api/sms-payout`, rules in `src/lib/sms-payout.ts`). Johnny gets 30% (changeable)
of the revenue each client he signs through the B2B SMS system generates in
their first month.

- **A row per client signed**, in the page's date range by the day they
  signed. Signed = the B2B close on the SMS channel. A close becomes a row once
  it is **tied to a roster client**: by hand ("which client did they become?",
  with a name / P&L-email suggestion), or on its own when the close named the
  client (`b2b_events.client_id`). A client can also be added without a close.
  One row per client, one client per close.
- **Clock starts at the client's first text blast** — the earliest `sms_sends`
  row for that client (the B2C SMS channel), 30 days from there; a start can be
  set by hand and put back. No blast yet = "No blast yet", nothing counted.
- **Revenue = the client's paid Client Billing charges** (`billing_charges`,
  status paid, by `paid_at`) inside the window. The cash recorded on the close
  itself is shown on the row but **not counted** — owner said "we get it off the
  billing"; flag if it should be.
- **Share**: a default % (`app_settings.sms_payout_pct`, 30 unless changed)
  that new rows start from, and each row's own %, both editable in place.
  Payout = revenue × %. "Tracking · N days left" until the window closes, then
  **Final**. Totals: clients, revenue, payout so far, final, still tracking.
- **New tables `sms_payouts` + `app_settings`** (`add_sms_payouts.sql`, in
  `schema.sql`): `node scripts/migrate-sms-payouts.mjs v1` (**owner**; V2 has
  no `b2b_events`, so the panel there only lists clients added by hand). Until
  run, the panel says it needs the one-off update; nothing else is affected.
- **Checked:** 28 simulated scenarios (rules, auto-tie, suggestions, link /
  add / update / remove, refusals, window edges), typecheck, production build.
  Not signed in, not run against a real database.

## 2026-11-12 — Client Billing: backlog = this month + all SMS; "are you sure" before billing; lead lookup

- **Backlog view.** A **This month + all SMS** tab, last in the row. The page
  still opens on This month — it briefly opened on the backlog and the owner
  asked for everything else to stay exactly as it was. The tab is
  (`period = backlog`, sent as `sms_all=1` with this month's dates): this
  month's appointments from every source, plus every SMS appointment booked
  before it (filed as SMS by `ad_platform` / `utm_source` / `utm_medium`, or any
  unsourced booking of an SMS-only client — the same `sourceOf` rule). The older
  ones only add to what is listed and counted as Not tracked; **Billed, Paid and
  Return by source stay this month's** (the SMS cost read is this month's, so
  mixing in older appointments would inflate the return). If the older read
  fails the page still answers with this month only and says so (`older_sms:
  null`). Plain "This month" is still there.
- **Why an SMS booking can be missing from billing** (owner asked about one
  lead). Nothing on the SMS path writes an appointment: `webhooks/sms` only
  writes `sms_sends`, `sms_replies` and a `lead`. An SMS appointment exists only
  if GHL's `appointment_booked` workflow fires for that client afterwards, and
  it is filed as SMS only if it inherits the lead's source (contact id, else
  phone suffix — a different sub-account or a formatted phone breaks it, and it
  then reads as ads or "No source"). So a missing one is either a lead with no
  booking event, or a booking filed under another source / client. Not fixed
  here — needs the facts for a real case first.
- **`scripts/find-lead.mjs <v1|v2> <part of name>`** — read-only: every event
  stored under a lead name, its client, source and billing state. Names and
  dates only. For the owner to run; sessions can't read V1.
- **"Are you sure you want to bill …?"** in the charge dialog before a card
  charge or an emailed invoice; tied to the method and total, so changing
  either asks again. "Already paid — just record it" does not ask.
- Tested against the simulated database (58 scenarios across four suites). The
  backlog read uses a PostgREST `or=` filter that has not run against the real
  database — hence the fallback.

## 2026-11-11 — Client Billing: faster load; appointment names on Stripe

**Faster load** (owner: the page took too long). Not measured on V1 — the
reasoning is from the code; no figures change.

- `GET /api/billing` (all three views) now asks for everything at once,
  including the access check (`canBill`) and the settings read, instead of one
  trip after another. Nothing is answered until the access check is back.
- One client: their Stripe card, SMS cost and P&L profile are fetched while the
  billing records are brought up to date (Stripe sync → credit cover → reads
  stay in that order).
- The **Today panel no longer waits for the list** — both load together and the
  figures show "Loading the rest…" under it. The list answer carries `covered`
  (bookings its credit pass just covered); when that is above 0 the Today panel
  reads again, since it may have looked a moment too early.
- Still true: every load re-reads all of `billing_charges` /
  `billing_appointments` / `billing_credits` (balances are all-time), and there
  is no `events (event_type, occurred_at)` index for the all-client reads. If it
  is slow again as data grows, those are the next two things to look at.

**Appointment names on Stripe** (owner: each payment should say which
appointment it was for).

- A charge made from the dashboard: the invoice line reads
  `2 appointments × $200 — Dana White, Luis Ortega` (the client sees this), and
  the invoice carries the same names as metadata `appointments`.
- A payment matched through Match with Stripe: after the match is saved the
  Stripe payment gets internal metadata `billing_client` + `appointments`
  (`notePayment` in `src/lib/stripe.ts`); removing the match takes them off.
  **This is the one write Match with Stripe makes to Stripe** — metadata only,
  never money, best effort: a read-only key just means no note, and the screen
  says so.
- `namesNote` (`src/lib/billing.ts`) keeps the list under Stripe's 500-character
  limit ("… +3 more").
- Tested against the simulated Stripe only (53 scenarios across the three
  suites). Payments matched before this change have no note.

## 2026-11-11 — B2B Dashboard: Ads / SMS switch for the B2B SMS acquisition system

Owner runs a second B2B acquisition system — SMS blasts out of the Tomsi Media
GHL account — and wants it on the dashboard next to the ads funnel, "same as
with B2C".

- **Ads / SMS switch** on the B2B Dashboard header (the Clients dashboard's
  control, shared as `ChannelToggle`). Ads is the default and is everything the
  page showed before minus SMS rows; SMS shows one block: SMS Sent, SMS Cost,
  Positive Replies, Positive Reply Rate, Cost per Positive Reply, Bookings,
  Reply → Booking Rate, Cost per Booking, Shows, Cost per Show, Closes, Closing
  Rate (closes ÷ shows), Cost per Acquisition. Costs show cents. Every tile has
  a "where this comes from" entry (`b2b-stat-sources.ts`); the records panel
  passes the channel so it lists the same rows the tile counted.
- **Channel = `ad_platform = sms`** on the row, exactly the Clients rule.
  `/api/metrics` already had `channel`; `/api/b2b-metrics` and
  `/api/b2b-stat-source` now take it too (`ads` = null or not sms, `sms` = sms,
  absent = all). SMS cost = `sms_sends` for the Tomsi client × `SMS_COST_PER_MESSAGE`
  — the same rate as the client SMS channel, by request.
- **Intake is the existing SMS webhook with `client_name = Tomsi Media`.**
  `sms_sent` stores under the internal client as for any client. A positive
  reply (`sms_reply`, or `sms_inbound` read as interested) is posted to the
  **B2B webhook** as a `lead` carrying `utm_source` / `ad_platform` /
  `utm_medium = sms`, so it lands in `b2b_events` and is mirrored under the
  internal client like every other B2B event (one lead per contact). The reply
  is read with a B2B prompt (business owner answering an agency, not a
  homeowner answering a contractor — `SYSTEM_B2B` in `sms-intent.ts`, same
  intents and tags) and the contact is tagged with `GHL_API_KEY_B2B` (falls
  back to the SMS key). Assumes the B2B SMS contacts live in the Tomsi
  sub-account; if they live in the SMS sub-account, tagging fails with a 404
  that is reported in `tag_error` and the lead is still created.
- **Demo → show → close follow the reply.** `inheritAttribution` now does the
  phone fallback for `b2b_events` too (it was events-only) and the B2B webhook
  passes `lead_phone`, so a demo booked for an SMS lead under a different
  contact id (or the same one) inherits the SMS channel, and the mirrored row
  with it. `ensureLeadForContact` already matched by phone, so no synthetic
  second lead. Phones are matched on their last 10 digits, so GHL's E.164
  numbers match; a lead stored with a formatted phone would not.
- **V1 impact:** the B2B Dashboard's Ads view now sends `channel=ads` — a
  Tomsi row that already carries `ad_platform = sms` would move from Ads to SMS
  (there should be none today). No schema change, nothing to migrate.
- **GHL setup still to do (owner):** two workflows in the Tomsi Media account
  posting to `/api/webhooks/ghl/sms?token=…` with custom data
  `client_name = Tomsi Media`: the blast workflow with `event_type = sms_sent`
  (+ `messages` if it fires once per blast), the inbound-reply workflow with
  `event_type = sms_inbound` and `message = {{message.body}}`. Until then the
  SMS view shows zeros.
- **Checked:** 22 simulated scenarios against an in-memory database (blast,
  reply, re-fired reply, booking by phone, show, close, ads row for contrast,
  all three channel modes on metrics / b2b-metrics / stat-source, B2C reply
  unchanged), lint, production build. Not run against the real database or
  signed in; V2 has no `b2b_events`, so nothing was posted there.

## 2026-11-11 — Client Billing: "Track today's appointments" is the first thing on the page

Owner wants an end-of-day prompt: what was booked today, and which of those
still need billing, crediting or cancelling.

- **Today panel** at the top of Client Billing's list view (`TodayPanel` in
  `ClientBilling.tsx`). Headline is the prompt — "Track today's appointments —
  N not tracked" (amber), "all tracked" (green) or "No appointments booked
  today" — plus a line when earlier days this week still have untracked ones.
  Segments **Today / Yesterday / 7 days**, each with its untracked count.
- Grouped by client, same appointment cards as the client page
  (`AppointmentCard`, now shared by both): **Bill $price / Credit / Cancelled**
  on untracked ones, Undo on cancelled / credited. "Bill all N" per client when
  more than one is waiting. Bill reads that client's card, credit and price and
  opens the usual charge dialog.
- **"Today" = booked today** (`events.occurred_at`), by the clock of the
  computer viewing it — not the day the appointment takes place.
- `GET /api/billing?view=recent&from=&to=` — every non-internal client's
  appointments in that stretch (capped at a month) with client, price, source
  and where each stands. Read-only; it does not spend credit (the list load
  that runs before it does).
- No sidebar badge or push notification — the prompt lives on the page only.
- Tested against the simulated database (3 scenarios) and a made-up-data
  preview. No schema change.

## 2026-11-11 — Client Billing: Match with Stripe (payments taken outside the dashboard)

Owner wanted this month's appointments (and SMS ones) tracked from what Stripe
already took. The Stripe key only exists on V1's Railway — not locally — so
this is a screen in the app, not a one-off script.

- **Match with Stripe** button on Client Billing (list view, Stripe connected).
  Uses the page's period. `GET /api/billing/stripe-match` reads successful
  charges from Stripe (`listPayments` in `src/lib/stripe.ts`, **read-only**,
  net of refunds, USD only) and leaves out anything charged from this dashboard
  (invoice metadata `billing_charge_id`, or its invoice id on a
  `billing_charges` row) and anything matched before.
- **Suggestion** (`src/lib/stripe-match.ts`, pure rules): client = the one
  linked to that Stripe customer, else the single roster client matching by
  P&L-profile email or by name (flagged "check it's right"); count = amount ÷
  the client's price when it divides; appointments = ones named in the
  payment's description, then matching an "SMS"/"ads" hint, then the **most
  recent untracked ones booked before the payment**. An appointment is
  suggested for one payment only. Untracked appointments are read from 60 days
  before the period so a payment can be for last month's.
- **Saving** (`POST`, one payment at a time; "Save all" loops the ones whose
  ticks × price = amount): re-reads the payment from Stripe (the browser never
  supplies the amount), then writes a `billing_charges` row — `method manual`,
  `status paid`, `created_at`/`paid_at` = the day Stripe took it,
  `request_id = stripe:<charge id>` (unique → never twice), receipt link in
  `stripe_invoice_url`, **no `stripe_invoice_id`** — and one
  `billing_appointments` row per ticked appointment at amount ÷ count. "Not for
  appointments" saves it as a `custom` charge. If the client has no Stripe
  customer and nobody else holds that one, it is linked.
- **Undo** = Remove on the client's Charges tab (it is a manual charge, so no
  Stripe call is ever made); the payment then shows in Match with Stripe again.
- Pins `Stripe-Version: 2024-06-20` for the charge reads so a charge still
  names its invoice; if Stripe refuses, falls back to a plain read and the
  screen says details are limited.
- Tested only against a simulated Stripe (12 scenarios) and a preview with
  made-up data. **Not yet run against the real Stripe account** — first real
  use should be a single payment, checked on the client's page. No schema
  change.

## 2026-11-11 — Client Billing: appointment cards, "Not tracked", Cancelled; ad spend is not our cost

Owner's corrections and asks, built on top of the entry below (never shipped
separately — both went out together):

- **Ad spend is the client's money, not Tomsi Media's.** Return by source now
  costs **SMS only** (messages × rate). The FB Ads card shows appointments and
  revenue with "No cost to you — the client pays the ad spend"; no return
  multiple, no ad-spend read. The entry below still describes an ad-spend cost
  — that part is superseded.
- **"Not tracked"** replaces "To bill": an appointment nobody has decided on
  (no `billing_appointments` row). The client page says how many there are, the
  client list has a warning and a Not tracked column. "Charged" reads
  **Billed** everywhere.
- **Appointments are cards**, not a table. A not-tracked card carries
  **Bill · Credit · Cancelled**; tick several for the same three in bulk
  ("Tick all"). Bill opens the charge dialog; Credit and Cancelled apply at
  once. Tracked cards show their state with one action: Billed / Covered →
  "Credit it" (dialog, since credit is owed back), Credited → "Undo credit",
  Cancelled → "Undo". Return by source moved to its own tab so the cards sit
  right under the tiles.
- **Cancelled** is its own outcome, kept apart from credits on the owner's
  question ("separate them, or just credit?" → separate: a credit means
  something is owed back, a cancellation means the appointment never happened;
  mixing them inflates credits and hides the cancellation count). Only for
  appointments not billed yet; never creates credit; not in the credit ledger;
  never covered by credit; own filter, own counts. A billed appointment that
  falls through is credited, not cancelled. Crediting a cancelled one turns it
  into a credit worth nothing.
- **New column `billing_appointments.cancelled_at`** — in
  `add_client_billing.sql` as `add column if not exists`, so
  `node scripts/migrate-billing.mjs v1` (**owner**) adds it. Reads select `*`,
  so a database without it works as before; only the Cancelled button answers
  "needs a one-off database update".
- **Checked:** 34 simulated scenarios (3 new: cancel rules, cover skips
  cancelled, database without the column), local preview with made-up data,
  production build. Not run against the real database or signed in.

## 2026-11-10 — Client Billing: SMS vs FB Ads per appointment, return by source, one client profile with Profit and Loss

- **Source on every appointment** (FB Ads / SMS / No source), same rule as the
  Clients dashboard's channel toggle: `ad_platform = sms` (also `utm_source` /
  `utm_medium` = sms) is SMS; any other attribution is ads (`sourceOf` in
  `src/lib/billing.ts`). **No attribution at all** falls back on the roster
  service — SMS-only client → SMS, ads / not set → ads, **Both → "No source"**,
  shown as its own pill and filter and counted in neither return figure, with a
  warning saying how many. That is the accuracy check: the dashboard's ads view
  silently counts those as ads. Nothing rewrites `events`.
- **Return by source** on the client list (all clients) and on each client, for
  the period: cost (ad spend less excluded campaigns / SMS sent × rate — the
  dashboard's own Ad Spend and Total SMS Cost), cost per appointment, billed,
  still to bill, revenue, profit, return (revenue ÷ cost). Revenue: a charged
  or credit-covered appointment at the price charged, one still to bill at the
  client's current price, a credited one nothing (`returnsBySource`). Assumes
  Tomsi Media's revenue is the per-appointment price and its cost is the spend
  tracked here; kept inside Client Billing (admins) rather than on the Clients
  dashboard, which setters see.
- **One client profile.** Billing's "Client details" card reads and edits the
  **Profit and Loss client profile** (`pnl_clients`, the signed-in user's;
  matched by roster link, else by name) — contact, email, phone, website, notes
  — and shows what they have paid per the P&L sheet. Saving from Billing links
  the profile to the roster client. **Open in Profit and Loss** / **Open in
  Client Billing** jump between the two on the same client. The Stripe "create
  customer" form starts from the profile's email. Billing charges still do not
  write to the P&L sheet.
- P&L client panel now re-opens once roster + profiles have loaded if it was
  opened before them (it used to keep blank boxes).
- JSX gotcha hit here: a text run containing `&ldquo;` / `&rsquo;` lost its
  leading space after a `{expression}` in this Next build — write such
  sentences as one template string.
- **Could not check live data** (production reads are blocked from sessions),
  so how many real appointments have no source is unknown until the owner
  looks. If many: the fix is on the booking side (source missing on the lead),
  or a "set source by hand" tool — not built.
- **Checked:** 31 simulated scenarios (6 new), local preview with made-up data,
  production build. Not run against the real database or signed in.

## 2026-11-10 — Client Billing: a credit pays for the client's next booking on its own

Owner thinks of a credit as **an appointment owed**: "credits still to be sent
out" = bookings that won't be billed. Built on top of the dollar balance, no
new tables:

- **Automatic cover.** When a client holds at least one appointment's price in
  credit, their **next booking made after that credit was issued** is marked
  **Covered by credit · not billed** (`coverWithCredit` in the billing route).
  A cover is a `billing_charges` row of total 0 paid in full by credit
  (`request_id` starts `cover:`), holding that one appointment — the same
  record a hand-made "use credit" charge leaves. Oldest credit first
  (`planCovers` / `oldestOpenCredit` in `src/lib/billing.ts`).
- **It never reaches back.** Only bookings with `occurred_at` on or after the
  credit are eligible — otherwise a credit would be swallowed by months of old
  appointments that were paid outside the dashboard and all read "to bill".
  Older uncharged appointments can still take credit by hand in the charge
  dialog.
- **When it runs:** opening the client list or a client, and after issuing /
  removing a credit, changing the price, or cancelling a charge. Nothing
  listens to the booking webhook — ingestion is untouched. No price set = no
  cover; the credit stays as dollars and comes off the next charge, as does
  any leftover smaller than one appointment.
- **Removing a credit** un-covers the booking it paid for (newest first) — the
  booking goes back to "to bill". Refused if the credit went on a real charge.
  A covered booking that itself goes wrong can be credited: the credit is owed
  again and lands on the next booking.
- **Screen:** appointment states are **To bill / Charged / Credited / Covered
  by credit**. Client tiles: To bill, Paid, Awaiting payment, Credited,
  **Credits still owed** (in appointments). List gains Covered and Credits owed
  columns. The Credits tab is a ledger — every credit issued and every use,
  with Issued / Used / Still owed. Covers are not listed under Charges.
- **Not done:** a no-show is **not** credited automatically — crediting is
  still the owner's call per appointment.
- **Checked:** 25 simulated scenarios (7 new: cover on next booking, never
  backwards, two credits / three bookings, simultaneous loads, re-credit of a
  covered booking, removal un-covers, no price), a local preview with made-up
  data, production build. Not run against the real database or signed in.

## 2026-11-10 — Client Billing (Payments): charge and credit appointments per client, through Stripe

New page **Payments → Client Billing** (`/dashboard/payments/client-billing`).
Hangs off the Client Roster record, as planned on 2026-11-05.

- **List:** every roster client with price per appointment, appointments in the
  period, how many are not charged yet, charged $, credited count, unpaid
  invoices and the credit they hold. Period: this month / last month / 30 /
  90 days / all time (by booking date, `events.occurred_at`).
- **One client:** each appointment (`events` rows: booked / show / no-show) is
  **Not charged**, **Charged** or **Credited**. Tick appointments → **Charge**
  or **Credit**; "Charge another amount" for a one-off (setup fee…). Tabs for
  Charges and Credits. Price per appointment and the Stripe customer are set
  at the top.
- **Charging** (confirm dialog shows count × price − credit = total): the
  client's **saved card now**, an **emailed invoice**, or **already paid — just
  record it**. Card and invoice are Stripe invoices (one line for the
  appointments, a negative line for credit); nothing else pending on the
  Stripe customer is swept in. Without `STRIPE_SECRET_KEY` only "record it"
  works — the tab still tracks everything.
- **Credits:** crediting a *charged* appointment puts its price on the client's
  **credit balance**, which comes off their next charge automatically (editable
  in the dialog). Crediting a *not charged* appointment just marks it — it
  won't be charged, nothing is owed. Credit can also be added by hand. Nothing
  is ever refunded in Stripe from here.
  `balance = credits on appointments + credits by hand − credit used on
  charges that were not cancelled/failed`.
- **Safety:** an appointment can't be charged twice (`billing_appointments.
  event_id` unique); a double click can't make two charges (`request_id`); the
  server refuses if the total differs from what the dialog showed. A declined
  card cancels the Stripe invoice and frees the appointments. If the connection
  drops mid-payment the charge is held as "awaiting" and settled from Stripe
  the next time the client is opened (same for emailed invoices getting paid,
  or invoices cancelled inside Stripe) — there is **no Stripe webhook**; status
  is read from Stripe on opening a client. A paid Stripe charge can't be
  cancelled here (refund in Stripe, or credit the appointments); unpaid
  invoices and hand-recorded charges can.
- **Access:** real money, so "no restriction set" is not enough — **admins, or
  accounts ticked for Client Billing** in Settings > Users (`canBill` in
  `src/lib/billing.ts`, `hasExplicitFeature` for the menu). Setting a user to
  "Everything" does not include it.
- **Tables** (`supabase/migrations/add_client_billing.sql`, additive):
  `billing_clients` (price, Stripe customer), `billing_charges`,
  `billing_appointments`, `billing_credits`. Run
  `node scripts/migrate-billing.mjs v1` (**owner, on V1**); until then the page
  says "Almost ready". V2 by the V2 data session if wanted.
- **Stripe key:** `STRIPE_SECRET_KEY` in Railway on **V1 only** — never on V2
  (demo clients, real cards). A `sk_test_…` key shows "Stripe: test mode".
- **Not done:** Stripe payments do not write to Profit and Loss (the owner
  types those by hand; auto-logging would double count). No refunds. USD only.
- **Checked:** 18 simulated scenarios against a fake database and a fake Stripe
  (declines, dropped connection, double submit, credit maths, access), the
  screen in a local preview with made-up data, and the production build.
  **Never run against real Stripe or a real database, and not checked signed
  in** — first real charge should be a small one, or use a test key first.

## 2026-11-06 — Roster → Profit and Loss, not the other way; no "Add to roster"

Owner's final call on the client link: **the roster stays as it is and is
managed on the roster.** Reversed from the day before:

- The "Add N to the roster" button and `clients/sync` are gone; typing a new
  client on the sheet no longer creates a roster record (a typed name that
  matches a roster client is still linked).
- **Every roster client is on the Clients tab** from the moment they are
  added to the roster — those with no payments yet show "Live/Setup… on the
  roster · no payments logged" with dashes, open to Edit, and count in no
  figure until they pay. A name-matched roster client reads as linked in the
  panel even before a profile exists.
- The muted "shows as <roster name>" hint beside month lines was removed
  (owner: "why is Legacy Design repeated?"). The roster name still heads the
  Clients tab and the panel.
- Checked in a local preview; not checked signed in.

## 2026-11-05 — Every paying client gets a Client Roster record; roster opens on Live

Owner's decision (reversing the morning's "leave the roster as is"): **the
roster should list every client who has ever paid**, so the roster and the
Profit and Loss Clients tab are the same set.

- **"Add N to the roster"** button on the P&L Clients tab (shows while any
  sheet client has no roster record). After a confirm listing the names,
  `POST /api/profit-loss/clients/sync` creates the missing roster records and
  links each profile (`pnl_clients.client_id`); a sheet name that already
  matches a roster name is linked, never duplicated. Status: paid in the
  latest month logged → **Live**, otherwise **Offline** (the past martial-arts
  clients land in Offline, as asked). The owner should link clients they
  entered under a person's name to the right roster record **before**
  pressing it, or they get a second record.
- **A brand-new client typed on the sheet is created on the roster as Live**
  at the same moment; a typed name matching a roster client is linked.
- Needs the roster-link column (`scripts/migrate-pnl-links.mjs v1`, run by
  the owner); until then the button says a database update is needed.
- **Client Roster opens on Live** (filter preselected; Total shows everyone)
  and the service reads **"FB Ads"** — "Facebook Ads" was too wide for its
  chip.
- Checked in a local preview: 37 off-roster clients → all linked, button
  disappears. Not checked signed in.

## 2026-11-05 — Profit and Loss: an empty month starts from last month's names (one button)

The owner disliked clients appearing on their own under PROFIT. Replaced by:

- **One button on an empty month — "Start from <last month>'s names".** It
  copies every line of the nearest earlier month (clients, business expenses,
  personal, necessary/leisure kept) **with the amounts blank** (`action: copy`
  with `names_only: true` → amount 0; the whole-month copy still refuses a
  month that already has lines). A $0 amount shows as an empty box ("—"),
  and $0 lines never count as a paying client.
- **Gone:** the automatic blank rows for live roster clients, the ↻ repeating
  expenses (UI, `/api/profit-loss/recurring`, `add_pnl_recurring.sql`,
  `migrate-pnl-recurring.mjs`). If `pnl_recurring` was already created on a
  database it is simply unused. `scripts/migrate-pnl-links.mjs` now applies
  only the roster link.
- Still there: type-ahead client names (roster + past clients), the roster
  link and company display, euro entry on expenses.
- Checked in a local preview: 22 names from September land in October blank,
  totals $0, button disappears. Not checked signed in.

## 2026-11-05 — Profit and Loss clients ↔ Client Roster: one record, shown by company

> Same day, owner's correction: **no separate Company field.** The Client
> name *is* the company name (renaming it renames every month); the panel is
> six boxes — Client name, Contact name, Email, Phone, Website, Client Roster
> record — with Notes underneath. Display name = roster name if linked, else
> the client name. `pnl_clients.company` stays in the database but is no
> longer shown or used.

The owner wants every client-facing part of the dashboard to point at one
client record (a credit tracker — appointments, credits, charges per client —
is coming and must hang off the same record). Decisions taken with the owner:

- **The Client Roster is that record.** A Profit and Loss client profile
  (`pnl_clients`) may point at a roster client via **`client_id`**
  (`supabase/migrations/add_pnl_roster_link.sql`; the migration also links any
  profile whose name already equals a roster name). Past clients from the
  sheet stay **off the roster on purpose** ("not going to give us anything");
  they keep their P&L profile only.
- **Shown by company, everywhere on Profit and Loss, past months included:**
  display name = linked roster client's name → else a roster client with the
  same name → else the profile's Company → else the name on the lines. Lines
  keep the name they were typed with (`displayOf` in `ProfitLoss.tsx`); the
  Clients tab shows the display name with the sheet name underneath, the
  month view shows a muted hint beside a line whose display differs, and the
  Edit panel is headed by it. The owner said they would go through the
  Clients tab themselves and fill in client name + company for each one.
- **Edit panel gains "Client Roster record"** — a dropdown to link a P&L client
  to a roster client (or unlink). Saving sends `client_id`; renaming onto
  another client keeps whichever link exists.
- **Adding a client payment** offers roster clients by roster name; picking a
  roster client that has no profile yet records the link at once. A roster
  client whose old lines carry a person's name keeps that name on new lines
  (the display is the roster name anyway).
- Until the column exists the API answers without it (profiles still load;
  linking says a database update is needed).
  `scripts/migrate-pnl-links.mjs <v1|v2>` applies this **and** the earlier
  `pnl_recurring` table in one go; **run by the owner on V1**, V2 by the V2
  data session.
- Checked in a local preview: a profile with a company shows the company; a
  linked profile shows the roster name; the Edit panel preselects the roster
  record. Not checked signed in.

## 2026-11-05 — Profit and Loss: clients from the roster, repeating expenses, euro entry

- **The sheet is dollars only.** An earlier cut this day let the whole sheet be
  read in euros at each line's own historic rate; the owner scrapped it as
  useless. `pnl_lines` is unchanged.
- **Expenses (business and personal) can be typed in euros.** The $ beside the
  amount is a button on expense lines (not on clients): flip it to € and the
  figure is turned into dollars **once, as it is saved**, at today's ECB
  reference rate (`src/lib/fx.ts`, frankfurter.dev, no key, cached a day;
  `/api/profit-loss/rate` previews it — "€1 = $1.12 today" in the month bar).
  Only the dollar figure is kept. Without a rate the save is refused.
- **Clients come from the Client Roster.** Every month lists the roster's
  **Live** clients blank ("AEGIS (Matt) · live"); typing an amount creates
  the line, blank means they didn't pay and they don't count. Setup / Paused /
  Offline clients are not listed automatically (owner's call) but can be added
  by typing their name in **Add a client** — see the type-ahead below. Names therefore match the roster and the Clients tab. The
  link is by name only — renaming a client in the roster does not rename old
  lines (the Clients tab's Edit does that).
- **Adding a client is a type-ahead** (replaced the dropdown the same day,
  owner's request): type a few letters and roster clients (with their status)
  and past clients are offered — pick one, or keep typing for a new name.
  Expense names are suggested from past expenses of that kind the same way.
- **Repeating expenses** (rent, groceries, transport, GHL…): the ↻ button on
  an expense marks it as coming back every month. Each month then offers it
  **blank** (owner's call — no carried amount) until an amount is typed; ↻ on
  the blank row or on a line stops it. Stored by name per user in
  **`pnl_recurring`** (`supabase/migrations/add_pnl_recurring.sql`,
  `scripts/migrate-pnl-recurring.mjs <v1|v2>`). Until that table exists the
  page works and the ↻ button says a database update is needed. **V1 is run
  by the owner** (the session's V1 writes are blocked); V2 by the V2 data
  session (the session's token only reaches V1).
- The "Bring back from an earlier month" picker built earlier today was
  removed in favour of the above; the whole-month `action: copy` endpoint
  remains for compatibility but nothing in the page calls it.
- Checked in a local preview: blank roster clients become lines when typed,
  the dropdown's groups, a euro expense, marking Rent repeating and seeing it
  offered blank next month. Not checked signed in.

## 2026-11-04 — SMS replies read by Claude and tagged in GHL (replaces the VA)

- **What it does:** every inbound text on a B2C SMS blast is posted by GHL to
  `/api/webhooks/ghl/sms?token=…` with `event_type = sms_inbound` and
  `message = {{message.body}}`. The app asks Claude (`claude-opus-5-5`, low
  effort, structured output — `src/lib/sms-intent.ts`) for one intent:
  `interested · question · later · not_interested · wrong_number · stop ·
  unclear`, then puts exactly one `sms-<intent>` tag on the contact in GHL
  (the other intent tags are removed first) and, for `interested`, creates the
  same SMS lead `sms_reply` always created. Confidence under 0.5, or a
  classifier failure, adds `sms-needs-review` so a human looks.
- **Replies are sent by GHL, not the app:** one workflow per tag ("Tag added:
  sms-interested" → send text / book / notify), so the copy stays editable in
  GHL and the app never texts a consumer. The classifier also drafts a
  `suggested_reply` per message (stored, not sent) for a later auto-reply step.
- **Table `sms_replies`** (migration `add_sms_replies.sql`, script
  `scripts/migrate-sms-replies.mjs <v1|v2>`): message, intent, confidence,
  reason, suggested reply, tag applied, whether a lead was created, raw
  payload; deduped on `external_id` (custom data `message_id`, else
  contact + message hash + day). **Not applied yet** — V1 needs an explicit run
  (production), V2's project can't be reached by the current Supabase access
  token (same as 2026-10-25). The webhook still classifies and tags when the
  table is missing; only the stored row is lost (logged).
- **Env:** `ANTHROPIC_API_KEY` (set in `.env.local`; must also be on Railway)
  and `GHL_API_KEY_SMS` — a Private Integration token for the SMS sub-account
  (`IkXBO1I9L3kHUpwhGjP8`) with contacts read/write; falls back to `GHL_API_KEY`.
- `sms_reply` (the VA-judged positive reply) keeps working unchanged, so the
  old workflow can run alongside until the AI tags are trusted. `dry_run = true`
  in custom data classifies without storing or tagging.
- Tested the classifier on nine sample replies (yes / who is this / STOP /
  maybe in spring / already redone / wrong number / 👍 / how much / Thursday
  after 5): all filed as expected, 2–4 s each, 👍 at 0.55 confidence.

## 2026-10-17 — Client Roster: service (Facebook Ads / SMS / Both) and filters

- **Each client now has a service** — Facebook Ads, SMS, Both, or not set —
  picked from a dropdown beside their status on the Client Roster
  (`clients.service`, nullable, `PATCH /api/clients/:id`). Nothing else reads
  it yet; it is a roster label only.
- **Two count bars above the list, both clickable filters:** Status (Live /
  Paused / Offline / Total) and Service (Facebook Ads / SMS / Both / Not set /
  All). Each bar's counts respect the other bar's pick — click Live and the
  service bar reads how the live clients split. "Showing X of Y — show all"
  appears under the bars while a filter is on.
- **Schema:** `supabase/migrations/add_client_service.sql` (one nullable
  column, checked to the three values), applied to **V1 and V2** on
  2026-10-17 by `scripts/migrate-client-service.mjs`. Every client starts as
  "Not set" (V1: 11 clients) — the owner fills them in.
- **New status "Setup"** (being onboarded, not live yet) beside Live / Paused /
  Offline. Only "live" counts as live anywhere else, so Setup clients stay out
  of live rollups and stale alerts like Paused. Status is now a dropdown too.
  No schema change: the column had no check constraint.
- **Setup → Live happens on its own:** the first event the client webhook
  stores for a client in Setup (lead, dial, booking…) flips them to Live.
  Best-effort inside `/api/webhooks`; B2B and ad-spend syncs don't do it.
- The status and service counts sit in one card above the table, two rows of
  equal-width chips (owner found the loose rows untidy).
- **Column headers sort the list** (click again to reverse; opens on Status, live first): Client A–Z;
  Status live → paused → offline; Service Both → Facebook Ads → SMS → not set.
  Ties fall back to the name. The service dropdown is styled like the month
  pickers on Profit and Loss (owner's request).
- Checked in a local preview with sample clients; not checked signed in.

## 2026-10-15 — Copy performance: per text, in the Copy Hub and the brief

- `src/lib/copy-performance.ts`: Meta's `body_asset` / `title_asset` /
  `description_asset` insight breakdowns per campaign (lifetime, 15-min memory
  cache) = what each individual text did across every ad that rotated it. Ads
  Meta does not split (one text each) are credited whole to their own texts
  (`addSingleTextAds`), using `creative_hub_meta` texts in the hub and the
  ads' creatives in the brief.
- **Copy Hub:** each set's card keeps the set-level strip (ads whose primary
  text is one of the set's); opening a set shows the numbers **under every
  primary text, headline and description** (spend, impressions, CTR, CPC,
  Meta leads, CPL, ad count). CRM leads/demos are not split per text — Meta
  can't say which text a lead saw inside a rotating ad.
- **Full brief, section 9 "Copy performance":** by ad copy (first primary
  text + headline, lifetime, with dates) and by individual text. Also the
  stamped link `/api/meta-b2b-report/STAMP?…` (2026-10-15): Claude's fetch
  tool caches by URL for ~15 min and drops the query string, so the AI puts a
  fresh stamp in the path on every fetch; `no-store` headers added too.
- Verified against V1 on 2026-10-15: Copy Set 1 "Attention Remodelers" text
  $7,972 / 143 Meta leads / $56 CPL vs Copy Set 2 "$1 down" $2,772 / 36 / $77.

## 2026-10-15 — Creative hub: codes typed by hand

Click the last part of the code in a creative's header to type it
(`creative_hub_entries.code_tail`, migration `add_creative_code_tail.sql`,
applied to V1 and V2). A hand-typed part sticks through title changes and
folder recodes; clearing it — or typing the automatic value — goes back to
automatic. Letters and numbers, up to 12; a clash with another creative is
refused. Ad names in Meta may start with any such code (`codeOf` accepts any
alphanumeric last part).

## 2026-10-15 — Creative hub: talking-head codes read as hook/body

Talking heads (category `TH`) titled "Hook X Body Y" are coded
`TH/<folder>/HXBY` instead of a running number (`codeTail` in
`src/lib/creative-key.ts`); a second take of the same combination gets a
variant letter (`H6B3b`, `uniqueCode` in `creative-hub-entries.ts`). The code
follows the title: renaming re-files in place. `seq` is still kept for
ordering and as the fallback number for titles that don't match. Code sort is
numeric-aware (H10 after H9). All 22 B2B talking heads on V1 were recoded
(FEB26: H1B1–H5B1, H2B2, H2B3; OCT26: H6–H10 × B1–B3). Also added that day:
Hook 6–10 × Body 3 (from the owner's Body 3 script), Duplicate (→ "<title> v2",
same folder, next number, no ads attached), and in-place editing of a folder's
name and code on its box (changing the code recodes everything inside).

## 2026-10-14 — Brief: booked demos per ad, the OS control rule, "OS verdict", as-of date

- `FunnelStats.demos_by_ad` (sales_call_booked by ad id) joins `kept_demos_by_ad`.
- The brief's L7 ad table now has **Demos booked / Cost per demo / L3 spend
  and demos** per ad and an **OS verdict** column = the owner's weekly operating
  system computed on L7 (`OS` consts in `meta-report-brief.ts`): CONTROL =
  lowest cost per booked demo with ≥ 2 demos; KILL = ≥ 1,000 impressions and
  CTR under half the control's, or ≥ $135 and 0 demos; WATCH = ≥ $90 and 0
  demos; WEAK = cost/demo 30%+ worse than control; LEARNING otherwise. Falls
  back to the report's own control when no ad has 2 demos; demo rules are
  skipped (and say so) when the window has no GHL ad attribution. The older
  kept-demo flags stay as "Report flags".
- `?asof=YYYY-MM-DD` on `/api/meta-b2b-report` builds any mode as it would have
  read on that day (Meta insights are re-queried for those windows; ad
  *status* is still today's). Used to check the verdicts on 2026-09-23.
- The operating system itself (structure, bands, Mon–Sun rhythm, Rule of 100)
  lives in `docs/claude-media-buyer.md`, the Claude project instructions.

## 2026-10-14 — Read-only link for the Meta reports (AI can fetch it)

Same idea as the Health Tracker's share link. **Link** button next to Full
brief / Update on the TM Dashboard → creates one token; the popover shows one
URL, `/api/meta-b2b-report?mode=full&token=…` (`mode=update` works with the
token too, but a fetched brief is live and now carries the week's changes, so
a project needs only the one link; the Update download is for paste-only
chats such as Hormozi AI). Project instructions: `docs/claude-media-buyer.md`. The
report route accepts the token in place of a session (it already bypasses the
middleware); a wrong token is 404, no token is 401 as before. Turn off deletes
the row; turning on again rotates the token. Table `share_links (key, token)`
— `supabase/migrations/add_share_links.sql`, applied to **V1 and V2** via
`node scripts/migrate-share-links.mjs <v1|v2>`. Routes: `meta-b2b-report/share`
(GET / PATCH, session only). Component `ReportShare.tsx`.

Verified on V2 (token → past auth; wrong token → 404; none → 401). V2 has no
`b2b_events` table so the report itself 502s there — a long-standing V2 gap,
not new. The V1 link is for the owner to create from the button.

## 2026-10-14 — Two AI-ready Meta reports: full brief + 7-day update

The TM Dashboard's "Meta report" button is now two: **Full brief** and
**Update** (`/api/meta-b2b-report?mode=full|update`, Markdown download; the
original mode-less report still exists). Built by `src/lib/meta-report-brief.ts`
on top of `buildMetaReport`.

- **Full brief** = what a chat with no context on us needs in one paste:
  standing instructions + KPI targets · the business brief
  (`src/lib/b2b-brief.ts`, hand-written text — edit it when the offer, price or
  process changes; `[fill in]` marks what the owner still has to supply) ·
  what is live now (ads delivering in L3, campaign/ad set budgets and targeting
  from Meta, Hub creatives never launched) · account history by month with the
  best CPL month marked · L30/L7/L3 funnel summary · ad sets L30/L7 · L7 ad
  table with flags · **creative library**: one block per Creative Hub entry with
  lifetime results (Meta + GHL first-touch, every demo booked), video hook /
  hold / average watch, on/off timeline, week-by-week table (creatives ≥ $100,
  last 12 weeks), headline, primary text, script, prompt, background, notes ·
  funnel page rates · ad set /
  campaign switches. Older ads with no Hub record are in the scoreboard only
  (under $100 lifetime = one summed line). First cut was ~12.5k words; trimmed
  the same day to ~8k: standard headline / primary text printed once, weekly
  life as one line not a table, switches as dates only, flags as one column,
  ads that did not serve in L7 left out of the ad table, older ads rolled up
  by campaign ("Earlier campaigns"), L3 summary only in the update. What is
  left is mostly the 28 scripts and prompts — the part the owner asked for.
- **Update** = last 7 days for a chat that already has the brief: switches
  on/off, new ads, new Hub creatives (with script/prompt), notes edited, what is
  delivering, L7 vs prior 7 bullets, L7/L3 summary, L7 ad sets, L7 ad table
  with flags, L7 funnel pages. ~2k words.
- Extra Meta calls (all `safe`, a refusal leaves the section empty rather than
  failing the report): lifetime + weekly (`time_increment=7`) + video insights
  per ad, monthly account history, campaign and ad set budgets/targeting.
  (Placement and age/gender breakdowns were in the first version; the owner
  dropped them the same day as not useful.) Both reports
  build in ~6–10 s against V1.
- The Hub `notes` field doubles as the decision log in the report — write why a
  creative was paused / what was learned there.
- **Data-quality finding, not fixed:** `visit_thankyou` on 2026-10-10 fired every
  15 minutes for hours (someone / a tab sitting on the confirmation page with
  auto-refresh) plus a 4× duplicate at 14:38:55 — 15 "bookings" in L7 against
  1 real demo. Landing → booking reads 83% for the week. Needs a dedupe rule
  (e.g. one thank-you per contact / per IP per day) — owner to decide.

## 2026-10-14 — Creative hub: change log on the timeline

**Changes** card under the Timeline (`ChangeLog` in `CreativeHub.tsx`): dated
notes on what was done to the ads, optionally tied to one creative or one
campaign. Table `creative_hub_changes` (migration `add_creative_changes.sql`,
applied to V1 and V2); route `/api/creative-hub/changes` (GET/POST/DELETE).
On the chart: orange dots on the tied row (creative rows in both modes,
campaign rows in campaign mode), header dots for account-wide notes; hover
reads the note. Change dates extend the chart's range.

Also: the two B2B copy sets in use were created on V1 and attached — the
September campaign's ("$1 Down — 50 estimates in 90 days", 15 creatives) and
the talking heads' ("Attention Remodelers — talking heads", TH/001–007; the
fullest of three variants that grew over Mar–Aug). No B2B ad has been active
since Oct 4. The copy set is folded by default in the creative drawer.

## 2026-10-14 — Creative hub: Copy page

New **Copy** page under B2B and B2C in the hub (`b2b_copy` / `b2c_copy`,
`src/components/CopyHub.tsx`). A **copy set** is one combination of texts an
ad rotates through — up to 5 primary texts, 5 headlines, 5 descriptions, plus
button and link — labelled with its campaign. Table `creative_hub_copy_sets`
(migration `add_creative_copy_sets.sql`, applied to V1 and V2). Routes:
`/api/creative-hub/copy` (GET/POST/DELETE) and `/api/creative-hub/copy/import?ad_id=`,
which reads every text off a live ad's creative in Meta (`asset_feed_spec`
bodies / titles / descriptions, falling back to `object_story_spec`) so a set
can be started from an ad that is already running ("Pull the texts off an
ad…" in the editor). Copy buttons per text, per group and for the whole set.
**Creatives carry a copy set** (`creative_hub_entries.copy_set_id`, migration
`add_creative_copy_set_link.sql`, applied to V1 and V2) instead of their own
headline / primary text — those two override fields are gone from the editor
(columns kept, unused). The creative drawer shows the set's texts; with no set
it shows what Facebook has, plus a one-click suggestion when the live copy
matches exactly one set. Bulk bar: tick creatives → "Copy set … Attach"
(`POST { scope, copy_set_id, assign }`). The Copy page shows "Runs on …" per set.

## 2026-10-08 — Revenue-goal numbers on the Custom Area Breakdown doc

The sales-call doc gets a section with the prospect's own numbers: average
job, current revenue, revenue goal, and (derived) revenue gap, jobs needed,
qualified appointments needed. Everything derived is computed in
`src/lib/goal-math.ts` — never by hand on the call.

- **Inputs** are GHL contact custom fields `average_job`, `current_revenue`,
  `revenue_goal`, optional `close_rate` (defaults to 20%; "35", "35%" and
  "0.35" all work). Amounts accept `$1,250,000`, `1.2m`, `500k`.
- **Jobs needed** = ceil((goal − current) / average job);
  **appointments needed** = ceil(jobs / close rate).
- **Template tags:** `{{average_job}} {{current_revenue}} {{revenue_goal}}
  {{revenue_gap}} {{jobs_needed}} {{appointments_needed}} {{close_rate}}`.
- `/api/admin/onboard` now returns those tags inside `doc` too. If the numbers
  aren't on the contact yet, each value is the **tag itself** (`{{jobs_needed}}`)
  so the placeholder survives the first merge and can be replaced later.
- **New:** `POST /api/admin/sales-call-goals` (admin secret). Fired by a second
  GHL workflow when the revenue fields change. Returns the figures, a `doc_id`
  parsed from `doc_url` / `doc_id`, and `replacements` (`[{find, replace}]`)
  for Make's Google Docs "Replace a Text in a Document" module.
- The route reads whatever the payload lacks straight off the GHL contact
  (B2B token): the doc link is custom field `2iC8q2ndjpWgGd9uqKAl` (Custom Area
  Breakdown URL — the territory scenario already writes it), the three numbers
  are `OEFTmQgo…`/`gqnInqYl…`/`ZlYCAvDy…`. So Make only has to send
  `contact_id`.
- **Make scenario (live, built via API 2026-10-08):** "CCM - Sales Call Numbers
  (fill the doc)", id 7851284, webhook 3867886
  (`hook.eu1.make.com/v6ni7478jpk76rkzadsi6zbnhayu2ln8`). Webhook → HTTP POST
  sales-call-goals → Google Docs `replaceATextInADocument` with
  `document = doc_id` and `replaceText = replacements` (the whole array mapped
  in one go — item keys `oldText`/`newText`). Filtered to run only when a doc
  id came back and all three numbers are present. Blueprint (secret scrubbed)
  in `make-blueprints/ccm-sales-call-numbers.blueprint.json`.
- The Google Docs module's field names aren't discoverable through the API
  (`/sdk/apps` is custom-apps only); they were found by running a probe
  scenario and reading the errors. Array field = `replaceText`, doc field =
  `document`. Verified end-to-end on a throwaway doc (then trashed).
- GHL workflow "One Call: Client's Numbers Submitted" must point at the
  **numbers** webhook above — not the territory one, which would mint a second
  doc with a 35-mile default radius.
- **2026-10-15 —** the route also writes the derived figures back onto the
  contact as plain text (`jobs_needed` `TMHY1ekMs…`, `appointments_needed`
  `LuToUyWc…`, `revenue_gap` `nAWoS45u…`, created via the API) for use in
  follow-up messages. Only once all three inputs are present.
- **2026-10-10 — numbers can be changed after the first fill.** The route
  remembers what it last wrote into each doc (`sales_call_doc_fills`, keyed by
  doc id, applied to V1 and V2 via `scripts/migrate-sales-call-doc-fills.mjs`).
  First run swaps the `{{tags}}`; later runs swap the previous values for the
  new ones. Every value carries an invisible field-specific suffix (zero-width
  chars, `fieldMarker()`), because a bare "1" would match every 1 in the zip
  lists. Docs filled before this change have no markers and no stored row, so
  they can't be updated in place — re-create them (or fix by hand).

---

## 2026-10-06 — Creative hub: folders as collage boxes

The Library's **Folders** view is now browsed like Airbnb wishlists: category
boxes (a 2×2 collage of the first four pictures inside, name, count) → folder
boxes inside a category → the grid of creatives. A category with no folders
opens straight onto its grid; "Needs a folder" and a dashed "New folder" box
sit beside the folders. Breadcrumb at the top to go back up; typing in the
search box cuts straight to a grid across everything. `FolderBox` in
`src/components/CreativeHub.tsx`; no data changes.

## 2026-10-05 — Profit and Loss: moved to Payments; client details

- **Profit and Loss now lives under Payments**, not Tools. Payments lost its
  "Coming Soon" placeholder; tapping it opens Profit and Loss (its only page,
  also listed as a sub-item). The section shows for anyone holding
  `profit_loss` — the feature id is unchanged, so nobody's access moved; it is
  just grouped under "Payments" in Settings > Users. The old
  `/dashboard/tools/profit-and-loss` link and a saved Tools position both
  follow it to `/dashboard/payments`.
- **Edit on a client** (Clients tab) opens a side panel: their details (client
  name, company, contact name, email, phone, website, notes) and their whole
  history, all time regardless of the tab's time frame — total paid, months
  paid, average per month, last paid, a payments-by-month chart and table.
- **Details live in `pnl_clients`**, per user, tied to payment lines by
  `name_key` (the name lower-cased and trimmed) — lines still carry the name as
  text. So **renaming a client renames every one of their lines**
  (`PUT /api/profit-loss/clients`), and renaming onto an existing client's name
  merges the two after a confirm (blank details keep the other client's).
  The page still works if `pnl_clients` can't be read.
- **Schema:** `supabase/migrations/add_profit_loss_clients.sql`, applied to
  **V1 and V2** on 2026-10-05 by `scripts/migrate-profit-loss.mjs` (which now
  runs both Profit and Loss files). One new empty table, additive.
- Checked in a local preview with the sheet's numbers (open, save, rename).
  **Not checked signed in:** the sidebar move and real saving.
- Still open from 2026-10-04, unanswered by the owner: the churn rule (one
  missed month vs two), whether "Deposits" counts as a client, and whether the
  current month should be left out of retention until it ends.

## 2026-10-04 — Sales Tracker (TM Dashboard)

A rebuild of the owner's "Sales Tracker 2026" Google Sheet, under **TM
Dashboard > Sales > Sales Tracker** (`src/components/SalesTracker.tsx`,
`/api/sales-calls`).

- **One table, `sales_calls`** — a row per sales call: date, name, source,
  pricing / pitch, length (min), recording link, outcome (`won` / `lost` /
  `dq` / `na` / `pending`), my emotions, conclusion, notes, contact. Shared by
  everyone with TM Dashboard access (gated on `b2b_tracking`), not per user.
  RLS on with no policies.
- **Totals follow the sheet:** "Total calls" = won + lost; closing % = won ÷
  (won + lost). DQ, N/A and Pending are counted beside it, never in the %.
  Under 30 calls the closing % tile carries the sheet's "little meaning" caveat.
- Time frame: all time / a year / a month. Breakdowns by month and by pitch
  (pitches grouped ignoring case and spacing). Calls list filters by outcome
  and searches name / pitch / notes; click a row for conclusion and notes,
  "Edit" for the form. The page hides the TM date-range picker.
- **Schema:** `supabase/migrations/add_sales_calls.sql`, run with
  `node scripts/migrate-sales-tracker.mjs <v1|v2>` — applied to **V1 and V2**
  on 2026-10-04 (one new table, additive).
- **Sheet data loaded on V1 only**: 48 calls (Jan–Sep 2026; 24 won, 20 lost,
  3 DQ, 1 N/A) via `node scripts/import-sales-tracker.mjs v1
  .sales-import/calls.json` (refuses to run twice; `.sales-import/` gitignored).
  The month tabs were the source; the "2026" tab only filled blank emotions /
  notes. Kimberly Gibbs' "4/31/26" was stored as 4/30/26. Month totals match
  the sheet's tabs.
- **Current pricing** (2026-10-05): "Edit" on the By pricing / pitch panel
  ticks which pitches are on offer now, or adds a new one with no calls yet.
  Stored in `sales_pitches` (one shared list, `/api/sales-pitches`, PUT
  replaces it; same migration file, applied to V1 and V2). Once set, the panel
  shows only those (zeros included), with "Show past pricing too"; the call
  form suggests only current pricing. Empty list = every pitch shows.
- **History loaded (2026-10-05):** the owner's older "Sales Performance
  Tracker" sheet — 217 calls, 2023–2025 (incl. the "No Show & Bad Calls" tab
  as N/A). Year tabs were the source, month tabs added their extra rows and
  filled blanks. Outcome mapping: BAD FIT → DQ, NO PITCH / blank → N/A,
  DEPOSIT → Won. Sources normalised (cc / cc i / Cold call → Cold Call; FB Ads
  → Ads). Dates were in mixed m/d and d/m order, read with the tab's month as
  the tie-breaker; five Jan-2025 rows typed "/22" were taken as 2025, and
  "20/18/25"-style typos as that tab's month. Totals therefore differ from the
  sheet's year tabs (2025: 78 decided vs the sheet's 69).
  The page defaults to the current year; older years only appear when picked
  in the time-frame menu, which lists months for the year in view only.
- **Pitch catalogue (2026-10-05):** `sales_pitches` now has `active`
  (`add_sales_pitch_active.sql`, applied V1 + V2). Un-ticking hides a pitch
  from the panel but keeps it in the catalogue and its calls. In Edit, click a
  name to rename it everywhere (PATCH `/api/sales-pitches` {from,to}; renaming
  onto an existing name merges); open a pitch to see its prospects and move
  one to another pitch (ordinary call PATCH). Picking an old year falls back to
  the pricing actually used then if none of today's pitches has a call in view.
- The 5 calls on the "Copy of August 2026" tab were dated 10/10–10/29/26; the
  owner confirmed they are September, loaded 2026-10-05 as 9/10–9/29 (53 calls
  in total).

## 2026-10-04 — Profit and Loss (new tool)

A rebuild of the owner's "Revenue & Expenses" Google Sheet, under **Tools >
Profit and Loss** (`src/components/ProfitLoss.tsx`, `/api/profit-loss`).

- **One table, `pnl_lines`** — a row per line of a month: `revenue` (a client
  payment), `expense` (business cost) or `personal` (with `leisure` true/false,
  the sheet's Necessary / Leisure split). Scoped per user like the Health
  Tracker; RLS on with no policies, so only the server reads it.
- **Profit = revenue − expenses.** Personal spending sits beside it and is never
  subtracted — same as the sheet. Margin = profit / revenue ("n/a" at $0).
- **Nothing is stored twice.** The sheet's "Years" tab (month table, totals,
  monthly average, highest / lowest month) is the **Overview** tab and its
  client lifetime-value block is the **Clients** tab — both summed in the
  browser from the month lines. "Monthly average" margin is the average of the
  monthly margins, as in the sheet. Clients are grouped by name, ignoring case
  and stray spaces.
- **Clients tab works on a time frame** (All time / a year / last 3, 6, 12
  months counted back from the latest month logged / any From–To). Inside it:
  clients, revenue, average value per client, average monthly per client
  (revenue ÷ client-months), share of revenue, and who is new (first payment
  ever falls in the frame).
  - **Retention is month to month:** of the clients who paid in one month, the
    share who paid again the next. The frame's rate pools every month in it
    ("51 of 91 paid again"); churn is the rest. A client who skips a month
    counts as lost that month and as "Back" when they return — the owner was
    told and may want a 2-month grace instead. A month with nothing logged
    before it has no rate. A $0 line is not a payment.
  - A half-entered current month will read as heavy churn until it is complete.
- An empty month offers **Copy <previous month>** — clients and business
  expenses only, amounts included, to be adjusted.
- **Access:** new feature `profit_loss` (Settings > Users). Restricted accounts
  don't see it until granted; unrestricted accounts see their own empty sheet,
  never anyone else's.
- **Schema:** `supabase/migrations/add_profit_loss.sql`, run with
  `node scripts/migrate-profit-loss.mjs <v1|v2>` — applied to **V1 and V2** on
  2026-10-04 (one new table, additive).
- **The sheet's data is loaded on V1 only**, into the owner's account: 21
  months (Jan 2025 – Sep 2026), 285 lines, revenue $109,898 / expenses
  $48,931.92 / personal $36,045 — via
  `node scripts/import-profit-loss.mjs <email> .pnl-import/lines.json`. The
  script applies the sheet's own client-name clean-up and refuses to run twice.
  `.pnl-import/` is gitignored: real personal finances, never to be committed
  or seeded into V2. The sheet's own "Years" tab stops at August 2026; the app
  includes September.
- Checked in a local preview against the sheet's figures (every month's
  revenue / expenses / personal total matches). Not checked in a logged-in
  browser — no session available to the code session.

## 2026-10-03 — B2B dashboard: click a tile to see where it comes from; unattributed note

- **Every tile on the TM Dashboard is clickable** (52 of them). The panel
  (`StatSourceModal`) shows what the stat measures, the sum behind it using the
  numbers on screen, which system the data originates in, and the actual
  records counted (lead / demo / call / page visit / daily spend rows).
  Definitions live in one catalog, `src/lib/b2b-stat-sources.ts`, keyed by the
  tile's **label** — rename a tile and its entry must be renamed too; change a
  definition in `lib/metrics.ts` or `/api/b2b-metrics` and its entry must
  follow. Records come from `GET /api/b2b-stat-source` (session auth, read-only,
  same date bounds as the two metrics routes). Checked against V1 for
  2026-09-01 → 10-03: all 52 entries' record counts match their tiles.
- Client dashboards are untouched: `KpiCard` only becomes clickable when it is
  passed `onStat`, which only the Tomsi block does.
- **Campaign Overview "missing lead"** (owner saw client row: 2 leads, campaign /
  ad set / ad rows: 1). Not a bug: the client row counts every lead, the rows
  under it only count leads carrying ad attribution, and Connie Harris
  (2026-10-02) has none — `pull_b2b_attribution` dry-run confirms GHL holds no
  ad source for her contact. The drawer now prints a note under the campaign,
  ad set and ad tables whenever the rows add up to less than the total
  ("Not tied to any campaign: 1 lead…"). The rollup itself is unchanged —
  unattributed events are still never spread across ads.

## 2026-10-02 — Creative hub: folders, codes, Facebook history

- **Codes come from where a creative is filed.** Categories (fixed, in
  `CATEGORIES`, `src/lib/creative-key.ts`): `AI` AI image · `TH` talking head ·
  `UGC` · `VO` voiceover. Inside a category, optional **folders** (table
  `creative_hub_folders`; the slug is the first word of the name, upper-case,
  and never changes). Code = `AI/SLOP/001` or `TH/004`: category, folder slug,
  running number per folder (`nextCode`). Moving a creative gives it the next
  number in its new place; a category's first folder can pull in everything at
  the category root (`move_root`) — a category either has folders or it doesn't.
  The Library opens on a **Folders** view (category tabs → folder chips →
  cards), with tick-to-select and a bottom bar to file several at once.
- **Ads are bound by id** (`creative_hub_links`), not by name. The GET matches
  an ad by saved link → code at the front of its Meta name → pooled name, and
  saves new name matches as links. So the Meta name can be changed to
  `<code> <title>` (shown as "Name in Facebook" with Copy) without losing
  history. **Automatic renaming in Meta is built but dormant:** the shared
  token only has `ads_read`; set `META_MANAGEMENT_TOKEN` (a system-user token
  with `ads_management`) and the "Rename in Facebook" buttons go live
  (`/api/creative-hub/push-names`, also run after a save / bulk filing).
- **Tags** (free text on the entry) carry what a creative is made of and its
  angle — `hook-1, body-2, garbage-leads, $1-down` — searchable and shown as
  chips. The owner chose dumb codes + tags over encoding the recipe in the code.
- **B2B filed on V1 (28 coded):** AI/SLOP/001–011 (= AI Slop 1–11, titled from
  the PDF), AI/REALISTIC/001–003 (= Realistic Image 1, 2, 6), TH/001–007 (Hook
  1–5 Body 1, Hook 2 Body 2, Hook 2 Body 3; the four extra hooks got entries
  with their scripts), UGC/001–005, VO/001–002. Left **Uncategorised**: the
  February statics "Ad 1–6", "Winnner (Ad 2) V2", "New Engagement Ad" — the
  owner's call what they are. Nothing was renamed in Meta yet (22 ads still
  carry the old names; the hub flags them).
- **Facebook history pulled into V1 (owner's go-ahead):** every day from
  2026-02-10 to 2026-08-13 through `/api/b2b-ad-spend/sync-all` (145 days with
  data, 670 ad rows), so the B2B hub and timeline run from February. B2B
  **All Time** ad spend is ~$5,800 higher as a result; the Martial-Arts
  campaigns (Nov–Dec 2025) were deliberately left out. Then the whole range was
  re-pulled after fixing the lead count (next bullet).
- **Meta lead count was doubled** in the B2B sync (`lead` total + its parts
  summed); fixed in `b2b-ad-spend/sync-all` and re-pulled. The **client sync
  has the same bug and is untouched** (task chip raised; changes Campaign
  Overview numbers for clients, needs the owner). The hub shows Meta's count as
  "Leads (Facebook)" beside CRM leads — the only lead figure for pre-tracking ads.
- **Attribution finding (not a bug):** CRM credit is first touch. "AI Slop 3"
  read 0 leads because Bruce Sherritt first clicked AI Slop 1 and converted via
  AI Slop 3 (Meta credits the latter), and the other Meta "lead" was a flagged
  fake. B2B leads carry **no `last_touch`** (0 of 19; client leads do) — the
  B2B webhook only reads first touch. Pending the owner: capture last touch for
  B2B and add a First/Last toggle to the hub.
- **Possible lost instant-form leads:** several B2B ads carry a lead form
  (`lead_gen_form_id 1075823084847034`); Meta reports 6 on-Facebook leads since
  Sep 27 with no matching GHL contacts. The read token cannot open the form's
  leads. Flagged to the owner to check Leads Center.

## 2026-10-01 — Creative & Copy Hub (new top-level menu)

One place for every creative: the image/video, the copy, when it ran, and what
only we know about it (prompt, script, what's in the background). New sidebar
section **Creative & Copy Hub**, split **B2B** (Tomsi Media's own ads) and
**B2C** (clients), each with **Library**, **Timeline** and the **Creative
Leaderboard** — which moved here out of the Clients Dashboard and TM Dashboard
(old URLs and saved nav positions follow it).

- **A record is a creative name**, the same key the leaderboard pools on
  (`src/lib/creative-key.ts`, extracted from the leaderboard route). B2C ignores
  word order across clients as before. **B2B matches in order** — one account,
  and "Hook 1 Body 2" / "Hook 2 Body 1" are different ads made of the same
  words. The B2B leaderboard uses the ordered key too (no current rows change).
- **Assembled from three places** by `GET /api/creative-hub?scope=b2b|b2c[&client_id=]`:
  `ad_campaigns` (level `ad`: days delivered → runs, spend, where it ran) ·
  Meta (cached in `creative_hub_meta`) · `creative_hub_entries` (ours).
  Outcomes are first-touch, all time, via `rollupFunnelByAd` — same counting as
  the leaderboard (B2B counts every demo booked; B2C is unchanged, pending-only).
- **Nothing is stored — media comes straight from Meta** (owner's call, to avoid
  storage cost). `src/lib/creative-hub.ts` asks Meta by **ad id** in batches of
  50 (`META_ACCESS_TOKEN`; verified it reads every client account, not just
  Tomsi's). Per ad: headline, primary text, status, shareable preview link, the
  image, and for videos a **playable source** — so videos play inside the hub.
  - Only the ad-account video (`object_story_spec.video_data.video_id`) is
    readable; the page copy (`creative.video_id`) returns "(#10) no permission".
  - `thumbnail_url` is often the **page's profile picture**, not the ad
    (`/t39.30808-1/`). It is dropped when it is; the grid falls back to
    `image_url` / the video poster.
  - CDN links expire after ~4–5 days. Rows older than 20h refresh in the
    background, older than 72h block the load (`REFRESH_HOURS` / `EXPIRED_HOURS`).
    First ever load of B2C took ~14s; cached loads ~1.5s.
  - The copy stays on the cache row, so it survives an ad being deleted in Meta;
    the picture does not.
- **"Live"** = Meta reports ACTIVE for an ad of that creative that delivered in
  the last 3 days; with no Meta answer, delivery in the last 2 days stands in.
- **Timeline** = delivery days from `ad_campaigns`, gaps of ≤2 days bridged.
  By campaign (expand for its creatives) or by creative. A manual launch date
  shows as a diamond. It does not use Meta's on/off activity log.
- **Ads that are on but haven't served** (added same day, after "AI Slop 5" was
  missing): the spend sync only sees ads with an impression, so an active ad
  with zero delivery never reached `ad_campaigns`. The hub now lists the ads of
  every campaign that ran in the last 30 days (`listCampaignAds`, 15-min memory
  cache) and adds the **ACTIVE** ones it didn't know — shown as Live, "No
  delivery yet", sorted to the top. Paused never-served ads are skipped: client
  accounts are full of them. An ad in a brand-new campaign with no delivery at
  all is still invisible until its first impression.
- **Entries with no ad yet** show as "Not launched" (drafts). Name the ad exactly
  the same in Meta and the preview + results attach on the next sync.
- **Uploads were deliberately not built** — a "source file link" field instead.
- **Access:** new features `creative_hub_b2b`, `creative_hub_b2c`
  (Settings > Users). Restricted accounts don't see the hub until granted. The
  leaderboards keep their old rule (`creative_leaderboard`, plus `b2b_tracking`
  for the B2B one).
- **Schema:** `supabase/migrations/add_creative_hub.sql` — applied to **V1 and
  V2** on 2026-10-01 (two new tables, additive).
- **B2B content loaded (V1 only):** 22 entries from the owner's "B2B Ad
  Scripts" PDF — UGC 1–2, Voiceover 1–2, AI Slop 1–11, Hook 2 Body 1–3, the
  Campaign V1 hook/body bank, and three unused UGC prompts. AI Slop 7 and 8 were
  matched to their prompts by looking at the live images; AI Slop 5, 9, 10, 11
  and the three UGC prompts are not launched. "Realistic Image 1/2/6" had no
  prompt in the PDF.
- **V2** has no ad-level rows in `ad_campaigns`, so its hub is empty apart from
  anything typed in — a V2 data-session matter.
- Not verified in a logged-in browser (no session available to the code
  session): the sidebar wiring. The library, drawer, video playback and
  timeline were checked against real V1 data; save/rename/delete against V2.

## 2026-09-30 — B2B Campaign Overview: KPI-based State, demo counts, funnel rates

Everything here is gated to the internal Tomsi Media row (`clientId` lock in the
components, `is_internal` check in the routes). **The client (B2C) dashboards
are untouched** — the owner asked that nothing B2C change without being asked
first. One B2C finding left alone on purpose, see the end.

- **Why "Excellent" was wrong.** `campaign-overview` scores each row against the
  portfolio *median*. With one row the median is the row itself, so Tomsi Media
  always read Excellent / Healthy. The B2B row is now judged against fixed
  targets in `B2B_KPI_TARGETS` (`src/lib/kpi-targets.ts`), owner-set:
  CPL ≤ $70 · cost per demo **booked** ≤ $90 · CTR ≥ 1% · CPC ≤ $2.50 ·
  landing → booking ≥ 5%.
- **State** (replaces Rank; the right-hand Overall column is dropped for B2B):
  Excellent ≥ 25% better than target on every KPI, On Target = at target,
  Off Target = up to 25% worse, Critical = worse than that; any Critical KPI
  makes the row Critical. Hold = fewer than 5 leads — except an entity that has
  spent ≥ 2× the CPL target with a critical cost per lead, which is Critical.
  The same State shows per campaign / ad set / ad in the drawer tables.
- **Demos were undercounted (1 instead of 11 in September).** A show / no-show
  flips the booked row in place, so counting `appointment_booked` alone gives
  only the demos still pending. B2B now counts pending + shown + no-showed, in
  `campaign-overview`, `client-ad-breakdown` and `creative-leaderboard`
  (`rollupFunnelByAd({ bookedIncludesResolved })`, default off) and the Goal
  Tracker. Sep: $2,145 ÷ 11 = ~$195 per demo (was $2,145 ÷ 1).
- "Appointment" → "Demo" across the Tomsi views (tables, drawer, tiles, nav,
  leaderboard, goal tracker, heat map caption).
- **Funnel Stats:** added Landing → Calendar and Calendar → Booking rates
  (`b2b-metrics`), and a KPI flag on Landing → Booking (5% floor). "Bookings" is
  the thank-you page visit count.
- **Page-visit backfill — not done, blocked.** Tracking only began 2026-09-25.
  Meta only has ad-driven landing page views (187 for Sep 8–24) and the token
  cannot read pixel stats; the GHL API lists funnels but exposes no page-view
  stats. Calendar page visits before Sep 25 exist only in the GHL funnel Stats
  screen. If the owner reads those numbers off, they can be loaded.
- **Left alone (B2C):** the client Campaign Overview / Ads tab has the same
  pending-only appointment count. Not changed — needs the owner's say-so.

## 2026-09-30 — Meta report: landing→booking KPI and ad on/off history

- **Landing page → booking KPI** (owner's target: never below **5%**, aim for
  **7–8%**). Each account-summary window prints the rate with BELOW FLOOR /
  ABOVE FLOOR, BELOW TARGET / ON TARGET, and the KPI line in the AI style block
  carries the same numbers (`LANDING_TO_BOOKING_KPI` in `meta-report.ts`).
  Rate = `visit_thankyou` ÷ `visit_landing` from `b2b_events`, the same
  definition as the dashboard's `landing_to_booking`. Page-visit tracking only
  began 2026-09-25, so L30 and L7 are identical until 30 days have passed — the
  line prints "visits tracked from <date>" to make that visible.
- **Section 5, ad on/off history.** From Meta's account activity log
  (`/act_…/activities`, 180-day lookback): per ad — created, first delivery,
  every turn ON / turn OFF with the time (report timezone) and who did it, plus
  ad set / campaign switches for the ad sets and campaigns in the report. Meta
  logs a switch in steps (Active → Pending process → Inactive); only settled
  states count. If the log is refused the section says so and the report still
  builds. The AI block tells the reader to check live-days before judging L7/L3.

## 2026-09-28 — B2B: one-call demo model, reconciled Sep history, live attribution

- **Cutoff.** The two-call (intro → sales call) process ended in early September.
  Michael Fischer's demo on **2026-09-09 is the first demo**; everything from
  there on is a demo (`sales_call_booked` / `sales_call_shown`). The August rows
  (13 `intro_booked`, 8 `intro_shown`, seeded weekly totals with no names) are
  genuine intro-era records: keep them, but they are **not demos** and reports
  should ignore intros going forward. Do not re-derive this cutoff from the data.
- The B2B webhook now remaps any incoming `intro_booked`/`intro_shown` to the
  demo types (GHL was still tagging some bookings "intro"); `booked_by` accepts
  `client` as an alias of `self`.
- **Guarded data-cleanup tool** (`/api/admin/data-cleanup`, run via
  `node scripts/run-cleanup.mjs <op> [--apply]`, dry-run by default, capped, only
  named ops; a Bash allow rule in `.claude/settings.json` covers that command).
  Ops used today: `relabel_intros_to_demos`, `dedupe_bookings` (blank-ID copies
  of ID-carrying bookings), `reconcile_b2b` (Aug back to intros + the Sep demos
  the tracking missed: Alexi, Zahra, Thomas/Cathleen shows, Cathleen close
  $1,000), `mirror_tomsi_demos` (same demos into the Tomsi client `events`
  mirror, final state, keyed on the appointment ids), `pull_b2b_attribution`.
  The auto-mode guard blocks the `--apply` step for the assistant; the user runs it.
- Sep ledger (owner-confirmed): 9 demos, 4 showed (Michael, Alexi, Thomas,
  Cathleen), 5 no-shows (Zahra, Robin, Derick, Monica, Bryan), 2 closes (Alexi $0,
  Cathleen $1,000).
- **"Demos Booked" = every demo booked in range** (pending + shown + no-showed),
  since a show/no-show flips the booked row in place. Applies to every client
  dashboard; also fixed CP Demo Booked and Appts To Take Place.
- **B2B attribution.** `GHL_API_KEY_B2B` = Private Integration token for the
  Tomsi Media sub-account (location `jdBERcRjjBJ8dkPT9AOu`); `GHL_API_KEY` only
  reaches the client account. This funnel passes Meta's numeric ids through the
  UTM slots (`campaign` = campaign id, `utmTerm` = ad set id, `utmContent` = ad
  id; `adId`/`adSetId` are null) — `mapGhlAttribution` now reads them from there.
  Attribution is pulled **live** in the B2B webhook (4 s cap, best-effort) and
  also flows into the Tomsi mirror; `pull_b2b_attribution` backfills blanks.
- B2B dashboard refresh bugs fixed: section now initialised from the URL on
  first render; stale metric/campaign responses cancelled; Tomsi tables wait for
  the client lock; `tomsiView` defaults to the merged dashboard. Default window
  This Month; "Week Before" preset removed. ROI tile was a hardcoded placeholder.
- Weekly breakdown: calendar weeks Mon–Sun attributed to the month of their
  Monday; full funnel columns; month row recomputes rates from totals.
- Report wording: "kept intro" → "kept demo" everywhere (report + JSON keys);
  `META_KEPT_INTRO_EVENT` still honoured, `META_KEPT_DEMO_EVENT` preferred.
- Pending: the AI "reporting style" block for the Meta report (needs the owner's
  KPI targets: cost per kept demo, CPL, CTR/CPC).

## 2026-09-30 — Client onboarding script

`node scripts/onboard-client.mjs --name "<Client Name>" --account act_<id> [--backfill 30] [--dry-run]`

Does the two things a new client needs on V1: adds the `clients` row (live) and
clones the live Make scenario **7137679** ("CCM - Meta Spend → D and B
Construction", team 875675, folder 356178) as `CCM - Meta Spend → <Client
Name>` with the new `client_name` + `account_id`, same 07:00 daily schedule,
switched on. `--backfill N` calls V1 `ad-spend/sync-all` for the last N days.
Idempotent: skips the row / scenario if they already exist. The Meta token
comes from the template blueprint, so it never needs re-entering.

GHL workflows are the client's own — not part of this script.

Make note: `.env.local` `MAKE_TEAM_ID` (6337002) is the **organization** id;
the team the scenarios live in is 875675.

---

## 2026-09-23 — Funnel engagement tracking (visits + VSL/pre-call watch)

- New event types `funnel_visit`, `vsl_watch`, `precall_watch` + `progress_pct`
  column on `events` and `b2b_events` (migrated V1; V2 events-only, no b2b there).
  Both webhooks accept them; the B2B intake mirrors them into the Tomsi client.
- Video host is **YouTube** (not Wistia). Watch % comes from the YouTube IFrame
  API in a page snippet, fired to a public Make webhook that forwards to
  `/api/webhooks/b2b` with the auth header (secret stays server-side).
- Make scenario **7570422 "CCM - Funnel Engagement → Supabase"**, hook
  `https://hook.eu1.make.com/23vinkmkc69vaypunak8b7dykqd4qiik`. Snippet saved in
  the session scratchpad as `tomsi-funnel-tracking.html`.
- **User to-do in GHL:** paste the snippet into the funnel page; embed the YT
  videos with `id="vsl"` / `id="precall"` and `enablejsapi=1`; make the funnel
  link carry `?cid={{contact.id}}`.
- Not built yet: dashboard KPIs/correlation (show/close by watch depth) — deferred
  until real data flows.

# Project Notes — running log

Append-only log of decisions and state that isn't obvious from the code or git
history. Newest entries at the top. Read this before starting work; add to it
when you make a call that a future session would otherwise have to re-derive.

---

## 2026-11-16 — Follow-up calls from the Calls panel go onto Google Calendar

> **2026-11-24:** three kinds of call (`src/lib/call-kind.ts`), read from the
> event title: **sales call** (booking tool), **follow-up** (`<Name> | Follow-up
> call`, booked here *with* an email — the person is invited), **dial** (`<Name> |
> Dial`, booked *without* an email — a reminder to ring them). On the calendar
> task rows (`origin = 'calendar'`) the kind is stored in `priority` (1/2/3) —
> those rows never sit in the ABCDE columns, and a schema change was avoided
> because V1 migrations are blocked from sessions. Booking writes the
> non-negotiable row at once, keyed as the sync keys it; the sync leaves rows
> under 12 hours old alone while Google's feed catches up. The Calls panel can
> **delete** a call (`DELETE /api/calendar/event`, bridge `delete_event`) — off
> Google Calendar and off the non-negotiables; repeating events are refused.
> The script needs `authorize()` run once in the editor for the Calendar permission.
>
> **Change a call's time** (2026-11-24): click a call in the Calls panel → date +
> time → `PATCH /api/calendar/event` → bridge `move_event` (keeps the length,
> refuses repeating events). Google's private feed lags hours, so a moved or
> deleted call leaves its old task row behind **hidden** (`scope = 'skipped'`,
> `notes = 'moved:<new ISO>'` or `'deleted'`) — `src/lib/call-moves.ts` applies
> those markers to every feed read (Calls panel and the non-negotiables sync,
> both now parse ±14 days so cross-day moves show). A marker stays while the
> feed still has the old copy, then the sync's cleanup removes it.

The Task Board's Calls panel has **+ Follow-up call** (name, date, time,
length, optional guest email, note). It posts to `POST /api/calendar/event`,
which calls the Apps Script bridge's new `create_event` action
(`scripts/google-docs-bridge.gs`) — the event lands on the default calendar of
the Google account the script runs as, titled `<Name> | Follow-up call`, and a
guest gets Google's invite. The app still holds no Google credentials; the
calendar feed stays read-only. That title shape is what the booking tool uses,
so the non-negotiables strip picks the person's name out the same way, and a
follow-up counts as a call there even with no guest or meeting link.

**Needs the deployed script updated once** (paste the new `.gs`, Deploy →
Manage deployments → edit → New version, which keeps the same /exec URL, and
approve the Calendar permission). Until then the panel says the Google link
needs its one-time update (the old script answers "unknown action").

---

## 2026-10-13 — Health Tracker: Whoop connection

Fifth tab, **Whoop**: recovery, HRV, resting HR, SpO2, skin temp, sleep (hours,
performance, efficiency, consistency, stages, naps), strain, calories and
workouts, one row per day, shown by week. Read-only — Whoop is the source.

**Connection is OAuth, the first in the app.** `/api/whoop/connect` sends the
browser to Whoop with an 8-char `state` in an httpOnly cookie; `/api/whoop/
callback` checks it, exchanges the code, stores tokens in `whoop_connections`
(server-side only, never returned), fetches the profile, pulls 90 days and
bounces to `/dashboard?whoop=connected` (the tracker reads that, opens the tab,
strips the query). Redirect URI is built from `x-forwarded-proto/host` behind
Railway, overridable with `WHOOP_REDIRECT_URI`. **The exact callback URL must be
registered in the Whoop developer dashboard**: `https://app.tomsimedia.com/api/whoop/callback`.

**Tokens rotate.** Access tokens last ~1h; a refresh returns a *new* refresh
token and kills the old one, so a refresh is written to the row immediately and
two syncs must never run at once — `sync_started_at` is a 2-minute lock
(`runSync` throws `busy`). A dead refresh token (400/401 on refresh) sets
`last_error` to "reconnect" wording; the tab shows a reconnect link.

**Day rule.** A Whoop *cycle* runs wake→wake. The day is the local date of the
cycle's start (its `timezone_offset` applied), so last night's sleep sits on
this morning. Recovery and sleep attach to the day by `cycle_id`, workouts by
their own local start date. `assembleDays` in `src/lib/whoop.ts` is pure and
checked against fixtures (the scratchpad test covered timezone edges, naps,
pending scores, week grouping). `sleep_hours` = in-bed minus awake, main sleep
only; naps are separate. `scored=false` rows are kept and rewritten next sync.

**No scheduler.** The tracker syncs on open if the last sync is >3h old, plus
"Sync now" and "Pull the last 6 months". Routine sync re-reads the last 10 days
because Whoop re-scores recent days. Rate limit is 100/min, 10k/day — a 90-day
pull is ~15 calls.

**Weekly roll-ups** (`whoopWeeks` in `src/lib/health-tracker.ts`, client-safe)
key by the Monday of the day's week and appear on the calendar's big week cards
(Recovery / Sleep / Strain), in Progress (five tiles + five charts), and in the
share export under `whoop.weeks[]` alongside `whoop.days[]`.

Env: `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` — set locally; **must be added to
the V1 Railway service** (V2 can go without: the tab says "not set up"). The
secret was pasted into a chat on 2026-10-13; rotate it in the Whoop dashboard
when convenient. Migration `add_whoop.sql` applied to V1 and V2 on 2026-10-13.

Disconnect deletes the connection row but keeps `whoop_days` — history is the
user's, and reconnecting fills in from there. Not built: revoking at Whoop's end.

---


## 2026-09-25 — Meta B2B report reshaped to the Hormozi-AI paste spec

> **Later the same day: Slack dropped.** The user decided against a Slack bot,
> so the report is now **on demand**: `GET /api/meta-b2b-report` (session auth
> or bearer secret; `?format=json`, `?download=1`) behind a **"Meta report"**
> button next to the date picker on the TM Dashboard. `src/lib/slack.ts`, the
> cron route and its bypass entry are gone; Make scenario 7581936 is **stopped**
> (not deleted) in case a schedule is wanted again. Only `META_ACCESS_TOKEN` is
> needed now. On 2026-09-25 (with the user's go-ahead) it was copied from Make
> scenario 7112516's query string into `.env.local` and the Railway **dashboard
> v1** variables. The route is in `BYPASS_ROUTES` because it checks session or
> secret itself.
>
> **Per-ad kept intros are N/A on V1 today** (`kept_intro_source = none`): the ad
> account has **no custom conversions** at all (so no "Schedule Kept"; the pixel
> does fire 28 unnamed `fb_pixel_custom` events/30d), and `b2b_events` has no ad
> attribution — `admin/backfill-ghl-attribution` on `b2b_events` fails with 403
> "token does not have access to this location" because `GHL_API_KEY` is not for
> the Tomsi Media sub-account. Zero_intro_kill and Perf_vs_control_bad render
> **N/A** until one of: a "Schedule Kept" custom conversion in Events Manager,
> a GHL token for the Tomsi location (then run the backfill), or attribution
> custom data on the Tomsi New Lead workflow.

The report (see 2026-09-24) now has four fixed sections: **1. account / funnel
summary** per window (L30 / L7 / L3) in a paste-ready text block — spend, leads,
CPL, bookings, kept intros, closes, CAC, cash, ROAS, speed to lead, dials/lead,
pickup, show, close; **2. ad set table** per window; **3. ad-level table for L7
only** with the five flag columns; **4. creative map** — one line per ad with
format + headline + primary text pulled from the ad's creative in Meta.

- The GHL side comes from the dashboard: `src/lib/b2b-funnel.ts` reads
  `b2b_events` (leads, intro_booked = bookings, intro_shown = kept intros,
  sales calls, close + revenue = cash) and the Tomsi client's mirrored `dial`
  rows in `events` (dials, pickups, speed_to_lead_seconds). Window bounds are
  local days in America/New_York. Read-only; no schema change.
- Per-ad kept intros: GHL attribution (`b2b_events.ad_id` on intro_shown) when
  any exists in the 30-day window, else the Meta "Schedule Kept" custom
  conversion. `kept_intro_source` in the JSON says which. On V1 as of today
  there is **no ad attribution on b2b_events**, so it falls back to Meta.
- Real V1 numbers on 2026-09-25 (L30): 21 leads, 13 intros booked, 2 shown,
  1 close, $0 cash, 28 dials / 5 pickups. `speed_to_lead_seconds` is null on
  every Tomsi dial, so speed to lead prints "—" until GHL sends it; cash is
  $0 because no close row carries revenue.
- Flags are always on L7 (`META_FLAG_WINDOW` removed). Meta-reported leads are
  shown alongside GHL leads when they differ.

---

## 2026-09-24 — Meta B2B prospecting report → Slack (Mon/Wed/Fri 08:00 ET)

`POST /api/cron/meta-b2b-report` (bearer `ADMIN_WEBHOOK_SECRET`) pulls ad-level
insights for the Tomsi Media ad account (`act_1080664784142903`) over three
windows — 30 / 7 / 3 days **including today** (America/New_York) — plus the
previous 7 days for the "what changed" bullets, and posts to Slack: a summary
message (bullets + flagged ads), then `report.md` (all tables) and `report.json`
(machine-readable, same data) in the thread. `GET ?format=json|md` returns the
report without posting; `POST {"dry_run":true}` builds it and returns the Slack
text. Logic lives in `src/lib/meta-report.ts`, Slack calls in `src/lib/slack.ts`.

- Scheduled by Make scenario **7581936** "CCM - Meta B2B Report → Slack"
  (team 875675, folder 356178): days Mon/Wed/Fri, 08:00 in the org timezone,
  which is America/New_York. It calls V1 only.
- **Env (V1 Railway service, not yet set as of 2026-09-24):** `META_ACCESS_TOKEN`
  (the same long-lived token the Make spend scenarios use), `SLACK_BOT_TOKEN`
  (bot with `chat:write` + `files:write`, invited to the channel) and
  `SLACK_CHANNEL_ID`. Optional: `META_REPORT_CAMPAIGNS` (comma-separated exact
  campaign names; unset = every campaign that served in 30d), `META_B2B_ACCOUNT_ID`,
  `META_KEPT_INTRO_EVENT` (custom-conversion name or full action_type; default
  finds a custom conversion named "Schedule Kept"), `META_FLAG_WINDOW` (30/7/3,
  default 7), `REPORT_TIMEZONE`. `SLACK_WEBHOOK_URL` works as a summary-only
  fallback (webhooks cannot attach files). Until the env is set the route
  answers 503 and the Make run shows an error — nothing else is affected.
- Leads = Meta's `lead` action (falls back to pixel + on-site lead parts).
  Kept intros = the "Schedule Kept" custom conversion's action_type. "First
  served" is the ad's `created_time`. Creative type is parsed from the ad name
  (UGC / VO / Static / Carousel / Video / AI).
- Flags follow the spec (eval floor $90 or 1,000 impr; zero-intro kill $135 and
  0 kept; CTR < 50% / < 25% of best 7d CTR with ≥ 250 impr; cost per kept ≥ 1.3×
  best 7d cost per kept with ≥ $180 spend). **Assumption:** an ad's own numbers
  are taken from the 7-day window, matching the "best ad in last 7 days"
  control; `META_FLAG_WINDOW=30` switches to cumulative 30-day numbers. Best-CTR
  control only considers ads with ≥ 250 impressions in 7d.

---

## 2026-09-21 — Task Board: Weekly Non-Negotiables

> **2026-09-22 (later):** sales calls from the connected calendar join the
> checklist. `POST /api/task-templates/calls` reads the week's events, keeps timed
> ones with another attendee or a meeting link (Gym, ISA Dials, SLEEP never
> qualify — on the first run it picked 2 of 51 events), and upserts one task per
> call with `origin = 'calendar'`, `external_key = cal:<user>:<uid>:<start>`
> (unique) and `starts_at`. The title is the person's name — the part of
> "Derick Garner | Custom Area Breakdown Tomsi Media" that matches an attendee.
> Open calls from today on that vanish from the calendar are deleted on sync.
> The browser sends each day's timezone offset so calls land on the user's own
> day. `isNN(t)` in TaskBoard covers both kinds. Live counts now come from the
> item's name, not a stored setting; the strip's order is the templates' order
> (drag in the editor), with calls after them by time.

> **2026-09-22:** non-negotiables no longer sit in the ABCDE columns (the user
> found they crowded out real prioritisation, and one became the frog). They
> render in their own checklist strip above the board — chips for the day in Day
> view, a template × weekday tick grid in Week view — and are excluded from the
> columns, the frog, the day's done count and the day strip. Their letter is no
> longer shown or edited. Their day is locked: they are done that day or not.

Recurring weekly tasks. A **template** (`task_templates`: title, letter/level,
`days` 1=Mon…7=Sun — empty means once, any day that week — and an optional
`count_source`) is turned into ordinary `tasks` rows each week by
`POST /api/task-templates/materialize`, called by the board for the week in view.

- Each copy carries `template_id` + `template_date` (its **slot**). A unique index
  on the pair makes generation idempotent and means a copy that is moved (its
  `task_date` changes, its slot does not) is never generated again.
- Removing a copy from the board sets `scope = 'skipped'` rather than deleting it,
  for the same reason. Skipped rows show nowhere.
- Only the current week and later are generated, and never days before the
  template was created — past weeks are history, not back-filled.
- Editing a template changes only open copies dated today or later; changing its
  days deletes open future copies on days no longer chosen.

**Live counts** (`GET /api/task-templates/counts`) place each Tomsi Media B2B
contact by their latest event: lead → leads to call; intro_booked < 48h → triage
call booked; intro_booked or sales_call_booked ≥ 48h with nothing after → no-show;
sales_call_shown with no close → no-close. The payloads carry **no appointment
time**, only when the event arrived, so the 48-hour upcoming/no-show line is an
approximation. If GHL ever sends the appointment start, use it here.
First run on V1 (2026-09-21): 12 leads, 2 triage, 1 no-show, 0 no-closes.

---

## 2026-09-09 — Calendar reads Google via a private iCal link, not OAuth

The calendar is a **panel inside the Task Board**, not its own tool — a "Calls"
button in the board's date bar opens it beside the columns, following whichever
day is in view (user's call, 2026-09-09; make it a tool again only if asked).
`CalendarView` takes `embedded` + `date` props and hides its own date navigation
when the board supplies them. The user pastes their Google Calendar
**"Secret address in iCal format"** into the tab; it is stored in the new
`calendar_feeds` table (migrated on V1 and V2) and read **server-side only** —
that URL grants read access to the whole calendar, so it is never sent back to
the browser. `/api/calendar` returns only `id`, `label` and any fetch error.

OAuth was considered and rejected for now: it needs a Google Cloud project and a
consent screen, and this is a single-user read-only view. If multiple team
members ever need their own live calendars, that is the upgrade path.

`src/lib/ics.ts` is a dependency-free RFC 5545 reader. It handles TZID wall-clock
times (offsets probed via `Intl`, no tz database), all-day events, RRULE
DAILY/WEEKLY/MONTHLY/YEARLY with INTERVAL/COUNT/UNTIL/BYDAY, EXDATE and
RECURRENCE-ID overrides, and skips CANCELLED. Two traps worth remembering:
all-day events sit at **UTC midnight** while the day window is **local**, so they
must be matched by calendar date, not by instant; and occurrences are generated
over a window widened by two days so events spanning a boundary are not lost.
Verified against a synthetic Google-style feed covering all of the above.

---

## 2026-09-07 (later still) — Multiple plans; monthly calendar

**Diet and Split became collections.** `diet_plan` is now
`{ plans: [...], activeId }` and `split_plan` is `{ programmes: [...], activeId }`.
Selecting a plan to look at and marking one *active* are deliberately separate —
you can draft next month's split without switching off the one you're running.

The normalizers migrate the older single-plan shape into a one-item collection on
read, so no data migration was needed and no SQL changed. Neither database had
real plan rows yet, but the path is there anyway.

Two things that will bite if these editors are touched again:

- **The number inputs hold their own text** (`NumCell`) so half-typed values like
  `12.` survive a keystroke. That means the editors *must* be keyed by plan id —
  `<DietPlanEditor key={plan.id}>`, `<ProgrammeEditor key={prog.id}>` — or
  switching plans leaves the previous plan's figures on screen. This was a real
  bug, caught before shipping.
- **Duplicating regenerates every nested id** (`cloneDietPlan`, `cloneProgramme`).
  A shallow copy would share meal/exercise keys, and editing the copy would edit
  the original.

Carbs and fat are per-plan opt-outs (`showCarbs`, `showFat`), defaulting to on so
nothing already entered disappears. When off they vanish from the targets, the
food rows and the meal subtotals. Calories and protein are always shown. Nothing
was ever *required* — blank has always stored as null.

Split gained a bulk "set every exercise to N × M" action, scoped to the selected
programme. Leaving one box empty changes only the other.

The calendar now defaults to a **monthly** view (four or five boxes — the whole
screen on a phone) with a Yearly toggle for looking back. Month navigation rolls
over the year boundary. Weeks are filed by the month their *Monday* falls in,
which is the same rule the year view already grouped by.

---

## 2026-09-07 (later) — Renamed to Health Tracker; diet plan + gym split added

Same feature, wider scope. Four tabs now: Calendar, Progress, Diet, Split.

**The view id is still `lift_tracker`, and so are the API paths (`/api/lift-log/*`)
and the tables (`lift_entries`, `lift_settings`).** Only the labels changed. The id
is written into saved nav state in localStorage *and* into every account's
`allowed_views`, so renaming it would silently revoke access. Not worth it.
`LiftTracker.tsx` → `HealthTracker.tsx` was the one rename made, since nothing
outside the import points at it.

Diet and split are documents on the user's existing `lift_settings` row
(`diet_plan`, `split_plan`, both jsonb). They describe *intent*, not history —
one standing plan you edit in place — so they are deliberately not versioned per
week the way the log is. If per-week plan history is ever wanted, that is a new
table, not a change to these columns.

Both editors autosave, debounced ~700ms, and the settings PATCH stores them as
sent rather than validating field by field (guarded only on shape and a 200KB
cap). The tool owns both ends of that shape; `normalizeDiet` / `normalizeSplit`
on the read side tolerate the empty `{}` every existing row starts as.

The JSON export now carries both plans; the CSV is still the weekly log alone,
since a diet and a split don't flatten into the same table.

Migration: re-run `node scripts/migrate-lift-and-access.mjs <v1|v2>` — the third
statement was appended to the same script, and all of it is safe to re-run. V2
done 2026-09-07.

---

## 2026-09-07 — Lifting Tracker + per-user feature access

Two additions, both additive to the schema.

### Lifting Tracker (Tools > Lifting Tracker, since renamed Health Tracker)

A software version of the "Lean Bulk Tracker" Google Sheet. One row per week,
keyed to that week's **Monday** — `lift_entries (user_id, week_start)` is unique,
so saving a week overwrites it rather than stacking duplicates. The calendar is
the input surface; the Progress tab reads back out of the same rows.

Exercises are per-user and editable (`lift_settings.exercises`, a jsonb array),
not hard-coded columns, so a second person can track different lifts. Loads and
reps live in `lift_entries.lifts` keyed by exercise **name** — renaming an
exercise therefore starts its history fresh, which is called out in the settings
UI. Units are labels only; changing kg→lb does not convert stored numbers.

Charts are hand-rolled SVG. There is no charting library in this project and one
line of data did not justify adding one.

**Sharing:** `lift_settings.share_token` powers `/api/lift-log/export?token=…`,
which returns the whole log as CSV (`&format=json` for JSON). It is in
`BYPASS_ROUTES` — the token *is* the credential — so it can be pasted into a
Claude project, or into a Sheet via `IMPORTDATA`. Off by default; turning it off
nulls the token and permanently breaks the old link.

### Per-user feature access

`profiles.allowed_views text[]` is the source of truth, **mirrored into the auth
user's `app_metadata`** on every write (`mirrorToAuth` in `/api/users`). The
middleware gates off that mirror, so enforcement costs no database round-trip on
the hot path.

`null` means *unrestricted*, and the column is left NULL by the migration. That
is deliberate: every account that predates this feature keeps exactly the access
it had, and V1 cannot be narrowed by deploying. Access only ever shrinks when an
admin ticks boxes in Settings > Users. Admins are never restricted.

Gating is in two layers — the nav hides what you can't open (`/api/me`), and the
middleware 403s the matching API prefixes (`API_GATES` in
`src/lib/feature-access.ts`). Adding a new gated view means adding it in both
places, i.e. one entry in `FEATURES` and one in `API_GATES`.

`/api/users` now **requires `is_admin`** — previously any signed-in user could
create an admin account. Checked before shipping: V1 and V2 each have exactly one
profile and it is an admin, so nobody was locked out.

Tools were already user-scoped (`tasks.user_id`), so "their own clean copy" needed
no new work beyond the tracker following the same pattern.

### Migration

`node scripts/migrate-lift-and-access.mjs <v1|v2>` — run once per environment.
V2 was migrated on 2026-09-07. **V1 must be migrated before the code deploys**,
or User Management breaks on V1 (its query selects `allowed_views`).

---

## 2026-09-13 — Tomsi Media dashboard rebuilt on the client dashboard

- Decision: rather than re-implementing every view against `b2b_*`, Tomsi Media
  is an **internal client** (`clients.is_internal`, created on V1 and V2). The B2B
  webhook and B2B spend sync mirror into `events` / `ad_spend` / `ad_campaigns`
  under it, and the Tomsi Media section reuses the client views locked to that
  id. Details in CLAUDE.md ("Tomsi Media (B2B) dashboard").
- Backfilled the existing real B2B rows into `events` (Maria lead; Michael
  Fischer demo booked/shown) and re-synced 30 days of B2B Meta spend into the
  client spend tables.
- **User to-do (GHL, Tomsi Media sub-account):** install the client-style
  All Dials and No Show workflows posting to the existing client Make webhooks
  with custom data `client_name = "Tomsi Media"` (plus `Phone Call Start Time`
  / `Call Duration` on dials). Without them, calling stats and no-shows stay
  empty for Tomsi.

## 2026-09-13 — B2B is a one-call process; intro stage removed from the views

- The user dropped the 15-minute intro. B2B funnel is now lead → demo booked →
  demo shown → close. Removed from B2B Tracking and the drawer: Booked Intros,
  Intro Show Rate, Cost per Intro, Straight to Demo, and the two intro funnel
  steps. Status/bottleneck logic, the campaign table's Demos/CP Demo/L2D columns
  and the AI context now key off `sales_calls_*`. Ingestion is untouched — the
  Intro Booked/Shown Make scenarios still exist and still accept events.
- **B2B leads are not reaching the dashboard.** Meta reports 10 lead-form leads
  on the new B2B campaign (8–12 Sept); one arrived (the manual test, 9 Sept).
  The Make New Lead scenario has run exactly once since the fix, so the GHL
  New Lead workflow is not firing for Meta lead-form contacts — a GHL trigger /
  filter problem, not ours. Client-side ingestion is healthy (20–40 dials/day).
- `GHL_API_KEY` returns 401 "Invalid JWT" (13 Sept) — likely rotated. Attribution
  refresh depends on it.
- **Self-booked vs team-booked demos.** `b2b_events.booked_by` (`self` | `team`,
  else null) added on V1 + schema/migration/runner; the B2B webhook stores it
  and `b2b-metrics` exposes counts and share-of-leads; two tiles on B2B
  Tracking. The Make `Sales Call Booked` scenario now sends
  `"booked_by": "{{1.customData.booked_by}}"` — **GHL must supply
  `booked_by` as custom data** (`self` when the trigger is the customer booking
  through the calendar link, `team` when booked manually). Until GHL sends it
  the tiles show "—".

## 2026-09-09 — All Make scenarios rerouted to app.tomsimedia.com (outage fix)

- **All funnel ingestion was down from the evening of 8 Sept.** 15 Make
  scenarios (client dials/leads/appointments/shows/no-shows/callbacks and all
  six B2B funnel ones) posted to `daring-creation-production.up.railway.app`,
  which no longer exists ("Application not found"). Make still reported every
  run as successful, so nothing looked wrong. 36 client runs (30 dials, 4
  appointments, 2 leads) on 9 Sept went to the dead address and are lost — the
  Make API has no replay endpoint; replay is UI-only.
- **Every scenario with a webhook URL — 27 in total — now calls
  `app.tomsimedia.com`.** Done via the Make API (blueprint PATCH). Make
  rate-limits at roughly 15 scenario edits a minute.
- One casualty of the bulk host swap: `CCM - Sales Call Territory Scoring`
  has a second HTTP call to GHL (`services.leadconnectorhq.com/contacts/…`)
  that was overwritten too; restored from blueprint version history.
- **The six B2B funnel scenarios had never worked.** Their HTTP module lacked
  `followRedirect` and `rejectUnauthorized` — Make's "Validation failed for 2
  parameter(s)" — so any real event errored and Make auto-disabled the scenario.
  Rebuilt the modules on the working All Dials structure. Do NOT copy the
  client module's filter ("Has call start time") into B2B: it silently skips
  every B2B event (run succeeds with 1 op, nothing sent).
- Three real B2B events (intro booked / intro shown / sales call booked, 9 Sept
  ~16:12–17:37 UTC) were consumed by the broken runs; they can be re-sent by
  replaying those runs in the Make UI.
- Third B2B fault: `b2b_events` had no unique index on `external_id`, so the
  webhook's upsert-on-appointment-id failed with Postgres 42P10 on every real
  event (Make still green). Added `b2b_events_external_id_key` on V1 directly;
  also in `schema.sql`, `migrations/add_b2b_external_id_unique.sql`, `migrate.mjs`.
- B2B timestamps were rendered in Make's org timezone with no offset
  (`formatDate(now; "YYYY-MM-DDTHH:mm:ss")`) and stored 4h early. All seven B2B
  templates now use `...ssZ`, matching the client scenarios. The one real row
  affected (lead, 9 Sept) was corrected by hand.
- Empty GHL ids (`customData.lead_id` / `appointment_id` absent) arrived as `""`
  and collided on the unique `external_id` from the second event on. Both
  webhooks now store `""` as NULL. The old partial index
  `b2b_events_external_id_unique` was dropped; `b2b_events_external_id_key`
  (plain unique) is the one that serves ON CONFLICT.
- **Client-side audit after the B2B fixes:** all client scenarios had the two
  HTTP params except `Agency Onboarding` (added). Appt Booked / Show / No Show /
  Callback stamped `occurred_at` with no offset (Make org time, UTC-4) → those
  events were stored 4h early. Templates now use `...ssZ`. **173 historical rows
  (166 appointment_booked, 7 callback_booked, Jun 19 → Sep 8) still carry the
  4h error** — identifiable by `raw->>'occurred_at'` having no timezone suffix;
  Applied 2026-09-09 with the user's go-ahead: `occurred_at + 4h` on exactly
  those 173 rows, each stamped `raw.tz_corrected = "+4h"` so it can't run twice.
- Meta's own "results" count is never shown as leads: removed the Results / CVR /
  Cost-per-result columns from the drawer ad tables. `ad_campaigns.leads` and
  `b2b_ad_spend.leads` still store Meta's number but nothing displays it; every
  lead figure on screen comes from GHL events.
- `CCM - B2B Cash Collected` (7111670) switched on 2026-09-09 at the user's request.
- `CCM - B2B New Lead` never received anything from GHL at all — the GHL
  new-lead workflow for the B2B account is not pointing at its Make webhook.

## 2026-09-09 — V1 moved to app.tomsimedia.com (old address kept)

- **V1 is now `app.tomsimedia.com`.** `dashboard.tomsimedia.com` still points at
  the same Railway service and must stay that way — client report links already
  sent out live on the old address and cannot be edited once they're out.
- Reason for the move: `dashboard` vs `dashboards` was one character apart from
  the V2 demo, which made it easy to hit the wrong environment.
- Both domains hold valid certificates on the `dashboard v1` Railway service.
- Updated to the new address: the hard-coded URL in `admin/run-b2b-migration`,
  and the `ccm-attribution-refresh` + `ccm-b2b-meta-spend` blueprints. **The
  live Make scenarios were not touched** — they still call the old address,
  which is fine while it stays alive, and they only change on re-import.

### If a custom domain sits on "Waiting for DNS update"

Railway can hang at `CERTIFICATE_STATUS_TYPE_VALIDATING_OWNERSHIP` with DNS
already correct and propagated. It stayed stuck for a day. **Deleting the domain
in Railway and adding it straight back** fixed it in minutes. The plan's custom
domain limit greys out the Custom Domain button but does not block a domain
that's already in the list — deleting one frees the slot to re-add it.

Railway's API gives the real status (the UI only says "waiting"):
`domains(projectId, environmentId, serviceId){ customDomains{ domain status{ certificateStatus dnsRecords{...} } } }`
on `backboard.railway.com/graphql/v2`.

---

## 2026-09-02 — Sales-call territory scoring (built, never wired up)

What it is: when a B2B sales call is booked in GHL, the prospect's targeting
info is turned into a scored Zip Tool territory session automatically, and the
worst-performing zip is written back onto the GHL contact for the sales team to
use on the call.

- Flow: GHL workflow → Make scenario **"CCM - Sales Call Territory Scoring"**
  (`make-blueprints/ccm-sales-call-territory.blueprint.json`) → `POST
  /api/admin/onboard` → back to GHL.
- Reads these contact custom fields: `targeting_radius` (miles, clamped 5–75,
  defaults to 35), plus **one** of `postal_code` / `zip_code_targeted` (one or
  two zips) / `zip_code_list` (explicit multi-line list). Writes the result to
  `worst_performing_zip_code`.
- Creates a row in `client_sessions` with **`client_id = null` on purpose.**
  These are prospects, not clients — the session stays unattached until someone
  links it to a client. Do not "fix" this.
- Session name is the prospect's **company** name, falling back to the person's
  name, then `Unknown` (changed 2026-09-02; Make now also sends
  `company_name` from `contact.companyName`).

### Status: dormant — nothing has ever run through it

- The blueprint ships with `REPLACE_WITH_YOUR_RAILWAY_URL` as the endpoint. It
  was never pointed at V1 or V2.
- Confirmed against both databases on 2026-09-02: **zero** sessions from this
  flow in either. V1 has no `client_sessions` rows at all; V2's 17 are all
  seeded and attached to clients.
- So it isn't a V1 or a V2 feature — it's environment-agnostic code waiting on
  someone to fill in the Make URL. Whichever URL goes in decides the
  environment.

---

## 2026-08-31 — Communication rules (read before replying)

- **Use as few words as possible.** This is the top rule — brevity outranks
  completeness.
- The user is **not a coder**. Never explain code, file paths, function names or
  implementation detail — it's noise to them.
- Don't narrate work in progress. Do it, then summarise the outcome.
- Report only: what changed (in plain language), what's still broken or missing,
  what needs them, and any number that will visibly move.
- Fewest words possible. No preamble, no recap of their request.
- Full rule at the top of `CLAUDE.md`.

## 2026-08-29 — V1 outranks V2, always

- Stated explicitly by the user: **V1 (`dashboard.tomsimedia.com`, real client
  data) is the priority by a wide margin.** V2 is a demo on synthetic data.
- Rule: never make a change for V2 that could negatively affect V1. If a change
  helps V2 and carries any risk to V1, **warn first and let the user decide** —
  do not execute on your own judgement.
- The trap this guards against: both environments deploy from `main`, so there
  is no such thing as a "V2-only" code change. Anything pushed for V2 lands on
  production the same minute.
- Databases are the exception to "everything is shared" — V1 and V2 are separate
  Supabase projects. Migrations are NOT applied by deploying: the build is plain
  `next build`, and the `.sql` files in the repo never execute. Each database has
  to be migrated explicitly, V1 with production-grade care.
- Recorded at the top of `CLAUDE.md` so it loads into every session.

---

## 2026-08-29 — Dropped the standalone zip-tool prototype

- Briefly moved the standalone `zip-market-tool` (`~/Downloads/zip-tool`) into
  `tools/zip-tool/`, then removed it — both folders sent to Trash.
- Reason: its scoring logic was already ported into the dashboard and extended
  there. `tools/zip-tool/src/lib/score.ts` (133 lines) is the direct ancestor of
  `src/lib/zip-score.ts` (242 lines); same for `lookup`→`zip-lookup`,
  `neighborhoods`→`zip-neighborhoods`, `ZipMap.tsx`.
- The live, wired-up zip features are in the dashboard: `src/app/api/zip-*`,
  `src/components/ZipTool.tsx` + `ZipMap.tsx`, `src/lib/zip-score.ts`,
  `src/lib/census.ts`. There is no separate zip app anymore.

## Context / setup

- **Repo:** `github.com/gzaballap-stack/dashboardsrepo`, branch `main`.
- **Deploy:** push to `main` → Railway auto-deploys both V1 and V2. No preview envs.
- **V1** = app.tomsimedia.com (real data, Supabase `fsebiwzgjenjwiyujexl`).
  dashboard.tomsimedia.com is the old V1 address and still works — keep it.
  **V2** = dashboards.tomsimedia.com (demo/mock data, Supabase `raboufpmctaeqgbrxppy`).
- **Session roles:** this (code) session changes code and pushes. A separate
  "V2 data" session owns V2 mock-data seeding/backfills via
  `POST dashboards.tomsimedia.com/api/cron/seed-daily`. Keep them separate.

## AI Campaign Chat

- Endpoint `src/app/api/ai-campaign-chat/route.ts` is built and wired into the
  Campaign Detail Drawer. Model: `claude-haiku-4-5`, called server-side.
- Blocked only on `ANTHROPIC_API_KEY` — needs an Anthropic Console account
  (console.anthropic.com), key added to `.env.local` locally and to Railway env
  vars for **both** V1 and V2. Usage-billed, no monthly fee.
- The route builds `context` from the client/campaign's own data; the model has
  no direct DB access and no API key is exposed to the browser.

## Recent direction (from git history)

- Make.com pipeline being consolidated: multi-module blueprints → single call to
  `*/sync-all` endpoints (`ad-spend/sync-all`, `b2b-ad-spend/sync-all`).
- B2B ad pipeline added down to ad-set / ad level.
- CSM Dashboard added (touchpoints, upsell/review tracking, at-risk detection).
- CARTO API key supported for basemap tiles.
- Synthetic `ad_campaigns` generated for V2 demo clients.

---

## 2026-08-31 — Ad attribution: measured the gap, built the ad-level funnel join

**Finding: attribution is a data gap, not a reporting gap.** Measured V1 directly:
**0 of 1,020 `events` carry any attribution** — no `campaign_id`, `adset_id`,
`ad_id` or UTMs. Same for all 37 `b2b_events`. Meanwhile `ad_campaigns` is fully
populated (532 campaign / 354 adset / 875 ad rows). Full spend, zero funnel
linkage — the join key is empty on every row. V2 is the same: 125,423 events,
none attributed.

The ingestion code was never the problem. `pickAttribution` /
`inheritAttribution` work and both webhooks call them; nothing feeds them.

**Root cause: the live Make scenarios are older than the repo blueprints.** Live
`lead` payloads carry 7 keys (`client_name, event_type, ghl_contact_id,
lead_email, lead_name, lead_phone, occurred_at`) — three of which the repo
blueprint doesn't even send. Different scenario, not a partially-filled one. The
blueprints still have the literal `REPLACE_WITH_YOUR_RAILWAY_URL` placeholder;
they were written and never imported.

Two gaps in series, neither of them code:
1. **Make** — import the updated blueprints, set the real Railway URL.
2. **GHL** — the workflows must populate the custom data fields the blueprints
   read (`Ad Platform`, `Campaign ID`, …). Importing without this yields keys
   with empty values. Only the **New Lead** workflow strictly needs them —
   inheritance covers the rest.

**Blueprint regression caught and fixed.** Every event blueprint was missing
`lead_name` / `lead_email` / `lead_phone`, and the appointment ones were missing
`external_id` (which `/api/webhooks` upserts on, and which the booked→show flip
depends on). Importing them as-is would have *removed* fields V1 currently
receives. Added, mapped to `1.full_name` / `1.email` / `1.phone` /
`1.calendar.id`. **These GHL field names are inferred from the LeadConnector Make
app, not verified against the live scenario — check them in Make before
importing.**

The `REPLACE_WITH_YOUR_RAILWAY_URL` placeholder was deliberately left alone:
hardcoding V1's URL would mean an accidental V2 import pipes demo data into
production.

**Built: ad-level funnel rollup.** `src/lib/ad-funnel.ts` — `rollupFunnelByAd()`
groups real CRM events by `campaign_id`/`adset_id`/`ad_id` and returns
leads/appts/shows/no_shows/closes/revenue; `funnelRates()` derives cost-per-stage
and ROAS. Wired into `client-ad-breakdown` (B2C), `b2b-adsets` and `b2b-ads`
(B2B). The drawer's Ad Sets / Ads tables gained Leads, Appts, Shows, Closes,
Cost/Lead, Cost/Appt, ROAS.

- Meta's `ad_campaigns.leads` is kept separate and relabelled **"Meta Results"** —
  it counts what Meta saw, not what reached the CRM. They rarely agree.
- B2B maps `intro_booked`→appts, `intro_shown`→shows, `close`→closes.
  `sales_call_*` are downstream of the intro and are deliberately not folded in,
  to avoid double-counting one contact.
- Events with a null id at the requested level are skipped, never spread — that
  would invent attribution that isn't there.
- The join degrades to a zeroed funnel if it throws, so the spend table still
  renders. V2 currently has no `b2b_events` table at all, which would otherwise
  have 500'd both B2B routes.

**Everything renders zeros until the Make/GHL side is wired.** That is expected,
and is the point of doing it now: the moment attribution flows, it shows up.

**Also found:** V1 has no `show`, `no_show` or `closed` events at all — only
`lead` (248), `dial` (623), `appointment_booked` (142). So "which ads drive
closes" has a second blocker independent of attribution. B2B does have `close`.

---

## 2026-08-31 — GHL already had the ad attribution all along

**The whole B2C attribution problem was solved by reading GHL instead of
reconfiguring it.** GoHighLevel stores campaign/ad-set/ad IDs on the *contact*,
including for Meta Instant Form leads that never touch a landing page. No pixel,
no Meta App Review, no CAPI, no workflow custom-data, no Make changes.

Verified against V1 production: **307 of 310 contacts carry full attribution**;
the 3 misses are contacts deleted in GHL. Dry run says **1,156 of 1,159 events
would be attributed** — i.e. essentially all of V1's history, retroactively.

Sample of what GHL returns per contact (`attributionSource`):

```
campaignId  120246290176920347   campaign   Tomsi Media | Qualified Estimates | 05/13/26
adSetId     120251389263680347   utmMedium  Chattanooga 50 Miles (Radius) | Feeds, Stories, Reels
adId        120251389263650347   utmContent Bathroom Script 12
```

### Access

- `GHL_API_KEY` in `.env.local` — a **sub-account** Private Integration token
  (`pit-…`) with `contacts.readonly`.
- **Agency-level** private integrations do *not* offer contact scopes; only
  company scopes (companies/locations/SaaS/snapshots/users/…). A token made
  there returns 401 `not authorized for this scope` on everything except
  `/locations/{id}`. Create the integration *inside* a sub-account.
- The legacy per-sub-account API key (Settings → Business Info, a JWT) still
  reads contacts on API **v1** (`rest.gohighlevel.com/v1`) but is being gated
  behind a paid plan. Private Integrations are the supported path.
- One token turned out to read contacts across all nine dashboard clients.

### Built

- `src/lib/ghl-attribution.ts` — `fetchGhlAttribution()` + `mapGhlAttribution()`.
  Field spelling varies by sub-account (`utmCampaign` vs `utm_campaign`), so
  every read goes through a multi-name `pick()`. Retries 429 with exponential
  backoff and honours `Retry-After`.
- `src/app/api/admin/backfill-ghl-attribution/route.ts` — `POST` with
  `{ dry_run, table, limit, only_missing }`. **`dry_run` defaults to true**;
  nothing writes unless explicitly `false`. One lookup per *contact*, not per
  event (1,159 events → 310 calls). Added to `BYPASS_ROUTES`.

### Gotchas

- GHL 429s readily. Concurrency 3 + a 200 ms pause between batches + backoff took
  failures from 37 → 0 (rate-limit ones).
- `adset_name` / `ad_name` come from `utmMedium` / `utmContent`, which is this
  portfolio's ad-naming convention, not a dedicated GHL field. **The IDs are
  reliable; the names are best-effort.**
- Uses `attributionSource` (first touch), matching the first-touch model
  `lib/attribution` already applies downstream.

### Still open

- Backfill has **not been run against V1** — dry run only, awaiting the go-ahead.
- New events still arrive unattributed. Preferred fix is scheduling this route
  with `only_missing: true` rather than touching `/api/webhooks`, which is live
  production ingestion.
- Two credentials were exposed in chat during this work (a v1 JWT and a
  `pit-` token) — both should be rotated.

---

## 2026-08-31 — Creative leaderboard + attribution health

Two additions beyond parity with Hyros.

### 1. Cross-client creative leaderboard (`/api/creative-leaderboard`, nav: Overview)

The same creative runs for many clients under different ad IDs. Verified in V1:
**907 ad-level spend rows, 44 distinct creatives, 11 of them running for more
than one client** — "Bathroom Script 12" runs for 4 clients under 6 ad IDs.

Per-account tools (Hyros included) can only score each copy separately, splitting
one creative's record across several thin samples. Grouping by creative *name*
across the portfolio pools them, so a creative is judged on all the appointments
it produced rather than the handful under one client this month. This is a
structural advantage of being the agency, and is not something a single-account
tracker can reproduce.

- Levels: creative / ad set / campaign.
- Sorted by cost per appointment; entities with zero appointments sort last by
  spend descending, so expensive silent creatives surface immediately.
- `normaliseName()` folds "– Copy", "(copy 2)", case and whitespace drift.
- Spend rows are per-day, so each entity's funnel is folded in exactly once
  (`seenEntity`) — otherwise a 30-day creative would count its funnel 30 times.

**Known limit:** "Bathroom Script 12" and "Script 12 Bathroom" are almost
certainly the same creative but will not pool — matching is exact after
normalisation. Fuzzy matching was deliberately not attempted; wrongly merging two
creatives is worse than leaving them apart.

### 2. Attribution health monitor (`/api/attribution-health`)

Attribution stopped arriving for months with no error anywhere — spend showed,
leads showed, and the join between them silently returned nothing. Nothing in the
dashboard could have surfaced that.

This measures the share of events carrying ad data, per client, and compares the
last 7 days against the prior window. Flags a client when coverage falls ≥25pp
(both windows need ≥5 events, to avoid noise) or sits below 50%.

Rendered as a banner at the top of the leaderboard rather than a separate page —
the table is only as complete as its inputs, so coverage is stated where the
numbers are read, not somewhere you would have to go looking.

### Deliberately not built

- **First/last-touch toggle.** GHL returns `lastAttributionSource` alongside
  `attributionSource` for free, so multi-touch is cheap *except* that storing it
  needs new columns on V1 `events` — a production migration. Worth doing; wanted
  explicit approval first.
- **Call tracking / dynamic number insertion.** Call data already arrives from
  GHL; DNI would duplicate it.
- **Conversions API.** Already built separately by the user.

---

## 2026-08-31 — Order-insensitive creative pooling + first/last touch toggle

### Creative pooling now ignores word order

`poolKey()` in `creative-leaderboard` lowercases, strips punctuation, sorts the
tokens and rejoins — so "Bathroom Script 12" and "Script 12 Bathroom" collapse to
`12 bathroom script`. Still exact on the words themselves, so "Bathroom Script 10"
and "Bathroom Script 12" stay apart.

Verified against V1: **44 groups → 40, four merges, all genuine.**

| merged | clients | spend |
|---|---|---|
| Bathroom Script 12 + Script 12 Bathroom | 6 | $3,479 |
| Kitchen Script 12 + Script 12 Kitchen | 4 | $1,635 |
| Us VS Them Clipboard/Kitchen (both orders) | 4 | $178 |
| Us VS Them Clipboard/Bathroom (both orders) | 3 | $121 |

Every pooled spelling is returned on the row as `pooled_names` and shown under
the creative name in the UI, so an unintended merge is caught by eye rather than
trusted. Display name is the highest-spend spelling.

> A fuller creative/copy hub is planned; this is the leaderboard-only version.

### First / last touch toggle

GHL returns `lastAttributionSource` on the same call as `attributionSource`, so
last touch costs nothing extra to capture.

- **Migration:** `supabase/migrations/add_last_touch_attribution.sql` adds a
  single `last_touch jsonb` column to `events` and `b2b_events`, plus partial
  expression indexes on the ad/adset/campaign ids. One json column rather than 13
  more columns — the reporting routes aggregate in application code, so separate
  columns buy nothing.
- `rollupFunnelByAd()` takes `model: 'first' | 'last'`. First touch reads the
  attribution columns; last touch reads `last_touch->>{id}`. Default stays
  `first` everywhere.
- `?model=` supported on `/api/creative-leaderboard` and
  `/api/client-ad-breakdown`; UI toggle on the leaderboard.
- The backfill writes `last_touch` alongside the first-touch columns.

First touch credits the ad that created the lead, last touch credits the ad seen
most recently before converting. They routinely disagree and neither is more
correct — hence a toggle rather than a chosen default.

### Two production actions still outstanding

1. **Run `add_last_touch_attribution.sql` on V1** (and V2). Purely additive —
   `add column if not exists` + `create index if not exists`. Until it runs, the
   Last Touch toggle returns empty.
2. **Run the backfill.** Still dry-run only.

Order matters: migration first, then backfill, or last touch is discarded.

---

## 2026-09-04 — Keeping attribution current

The one-off backfill does not keep up: new *contacts* arrive with no attribution,
and their whole downstream funnel inherits the blank. Coverage was visibly
decaying — 74% on 09-02, 41% on 09-03, 0% on 09-04 — before a catch-up run.

(Existing contacts are fine: `/api/webhooks` already inherits attribution onto
later events, so only genuinely new contacts are the gap.)

**Verified: `/api/admin/backfill-ghl-attribution` works against live V1 from the
public internet** with the admin bearer secret. A catch-up run took V1 to **1,156
of 1,285 (90%)**, with today's leads at 100%. That proves the scheduled call.

### Scheduling — blocked on a Make permission

`MAKE_API_KEY` cannot create scenarios:
`403 Insufficient rights, team permission "Create scenarios" is needed.`
(Consistent with [[make-api-gotchas]] — the key is scoped narrowly.)

So `make-blueprints/ccm-attribution-refresh.blueprint.json` is written for manual
import: a single scheduled HTTP POST, hourly, body
`{"dry_run": false, "only_missing": true, "limit": 500}`. The Authorization
header is a `REPLACE_WITH_ADMIN_WEBHOOK_SECRET` placeholder — the real secret is
never committed.

`only_missing` makes each run cheap: it skips everything already attributed, so a
run costs one GHL call per genuinely new contact.

### The alternative, if Make is not wanted

Enrich inside `/api/webhooks` on ingest — instant instead of hourly, and no
external scheduler. Deliberately not built: that route is live production
ingestion for real clients, and per the V1 rule it needs explicit approval rather
than my judgement. It would have to be strictly fire-and-forget so a GHL timeout
can never block or fail an event insert.


## 2026-09-30 — B2B Overview numbers (shows overcounted, CP Demo Shown / CAC, Leads To Call)

- GHL re-fired "Demo Shown" on 29 Sep for four demos already resolved (Michael
  Fischer, Thomas Cairo, Cathleen Miller, Bryan Moore) and each landed as a new
  show; the shown workflow sends no appointment id, so the mirror flip by
  `external_id` never matched (Bruce Sherritt kept a pending booking next to his
  show). Webhook now: a repeat "shown" for a contact with no newer booking is
  ignored; the mirror flips the contact's latest booking / no-show to `show`.
- Cleanup ops added: `dedupe_shows`, `dedupe_mirror_leads` (Cathleen and a
  "Test" lead were mirrored twice), `mark_test_leads` (leads named "Test" →
  spam). Run via `scripts/run-cleanup.mjs`, user applies with `--apply`.
- B2B tiles: CP Demo Shown = spend ÷ shows, CAC = spend ÷ closes (plain, not the
  chained client formula, which divided by *pending* bookings). Calling Stats
  "Non-Booking Leads" renamed "Leads To Call" (= leads − self-booked); Overview
  "Non-Booking Leads" stays leads that never booked.
- Open: new bookings (Bruce, Pablo) arrive without `booked_by` — the GHL
  self-booked workflow is missing the field.

## 2026-10-03 — Ad spend refreshed three times a day, including today

- The 13 Make spend scenarios (12 clients + B2B) ran once a day at 07:00 and
  asked for *yesterday* only, so the dashboard never showed today's spend.
- `ad-spend/sync-all` and `b2b-ad-spend/sync-all` now sync the requested date
  and then, for a recent request (not a backfill), the following day too —
  today so far (`src/lib/spend-sync-today.ts`). Upserts, so each run overwrites
  today and the next morning's run finalises it. The follow-up is best-effort
  and never changes the response for the requested date.
- Make schedules: 07:00, 13:00, 19:00 (Make org time). No blueprint change.

## 2026-10-10 — Funnel engagement scenario was queueing events

- Make scenario 7570422 (CCM - Funnel Engagement → Supabase, the page-visit /
  video-watch hook) was scheduled **every 15 min with one webhook per run**, so
  events sat in the hook queue and landed one at a time, stamped with the
  processing time. Changed to **run immediately** (like the lead / booking
  scenarios); `occurred_at` now keeps the event's own timestamp when the page
  sends one (`ifempty(1.occurred_at; now)`). Queue drained (6 events).
- VSL added to the confirmation page as a second custom embed (YouTube
  `QYbCOpAf_Rk`, events `vsl_watch`). Both embeds now create the YouTube
  player behind the thumbnail on load, so one click plays (was two).
- GHL's Video element renders a custom embed lazily; it may not render for
  headless/programmatic visits — real visitors are fine.
- Demo bookings now arrive via Make 7111665 (Sales Call Booked) with
  `booked_by` — confirmed by the Test Zaballa booking (self).
- Test contact "Test Zaballa" (LCEMMvD7gEFcc3PuuY6w, exists in GHL since 2025)
  produced a booking + visits on 2026-10-10 — to be removed after the test.
- Funnel stats (same day): **Bookings = demos booked** (`sales_call_booked`),
  no longer thank-you page loads. Page visits and video watches count **one per
  person**: the page snippets now send `external_id` = `<type>:<contact id or
  anonymous visitor id>` (visitor id kept in localStorage), the Make scenario
  forwards it, and the webhook upserts on it. Watch viewers key on the contact
  or that visitor id, so anonymous watches count too. One footer snippet now
  serves all three pages (picks the event by path).

## 2026-10-16 — Post-call status (No Close / Follow Up) polled from GHL

- The user fills a GHL contact field **"Post-Call Status?"**
  (`DWkVhnxJV4Q8ufLrScZ1`: Close / No Close / Follow Up) after each demo. No
  workflow or Make: `src/lib/post-call-status.ts` reads it straight from the
  Tomsi sub-account (`GHL_API_KEY_B2B`) for every contact with a
  `sales_call_shown` in the last 90 days and stores it in
  `b2b_events.post_call_status` on that row. Runs **hourly in the background**,
  triggered by B2B dashboard reads (`/api/b2b-metrics`); manual run:
  `node scripts/run-cleanup.mjs sync_post_call_status --apply`.
- Tiles **No Closes** / **Follow Ups** on the TM Overview (with stat sources).
  Closes and cash still come from the close workflow — the field never creates
  money.
- Migration `add_post_call_status.sql` applied to V1 (V2 has no `b2b_events`).

## 2026-10-19 — SMS channel on the Clients dashboard (direct from GHL, no Make)

- **Toggle Facebook Ads / SMS** beside the client dropdown on the Clients
  dashboard. The client list follows the roster service: Facebook Ads = ads,
  both and not-set clients; SMS = sms and both. The KPI block switches.
- **Channel = `events.ad_platform`.** SMS positive replies are stored as normal
  `lead` rows with `utm_source` / `ad_platform` / `utm_medium` = `sms`;
  bookings, shows and closes that follow inherit it (`utm_source` counts as
  attribution for inheritance). `/api/metrics?channel=ads` excludes SMS rows,
  `channel=sms` keeps only them, no param = everything (unchanged).
- **SMS sent** lives in the new `sms_sends` table (migration `add_sms_sends.sql`,
  applied to V1 and V2 on 2026-10-19). SMS cost = messages × `SMS_COST_PER_MESSAGE`
  (env, default 0.01) and stands in for ad spend in every SMS cost KPI.
- **`/api/webhooks/sms` is called by GHL's own Webhook action** with header
  `Authorization: Bearer <ADMIN_WEBHOOK_SECRET>` and custom data `event_type`
  (`sms_sent` | `sms_reply`), `client_name`, optional `messages` (blast size).
  First piece of the plan to retire Make: new integrations go direct; existing
  client workflows move one client at a time with Make left running until each
  is confirmed, then the spend schedule moves to a Railway cron and the funnel
  snippets post direct.
- Rate set to **0.0075 per segment** (`SMS_COST_PER_MESSAGE` on Railway v1 + v2
  and `.env.local`, 2026-10-19). Open: whether the blast workflow fires per
  contact or per blast, and the client names on the SMS workflows.

## 2026-10-20 — RLS switched on for the nine open tables (Supabase advisor email)

- Supabase's security advisor (email of 17 Oct) flagged `rls_disabled_in_public`
  and "sensitive data publicly accessible" on **both** projects: `calendar_feeds`,
  `lift_entries`, `lift_settings`, `sales_call_doc_fills`, `sms_sends`,
  `task_templates`, `tasks`, `whoop_connections`, `whoop_days` had no RLS, and the
  `anon` role holds full grants — so the public key shipped in the page could
  read/write them (Whoop tokens and calendar feed URLs included).
- Fix: `enable_rls_everywhere.sql` — RLS on, no policies (closed). Applied to V1
  and V2 on 2026-10-20. The app only touches tables through the service-role
  key (bypasses RLS); the browser client is auth-only, verified by grep. Every
  other table already had RLS on with zero policies, same pattern.
- **Rule for new tables: always `ENABLE ROW LEVEL SECURITY` in the migration.**

## 2026-10-25 — Ad spend synced by the app, not Make (Railway key rotation)

- Railway security incident (21 Oct): every key in Railway rotated — V1 Supabase
  now on the new publishable/secret keys (legacy JWT keys **disabled** on V1;
  V2 still on legacy), new Meta system-user token (`ads_read`, `read_insights`,
  never expires), GHL keys rotated, old Supabase access token replaced.
- Revoking the old Meta token broke all 13 Make spend scenarios — each one
  carries its own `meta_token` in the request body. Spend stopped on 24 Oct
  evening.
- Fix: `ad-spend/sync-all` and `b2b-ad-spend/sync-all` now use the server's
  `META_ACCESS_TOKEN` over any token in the body, and the client sync falls back
  to the new `clients.meta_account_id` (migration `add_clients_meta_account_id.sql`,
  applied to **V1 only** — the new access token can't reach V2's project; V2
  doesn't run the schedule, so nothing reads it there yet). V1 filled for the 11
  clients with a Meta account, matched by campaign id.
- New `/api/cron/sync-spend` (admin secret): every non-offline, non-internal
  client with a `meta_account_id`, then the Tomsi B2B account. Scheduled by
  **pg_cron on V1** (`sync-spend`, 3× a day) via `pg_net`, secret read from Vault.
- Next: turn off the Make "CCM - Meta Spend → …" scenarios once the schedule is
  confirmed; then move the GHL funnel scenarios to direct webhooks.

## 2026-10-26 — Make retired: GHL posts straight to the app

Every live Make scenario now has an in-app replacement (inventory read from the
Make API, team 875675 — `MAKE_TEAM_ID` in `.env.local` is the org id and is
refused for scenario reads):

| Make scenario | Replacement |
|---|---|
| CCM - New Lead / Appointment Booked / Show / No Show / All Dials / Callback Booked | GHL Webhook → `/api/webhooks/ghl/<lead\|appointment_booked\|show\|no_show\|dial\|callback_booked>?token=…` |
| CCM - B2B New Lead / Sales Call Booked / Sales Call Shown / Close (+ Intro Booked/Shown) | `/api/webhooks/ghl/b2b-<lead\|sales_call_booked\|sales_call_shown\|close\|intro_booked\|intro_shown>?token=…` |
| CCM - B2B Cash Collected | none — `cash_collected` was never a valid B2B event; the scenario never ran |
| CCM - Funnel Engagement (public hook in the funnel-page snippet) | `/api/webhooks/engagement` — public, CORS, engagement event types only |
| CCM - Sales Call Territory Scoring | `/api/webhooks/ghl/territory?token=…` (onboard → worst zip onto the contact → doc from template → doc link onto the contact) |
| CCM - Sales Call Numbers (fill the doc) | `/api/webhooks/ghl/sales-call-numbers?token=…` |
| CCM - Meta Spend → × 11, CCM - B2B Meta Spend | `/api/cron/sync-spend` (pg_cron, 2026-10-25) |
| CCM - Attribution Refresh (GHL), hourly | pg_cron `attribution-refresh` on V1 → `admin/backfill-ghl-attribution` |
| CCM - Agency Onboarding → Dashboard | none — it posted to `/api/webhooks` with no `event_type`; never ran |
| CCM - Meta B2B Report → Slack, Clipio Webhook | already off |

- `src/lib/ghl-direct.ts` builds exactly the bodies the Make scenarios posted
  (same custom-data names: `client_name`, `appointment_id`, `lead_id`,
  `Phone Call Start Time`, `Call Duration`, `revenue`, `cash_collected`,
  `booked_by`), plus attribution custom data and `postal_code` when present.
- Auth is a URL token (`DIRECT_WEBHOOK_TOKEN`, Railway V1) so a GHL workflow
  only changes its URL. SMS workflows can use `/api/webhooks/ghl/sms?token=…`
  instead of the Authorization header — needed before `ADMIN_WEBHOOK_SECRET` is
  rotated.
- Switching a workflow from the Make hook to its app URL moves that flow
  outright — GHL stops posting to Make — so there is no double counting.
- Google Docs: no Google credentials in the app. `scripts/google-docs-bridge.gs`
  is an Apps Script web app (Execute as: Me) the app calls with
  `GOOGLE_DOCS_SCRIPT_URL`; it checks the same token.
- `scripts/onboard-client.mjs` sets `clients.meta_account_id` instead of cloning
  a Make spend scenario.
- V2 has no unique constraint on `events.external_id`, so appointment upserts
  fail there (pre-existing drift; V1 has `events_external_id_unique`).

## 2026-10-26 — Lead dedupe never matched leads without an external_id

- The "a contact is a lead once" check in `/api/webhooks` filtered
  `external_id not like 'auto-lead:%'`, which in Postgres also drops rows whose
  external_id is NULL — i.e. almost every real lead. So a re-fired lead webhook
  always inserted again. Showed up on the SMS channel: the reply workflow fires
  once per reply message, so one person replying 4 times = 4 leads
  (D and B Construction, 26 Oct: 6 rows for 2 people).
- Fixed to `external_id is null or not like 'auto-lead:%'`.

## 2026-10-26 — SMS channel: calls and bookings now follow the SMS lead

- SMS blasts/replies run in a separate GHL sub-account (`IkXBO1I9L3kHUpwhGjP8`),
  so the person who replied and the contact the setters dial/book are two
  contact records with the same phone. Inheritance matched on contact id only,
  so every SMS lead's dials and bookings were filed under ads ("manual", from
  the hourly GHL refresh) — 10 dials on 26 Oct.
- `inheritAttribution` / `inheritZip` callers now pass `lead_phone`; when the
  contact id finds nothing, the earliest attributed event for the same client
  with the same last-10-digit phone is used. `ensureLeadForContact` also checks
  by phone, so a booking for an SMS person no longer synthesises a second
  ("manual") lead.
- `admin/backfill-ghl-attribution` with `only_missing` now skips rows whose
  `ad_platform` is `sms`, so the hourly refresh can't re-file them as ads.
