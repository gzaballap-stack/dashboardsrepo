// Client survey links (NOTES.md 2026-11-20). Server side.
//
// "Submit New Survey" on Submitted Surveys copies THE survey link (2026-12-18):
// one link for good, sent to the team, opened each time a client is set up
// (`app_settings.survey_shared_link`). Each time it is sent, a survey_links
// row of its own is made for that client (the card step uses that row's
// token). Older per-client links still work, once. Whoever opens it fills in
// the whole survey, terms included, without signing in. Then the survey does
// what it always did (client-survey-server.ts → submitSurvey):
//   - opened by one of us, signed in with Client Surveys access → as that
//     person; their Client Billing access decides the prepaid credits.
//   - anyone else → as the person who made the link, but the terms (price,
//     billing, prepaid, cash) wait on the survey until one of us saves it: a
//     stranger with a link must not be able to give themselves credits.
// Links made before 2026-12-17 carry the terms (`setup`). Their page never asks
// for them, and on submit they come from the link, never from the browser.
//
// A per-client link is used once, and expires after 30 days; the shared one never does. Right after submitting, the
// client's page may save one card to the card vault for that client — locked in
// their browser, exactly like any other card (lib/card-vault.ts); it can only
// ever add a card, never read, replace or delete one.

import { randomBytes } from 'node:crypto';
import type { AuthContext } from './api-auth';
import { cardVaultPost, vaultEnabled } from './card-vault';
import { canBill } from './billing';
import { SETUP_FIELDS, cleanAnswers, serviceOf, setupProblem, type Answers } from './client-survey';
import { TERMS_HELD, addVaultCardToStripe, submitSurvey, whoIs, type Outcome } from './client-survey-server';
import { hasFeature } from './feature-access';
import { stripePublishableKey } from './stripe';
import { tablesMissing } from './onboarding-server';

type Service = AuthContext['service'];
type Row = Record<string, unknown>;
type Link = {
  id: string; token: string; setup: Answers; created_by: string; created_by_name: string | null;
  client_id: string | null; submitted_at: string | null; card_saved_at: string | null; expires_at: string;
};

const fail = (error: string, status = 400): Outcome => ({ status, json: { error } });
const now = () => new Date().toISOString();
/** How long after submitting the client's page may still add their card. */
const CARD_WINDOW_MS = 2 * 60 * 60 * 1000;
const TOKEN = /^[A-Za-z0-9_-]{24,64}$/;

/* ── signed in: making and listing links ── */

const SHARED_KEY = 'survey_shared_link';
type Shared = { token: string; created_by: string; created_by_name: string | null };

async function readShared(service: Service): Promise<Shared | null> {
  const { data } = await service.from('app_settings').select('value').eq('key', SHARED_KEY).maybeSingle();
  const v = (data as { value?: Shared } | null)?.value;
  return v && typeof v.token === 'string' && typeof v.created_by === 'string' ? v : null;
}

/** The one survey link, made the first time it is asked for. */
export async function createLink(ctx: AuthContext): Promise<Outcome> {
  let shared = await readShared(ctx.service);
  if (!shared) {
    const fresh: Shared = { token: randomBytes(24).toString('base64url'), created_by: ctx.userId, created_by_name: await whoIs(ctx) };
    await ctx.service.from('app_settings').insert({ key: SHARED_KEY, value: fresh, updated_at: now() });   // two at once: the first wins
    shared = await readShared(ctx.service);
  }
  if (!shared) return fail('Could not make the link', 500);
  return { status: 200, json: { link: { token: shared.token } } };
}

/** A survey sent through the shared link gets a link row of its own, like a per-client link. */
async function linkForShared(service: Service, shared: Shared): Promise<Link | null> {
  const { data, error } = await service.from('survey_links')
    .insert({ token: randomBytes(24).toString('base64url'), setup: {}, created_by: shared.created_by, created_by_name: shared.created_by_name })
    .select('id, token, setup, created_by, created_by_name, client_id, submitted_at, card_saved_at, expires_at').single();
  return error ? null : (data as Link);
}

