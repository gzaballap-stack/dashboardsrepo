// Phone Numbers (Clients menu) — the database and GoHighLevel side.
// Rules in phone-health.ts. See NOTES.md 2026-12-10.
//
// Nothing is typed in by hand. Both halves come from the "Ultimate" GHL
// sub-account, read with the same key the rest of the dashboard uses:
//   • the Phone System's numbers (name, when each was bought) → phone_numbers
//   • every call, with the number of ours it went out from or came in on, and
//     how long it lasted → phone_calls
// A dial event in `events` does not say which of our numbers placed the call,
// which is why calls are read from GHL here instead of counted from `events`.
//
// Only our own number is stored on a call — never the lead's.

import { nameKey } from './ad-account-link';
import type { createServiceClient } from './supabase';
import {
  DEFAULT_PICKUP_KPI, MIN_DIALS, NO_STATS, PICKUP_SECONDS, assignRoles, expectedNumbers, judge, readFriendlyName,
  type NumberStats, type PhoneClientView, type PhoneNumberView, type PhoneNumbersData,
} from './phone-health';

type Service = ReturnType<typeof createServiceClient>;
type Row = Record<string, unknown>;

const BASE = 'https://services.leadconnectorhq.com';
/** The sub-account every client's calling / texting number lives in ("Ultimate"). */
const LOCATION = process.env.GHL_PHONE_LOCATION_ID || 'WdWjvYixD0zSLmXFUMUb';
const PAGE = 500;
const KPI_KEY = 'phone_pickup_kpi';
const SYNC_KEY = 'phone_sync';
const STALE_MS = 30 * 60 * 1000;

const token = () => process.env.GHL_API_KEY || null;
export const phonesConnected = () => !!token();
export const tablesMissing = (e: { message?: string; code?: string } | null | undefined) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === 'PGRST202' || /does not exist|schema cache|Could not find the (table|function)/i.test(e.message ?? ''));

