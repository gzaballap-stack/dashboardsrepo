// Phone Numbers (Clients menu) — the rules, shared by the page and its API.
// Pure: no database, no network. See NOTES.md 2026-12-10.
//
// Every client has its own number(s) in the "Ultimate" GHL sub-account's Phone
// System. A Facebook Ads client (or one on both services) keeps two: the
// CURRENT one everything sends and dials from, and the PREVIOUS one, kept only
// so leads it already texted can still reply (PHONE-NUMBER-CYCLING.md). An
// SMS-only client has one. A number "burns" — people stop answering it — and is
// then cycled. This page says which ones have.

/** A call counts as picked up when it lasted this long. Was 40 until 2026-12-10. */
export const PICKUP_SECONDS = 45;
/** Pickup rate a number should stay above, in percent, until the owner sets another. */
export const DEFAULT_PICKUP_KPI = 10;
/** Fewer outbound calls than this in a window says nothing about a number. */
export const MIN_DIALS = 30;

export type NumberRole = 'current' | 'previous';
export type HealthState = 'below' | 'healthy' | 'unknown' | 'previous';

export type NumberStats = {
  dials_7d: number; pickups_7d: number;
  dials_30d: number; pickups_30d: number;
  dials_all: number; pickups_all: number;
  inbound_30d: number;
  first_call: string | null; last_call: string | null;
  daily: { d: string; dials: number; pickups: number }[];
};
export const NO_STATS: NumberStats = {
  dials_7d: 0, pickups_7d: 0, dials_30d: 0, pickups_30d: 0, dials_all: 0, pickups_all: 0,
  inbound_30d: 0, first_call: null, last_call: null, daily: [],
};

export type Health = {
  state: HealthState;
  /** The window the verdict rests on, and what happened in it. */
  window: '7d' | '30d' | null; dials: number; pickups: number; rate: number | null;
};

export const rate = (pickups: number, dials: number): number | null => (dials > 0 ? (pickups / dials) * 100 : null);

/**
 * Is this number still being answered? Judged on the last 7 days when there
 * were enough calls, else on the last 30; with too few in both, nothing is
 * claimed. A previous number is not judged — nothing dials from it any more.
 */
export function judge(role: NumberRole, s: NumberStats, kpi: number): Health {
  if (role === 'previous') return { state: 'previous', window: null, dials: s.dials_30d, pickups: s.pickups_30d, rate: rate(s.pickups_30d, s.dials_30d) };
  const pick = s.dials_7d >= MIN_DIALS ? { window: '7d' as const, dials: s.dials_7d, pickups: s.pickups_7d }
    : s.dials_30d >= MIN_DIALS ? { window: '30d' as const, dials: s.dials_30d, pickups: s.pickups_30d }
    : null;
  if (!pick) return { state: 'unknown', window: null, dials: s.dials_30d, pickups: s.pickups_30d, rate: rate(s.pickups_30d, s.dials_30d) };
  const r = rate(pick.pickups, pick.dials) as number;
  return { state: r < kpi ? 'below' : 'healthy', ...pick, rate: r };
}

/** "2. Luxury Renovations" → { slot: 2, company: "Luxury Renovations" }; no prefix → slot null. */
export function readFriendlyName(name: string): { slot: number | null; company: string } {
  const m = (name ?? '').trim().match(/^(\d)\s*[.)\-:]\s*(.+)$/);
  return m ? { slot: Number(m[1]), company: m[2].trim() } : { slot: null, company: (name ?? '').trim() };
}

/**
 * Which of a client's numbers is the one in use. The highest numbered name
 * wins ("2." over "1."); with no numbering, the newest. Everything else is a
 * previous number.
 */
export function assignRoles<T extends { friendly_name: string; added_at: string | null }>(numbers: T[]): Map<T, NumberRole> {
  const out = new Map<T, NumberRole>();
  if (!numbers.length) return out;
  const ranked = [...numbers].sort((a, b) => {
    const sa = readFriendlyName(a.friendly_name).slot ?? 0, sb = readFriendlyName(b.friendly_name).slot ?? 0;
    if (sa !== sb) return sb - sa;
    return String(b.added_at ?? '').localeCompare(String(a.added_at ?? ''));
  });
  ranked.forEach((n, i) => out.set(n, i === 0 ? 'current' : 'previous'));
  return out;
}

/** How many numbers a client should have: two with Facebook Ads, one on SMS alone. */
export const expectedNumbers = (service: string | null | undefined): number => (service === 'sms' ? 1 : 2);

/** +15026608794 → (502) 660-8794 */
export function prettyNumber(e164: string): string {
  const d = (e164 ?? '').replace(/\D/g, '');
  const ten = d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
  return ten.length === 10 ? `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}` : e164;
}

export type PhoneNumberView = {
  number: string; friendly_name: string; role: NumberRole;
  added_at: string | null; age_days: number | null;
  stats: NumberStats; health: Health;
};
export type PhoneClientView = {
  client_id: string | null; client_name: string; service: string | null; live: boolean;
  expected: number; numbers: PhoneNumberView[];
  /** When the current number replaced the one before it, if it did. */
  last_rotated_at: string | null;
  /** Numbers this client used to have that are gone from the phone system. */
  retired: { number: string; friendly_name: string; added_at: string | null; gone_at: string }[];
  needs_rotation: boolean;
};
export type PhoneNumbersData = {
  ready: boolean; error?: string;
  connected: boolean;                       // the GHL key is there
  kpi: number; pickup_seconds: number; min_dials: number; can_edit: boolean;
  synced_at: string | null; sync_error: string | null;
  clients: PhoneClientView[];
  /** In the phone system, but no roster client by that name. */
  unlinked: PhoneNumberView[];
  /** Live clients with no number found. */
  missing: { client_id: string; client_name: string; service: string | null }[];
  totals: { in_use: number; below: number; healthy: number; unknown: number; dials_7d: number; pickups_7d: number };
};