/** Links sent out that the client has not filled in yet. */
export async function waitingLinks(service: Service): Promise<Outcome> {
  const { data, error } = await service.from('survey_links')
    .select('id, token, setup, created_by_name, created_at, expires_at')
    .is('submitted_at', null).gt('expires_at', now()).order('created_at', { ascending: false });
  if (error) return tablesMissing(error) ? { status: 200, json: { ready: false, links: [] } } : fail(error.message ?? 'Could not read the links', 500);
  return { status: 200, json: { ready: true, links: data ?? [] } };
}

export async function deleteLink(service: Service, id: unknown): Promise<Outcome> {
  if (typeof id !== 'string' || !id) return fail('id is required');
  const { error } = await service.from('survey_links').delete().eq('id', id).is('submitted_at', null);
  if (error) return fail(error.message ?? 'Could not delete the link', 500);
  return { status: 200, json: { ok: true } };
}

/** What the last link for this client did, in words — shown on their submitted survey. */
export async function linkNotes(service: Service, clientId: string): Promise<{ done: string[]; warnings: string[] } | null> {
  const { data } = await service.from('survey_links').select('result').eq('client_id', clientId)
    .not('submitted_at', 'is', null).order('submitted_at', { ascending: false }).limit(1);
  const r = ((data ?? [])[0] as { result?: Row | null } | undefined)?.result;
  if (!r) return null;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return { done: list(r.done), warnings: list(r.warnings) };
}

/** The held terms were checked and saved by someone with Client Billing access: the note about them goes. */
export async function clearHeld(ctx: AuthContext, clientId: string): Promise<void> {
  const { data } = await ctx.service.from('survey_links').select('id, result').eq('client_id', clientId).not('submitted_at', 'is', null);
  for (const l of (data ?? []) as { id: string; result: Row | null }[]) {
    const warnings = Array.isArray(l.result?.warnings) ? l.result.warnings : [];
    if (!warnings.includes(TERMS_HELD) || !(await canBill(ctx))) continue;
    await ctx.service.from('survey_links').update({ result: { ...l.result, warnings: warnings.filter(w => w !== TERMS_HELD) } }).eq('id', l.id);
  }
}

/* ── public: the survey page ── */

/** Is the person sending it one of us, allowed to handle surveys? (The page is public, so the middleware has not checked.) */
async function mayHandleSurveys(ctx: AuthContext): Promise<boolean> {
  const { data } = await ctx.service.from('profiles').select('is_admin, allowed_views').eq('id', ctx.userId).maybeSingle();
  if (!data) return false;
  return data.is_admin === true || hasFeature('onboarding', data.allowed_views as string[] | null);
}

async function readLink(service: Service, token: unknown): Promise<Link | null> {
  if (typeof token !== 'string' || !TOKEN.test(token)) return null;
  const { data } = await service.from('survey_links')
    .select('id, token, setup, created_by, created_by_name, client_id, submitted_at, card_saved_at, expires_at')
    .eq('token', token).maybeSingle();
  return (data as Link | null) ?? null;
}
const expired = (l: Link) => new Date(l.expires_at).getTime() < Date.now();
/** Made before 2026-12-17: we filled in the terms first, and the link carries them. */
const carriesTerms = (l: Link) => serviceOf(l.setup ?? {}) !== null;
const NOT_VALID = 'This link is not valid. Ask us for a new one.';

/** What the page needs: is the link still open, the service if the link carries it (null = ask the terms too), and the card lock. */
export async function linkStatus(service: Service, token: unknown): Promise<Outcome> {
  const shared = await readShared(service);
  if (!shared || token !== shared.token) {
    const link = await readLink(service, token);
    if (!link) return fail(NOT_VALID, 404);
    if (link.submitted_at) return { status: 200, json: { submitted: true } };
    if (expired(link)) return fail('This link has expired. Ask us for a new one.', 410);
    return { status: 200, json: { submitted: false, service: serviceOf(link.setup ?? {}), card: await cardLock(service) } };
  }
  return { status: 200, json: { submitted: false, service: null, card: await cardLock(service) } };
}

async function cardLock(service: Service) {
  let publicKey: string | null = null;
  if (vaultEnabled()) {
    const { data } = await service.from('card_vault_keys').select('public_key').eq('id', 1).maybeSingle();
    publicKey = (data as { public_key?: string | null } | null)?.public_key ?? null;
  }
  return { on: !!publicKey, public_key: publicKey, stripe_key: publicKey ? stripePublishableKey() : null };
}