async function ghl(path: string, version: string): Promise<{ ok: boolean; status: number; body: Row | null }> {
  try {
    const res = await fetch(BASE + path, {
      headers: { Authorization: `Bearer ${token()}`, Version: version, Accept: 'application/json' }, cache: 'no-store',
    });
    return { ok: res.ok, status: res.status, body: await res.json().catch(() => null) as Row | null };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

/* ── which roster client a number belongs to ── */

/** 2 = the same name, 1 = one is the start of the other (long enough to mean it). */
function closeness(a: string, b: string): 0 | 1 | 2 {
  if (!a || !b) return 0;
  if (a === b) return 2;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 8 && long.startsWith(short) ? 1 : 0;
}

/** The roster client a friendly name ("2. Greystone Design") names, when exactly one does. */
export function clientForNumber(friendly: string, clients: { id: string; name: string }[]): string | null {
  const key = nameKey(readFriendlyName(friendly).company);
  if (!key) return null;
  const scored = clients.map(c => ({ id: c.id, s: closeness(key, nameKey(c.name)) })).filter(x => x.s > 0);
  const exact = scored.filter(x => x.s === 2);
  return exact.length === 1 ? exact[0].id : scored.length === 1 ? scored[0].id : null;
}

/* ── sync ── */

export type PhoneSyncResult = { ok: boolean; numbers: number; calls: number; pages: number; error?: string };

/**
 * Bring phone_numbers and phone_calls up to date with GHL.
 * Calls are read newest first and the reading stops once it is a full day past
 * the newest call already stored (a call's length is only final after it ends,
 * so the last day is always read again). `maxPages` caps one run: the very
 * first run needs many, a routine one or two.
 */
export async function syncPhoneNumbers(service: Service, opts: { maxPages?: number; full?: boolean } = {}): Promise<PhoneSyncResult> {
  const fail = async (error: string, extra: Partial<PhoneSyncResult> = {}): Promise<PhoneSyncResult> => {
    await service.from('app_settings').upsert({ key: SYNC_KEY, value: { at: new Date().toISOString(), ok: false, error }, updated_at: new Date().toISOString() });
    return { ok: false, numbers: 0, calls: 0, pages: 0, ...extra, error };
  };
  if (!token()) return { ok: false, numbers: 0, calls: 0, pages: 0, error: 'GoHighLevel is not connected (GHL_API_KEY)' };

  // 1. The numbers.
  const list = await ghl(`/phone-system/numbers/location/${LOCATION}`, '2021-07-28');
  const numbers = (list.body?.numbers ?? null) as Row[] | null;
  if (!list.ok || !Array.isArray(numbers)) return fail(`GoHighLevel would not list the phone numbers (${list.status})`);

  const { data: clientRows, error: clientErr } = await service.from('clients').select('id, name').eq('is_internal', false);
  if (clientErr) return fail(clientErr.message);
  const clients = (clientRows ?? []) as { id: string; name: string }[];

  const { data: known, error: knownErr } = await service.from('phone_numbers').select('number, client_id, gone_at');
  if (knownErr) return tablesMissing(knownErr) ? { ok: false, numbers: 0, calls: 0, pages: 0, error: 'needs_setup' } : fail(knownErr.message);
  const before = new Map(((known ?? []) as Row[]).map(r => [String(r.number), r]));

  const stamp = new Date().toISOString();
  const live = new Set<string>();
  const rows = numbers.filter(n => typeof n.phoneNumber === 'string' && n.phoneNumber).map(n => {
    const number = String(n.phoneNumber);
    live.add(number);
    const friendly = String(n.friendlyName ?? '');
    const added = n.dateAdded ? new Date(String(n.dateAdded)) : null;
    return {
      number, friendly_name: friendly,
      // A name that reads as a roster client links it; one that reads as nobody keeps whatever link it had.
      client_id: clientForNumber(friendly, clients) ?? (before.get(number)?.client_id as string | null | undefined) ?? null,
      added_at: added && !Number.isNaN(added.getTime()) ? added.toISOString() : null,
      last_seen_at: stamp, gone_at: null, updated_at: stamp,
    };
  });
  if (rows.length) {
    const { error } = await service.from('phone_numbers').upsert(rows, { onConflict: 'number' });
    if (error) return fail(error.message);
  }
  // In the table but no longer in the phone system: deleted there (cycled out).
  const gone = [...before.entries()].filter(([number, r]) => !live.has(number) && !r.gone_at).map(([number]) => number);
  if (gone.length) await service.from('phone_numbers').update({ gone_at: stamp, updated_at: stamp }).in('number', gone);

  // 2. The calls.
  const { data: newest } = await service.from('phone_calls').select('called_at').order('called_at', { ascending: false }).limit(1);
  const newestAt = newest?.[0]?.called_at ? new Date(String(newest[0].called_at)).getTime() : null;
  // `full` reads everything GHL has, whatever is already stored (the first fill).
  const stopAt = newestAt && !opts.full ? newestAt - 86_400_000 : null;
  const maxPages = opts.maxPages ?? (stopAt ? 6 : 80);

  let cursor = '', pages = 0, calls = 0, reachedEnd = false;
  while (pages < maxPages) {
    const res = await ghl(`/conversations/messages/export?locationId=${LOCATION}&channel=Call&limit=${PAGE}&sortBy=createdAt&sortOrder=desc${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, '2021-04-15');
    const messages = (res.body?.messages ?? null) as Row[] | null;
    if (!res.ok || !Array.isArray(messages)) return fail(`GoHighLevel would not hand over the calls (${res.status})`, { numbers: rows.length, calls, pages });
    pages++;
    if (!messages.length) { reachedEnd = true; break; }

    const batch = new Map<string, Row>();
    let oldest = Infinity;
    for (const m of messages) {
      const at = new Date(String(m.dateAdded ?? '')).getTime();
      if (!m.id || Number.isNaN(at)) continue;
      oldest = Math.min(oldest, at);
      const outbound = m.direction === 'outbound';
      const ours = String((outbound ? m.from : m.to) ?? '');
      if (!ours) continue;
      const meta = (m.meta as { call?: { duration?: unknown } } | null) ?? null;
      batch.set(String(m.id), {
        id: String(m.id), number: ours, direction: outbound ? 'outbound' : 'inbound',
        status: m.status ? String(m.status) : null,
        duration_seconds: Math.max(0, Math.round(Number(meta?.call?.duration ?? 0) || 0)),
        called_at: new Date(at).toISOString(), contact_id: m.contactId ? String(m.contactId) : null,
      });
    }
    if (batch.size) {
      const { error } = await service.from('phone_calls').upsert([...batch.values()], { onConflict: 'id' });
      if (error) return fail(error.message, { numbers: rows.length, calls, pages });
      calls += batch.size;
    }
    cursor = String(res.body?.nextCursor ?? '');
    if (!cursor) { reachedEnd = true; break; }
    if (stopAt !== null && oldest < stopAt) { reachedEnd = true; break; }
  }

  await service.from('app_settings').upsert({
    key: SYNC_KEY, updated_at: new Date().toISOString(),
    value: { at: new Date().toISOString(), ok: true, numbers: rows.length, calls, pages, complete: reachedEnd },
  });
  return { ok: true, numbers: rows.length, calls, pages };
}

let running: Promise<PhoneSyncResult> | null = null;
/** One sync at a time on this server; a second caller waits for the first. */
export function syncPhoneNumbersOnce(service: Service, opts: { maxPages?: number; full?: boolean } = {}): Promise<PhoneSyncResult> {
  if (!running) running = syncPhoneNumbers(service, opts).finally(() => { running = null; });
  return running;
}

/* ── read ── */

async function readKpi(service: Service): Promise<number> {
  const { data } = await service.from('app_settings').select('value').eq('key', KPI_KEY).maybeSingle();
  const v = Number((data as { value?: unknown } | null)?.value);
  return Number.isFinite(v) && v > 0 && v <= 100 ? v : DEFAULT_PICKUP_KPI;
}

export async function savePickupKpi(service: Service, value: number): Promise<string | null> {
  if (!Number.isFinite(value) || value <= 0 || value > 100) return 'The KPI is a percentage between 1 and 100';
  const { error } = await service.from('app_settings').upsert({ key: KPI_KEY, value: Math.round(value * 10) / 10, updated_at: new Date().toISOString() });
  return error ? error.message : null;
}

const num = (v: unknown) => Number(v ?? 0) || 0;

/** Everything the page shows. `refresh` first brings the data up to date when it is stale. */
export async function readPhoneNumbers(service: Service, opts: { canEdit: boolean; refresh?: boolean }): Promise<PhoneNumbersData> {
  const base: PhoneNumbersData = {
    ready: true, connected: phonesConnected(), kpi: DEFAULT_PICKUP_KPI, pickup_seconds: PICKUP_SECONDS, min_dials: MIN_DIALS,
    can_edit: opts.canEdit, synced_at: null, sync_error: null, clients: [], unlinked: [], missing: [],
    totals: { in_use: 0, below: 0, healthy: 0, unknown: 0, dials_7d: 0, pickups_7d: 0 },
  };

  const probe = await service.from('phone_numbers').select('number').limit(1);
  if (probe.error) return tablesMissing(probe.error) ? { ...base, ready: false, error: 'Phone Numbers needs a one-off database update first' } : { ...base, ready: false, error: probe.error.message };

  const readSync = async () => ((await service.from('app_settings').select('value').eq('key', SYNC_KEY).maybeSingle()).data as { value?: Row } | null)?.value ?? null;
  let sync = await readSync();
  const age = sync?.at ? Date.now() - new Date(String(sync.at)).getTime() : Infinity;
  if (opts.refresh && phonesConnected() && age > STALE_MS) {
    // Kept short: this runs while someone waits for the page.
    await syncPhoneNumbersOnce(service, { maxPages: 4 }).catch(() => null);
    sync = await readSync();
  }

  const [kpi, numbersRes, statsRes, clientsRes] = await Promise.all([
    readKpi(service),
    service.from('phone_numbers').select('number, friendly_name, client_id, added_at, gone_at'),
    service.rpc('phone_number_stats', { p_min_seconds: PICKUP_SECONDS }),
    service.from('clients').select('id, name, service, status, is_live').eq('is_internal', false),
  ]);
  if (numbersRes.error) return { ...base, ready: false, error: numbersRes.error.message };
  if (statsRes.error) return { ...base, ready: false, error: tablesMissing(statsRes.error) ? 'Phone Numbers needs a one-off database update first' : statsRes.error.message };

  const stats = new Map<string, NumberStats>();
  for (const r of (statsRes.data ?? []) as Row[]) {
    stats.set(String(r.number), {
      dials_7d: num(r.dials_7d), pickups_7d: num(r.pickups_7d), dials_30d: num(r.dials_30d), pickups_30d: num(r.pickups_30d),
      dials_all: num(r.dials_all), pickups_all: num(r.pickups_all), inbound_30d: num(r.inbound_30d),
      first_call: (r.first_call as string | null) ?? null, last_call: (r.last_call as string | null) ?? null,
      daily: Array.isArray(r.daily) ? (r.daily as Row[]).map(d => ({ d: String(d.d), dials: num(d.dials), pickups: num(d.pickups) })) : [],
    });
  }

  type Stored = { number: string; friendly_name: string; client_id: string | null; added_at: string | null; gone_at: string | null };
  const all = (numbersRes.data ?? []) as Stored[];
  const here = all.filter(n => !n.gone_at);
  const clients = (clientsRes.data ?? []) as { id: string; name: string; service: string | null; status: string | null; is_live: boolean | null }[];
  const now = Date.now();
  const view = (n: Stored, role: 'current' | 'previous'): PhoneNumberView => {
    const s = stats.get(n.number) ?? NO_STATS;
    return {
      number: n.number, friendly_name: n.friendly_name, role, added_at: n.added_at,
      age_days: n.added_at ? Math.max(0, Math.floor((now - new Date(n.added_at).getTime()) / 86_400_000)) : null,
      stats: s, health: judge(role, s, kpi),
    };
  };

  const out: PhoneClientView[] = [];
  for (const c of clients) {
    const mine = here.filter(n => n.client_id === c.id);
    const retired = all.filter(n => n.client_id === c.id && n.gone_at)
      .map(n => ({ number: n.number, friendly_name: n.friendly_name, added_at: n.added_at, gone_at: n.gone_at as string }))
      .sort((a, b) => b.gone_at.localeCompare(a.gone_at));
    if (!mine.length) {
      const live = c.is_live !== false && c.status !== 'offline' && c.status !== 'paused';
      if (live) base.missing.push({ client_id: c.id, client_name: c.name, service: c.service });
      continue;
    }
    const roles = assignRoles(mine);
    const numbers = mine.map(n => view(n, roles.get(n) ?? 'previous'))
      .sort((a, b) => (a.role === b.role ? 0 : a.role === 'current' ? -1 : 1));
    const current = numbers.find(n => n.role === 'current');
    // The current number replaced another one if this client has (or had) an older number.
    const older = [...mine.filter(n => n.number !== current?.number).map(n => n.added_at), ...retired.map(n => n.added_at)]
      .some(a => a && current?.added_at && a < current.added_at);
    out.push({
      client_id: c.id, client_name: c.name, service: c.service,
      live: c.is_live !== false && c.status !== 'offline',
      expected: expectedNumbers(c.service), numbers,
      last_rotated_at: older ? current?.added_at ?? null : null,
      retired, needs_rotation: current?.health.state === 'below',
    });
  }
  const order = (c: PhoneClientView) => (c.needs_rotation ? 0 : c.numbers[0]?.health.state === 'unknown' ? 2 : 1);
  out.sort((a, b) => order(a) - order(b) || (a.numbers[0]?.health.rate ?? 999) - (b.numbers[0]?.health.rate ?? 999) || a.client_name.localeCompare(b.client_name));

  const unlinked = here.filter(n => !n.client_id || !clients.some(c => c.id === n.client_id)).map(n => view(n, 'current'));
  const inUse = [...out.flatMap(c => c.numbers.filter(n => n.role === 'current'))];
  return {
    ...base, kpi, clients: out, unlinked,
    synced_at: sync?.ok ? String(sync.at) : null,
    sync_error: sync && sync.ok === false && sync.error !== 'needs_setup' ? String(sync.error ?? 'The last refresh failed') : null,
    totals: {
      in_use: inUse.length,
      below: inUse.filter(n => n.health.state === 'below').length,
      healthy: inUse.filter(n => n.health.state === 'healthy').length,
      unknown: inUse.filter(n => n.health.state === 'unknown').length,
      dials_7d: inUse.reduce((s, n) => s + n.stats.dials_7d, 0),
      pickups_7d: inUse.reduce((s, n) => s + n.stats.pickups_7d, 0),
    },
  };
}