/** The survey is sent. `signedIn`: the dashboard account it was sent from, if any. */
export async function submitFromLink(service: Service, token: unknown, answers: unknown, signedIn: AuthContext | null): Promise<Outcome> {
  const shared = await readShared(service);
  const viaShared = !!shared && token === shared.token;
  let link: Link | null = null;
  if (!viaShared) {
    link = await readLink(service, token);
    if (!link) return fail(NOT_VALID, 404);
    if (link.submitted_at) return fail('This survey has already been sent.', 409);
    if (expired(link)) return fail('This link has expired. Ask us for a new one.', 410);
  }

  const carried = !!link && carriesTerms(link);
  const fromPage = cleanAnswers(answers);
  if (carried) for (const f of SETUP_FIELDS) delete fromPage[f.key];
  const merged = cleanAnswers(carried && link ? { ...fromPage, ...link.setup } : fromPage);
  if (!carried) { const problem = setupProblem(merged); if (problem) return fail(problem); }
  const us = !carried && signedIn && await mayHandleSurveys(signedIn) ? signedIn : null;

  // Sent through the shared link: this client gets a link row of its own.
  if (viaShared && shared) {
    link = await linkForShared(service, shared);
    if (!link) return fail('Could not send the survey. Try again.', 500);
  }
  if (!link) return fail(NOT_VALID, 404);
  const row = link;

  // Claimed first, so the same link cannot set a client up twice at once.
  const { data: claimed } = await service.from('survey_links')
    .update({ submitted_at: now() }).eq('id', row.id).is('submitted_at', null).select('id');
  if (!claimed?.length) return fail('This survey has already been sent.', 409);

  let result: Outcome;
  try {
    result = await submitSurvey(us ?? { service, userId: row.created_by }, { answers: merged }, { holdTerms: !carried && !us });
  } catch {
    result = fail('Something went wrong', 500);
  }
  if (result.status !== 200) {
    if (viaShared) await service.from('survey_links').delete().eq('id', row.id);
    else await service.from('survey_links').update({ submitted_at: null }).eq('id', row.id);
    return fail(String(result.json.error ?? 'Could not send the survey'), result.status);
  }
  const j = result.json as Row;
  const clientId = String((j.client as Row | undefined)?.id ?? '');
  await service.from('survey_links').update({
    client_id: clientId || null,
    result: { done: j.done ?? [], warnings: j.warnings ?? [], stripe: j.stripe ?? null, client: j.client ?? null, ghl: j.ghl ?? null },
  }).eq('id', row.id);
  // The client is told only what their own page needs: who the card is for, and the token their card step uses.
  return { status: 200, json: { ok: true, client_id: clientId, token: row.token } };
}

/** Right after submitting: one card, locked in the client's browser, added to the vault for that client. */
export async function cardFromLink(service: Service, token: unknown, body: Row): Promise<Outcome> {
  const link = await readLink(service, token);
  if (!link || !link.submitted_at || !link.client_id) return fail(NOT_VALID, 404);
  if (link.card_saved_at) return fail('A card has already been saved from this link.', 409);
  if (Date.now() - new Date(link.submitted_at).getTime() > CARD_WINDOW_MS) return fail('This link can no longer add a card. Ask us for help.', 410);

  const { data: claimed } = await service.from('survey_links')
    .update({ card_saved_at: now() }).eq('id', link.id).is('card_saved_at', null).select('id');
  if (!claimed?.length) return fail('A card has already been saved from this link.', 409);

  // Always a new slot: a link can add a card, never replace one.
  const res = await cardVaultPost({ service, userId: link.created_by }, {
    action: 'save', client_id: link.client_id, envelope: body.envelope, brand: body.brand, last4: body.last4, slot: 'new',
  });
  const out = await res.json().catch(() => ({})) as Row;
  if (!res.ok) {
    await service.from('survey_links').update({ card_saved_at: null }).eq('id', link.id);
    return fail(String(out.error ?? 'The card could not be saved'), res.status);
  }
  // Also on their Stripe customer, if the browser handed the card to Stripe. The client is only told it worked or not.
  const stripe = await addVaultCardToStripe(service, link.client_id, body.payment_method);
  return { status: 200, json: { ok: true, stripe: stripe ? { saved: !stripe.error } : null } };
}
