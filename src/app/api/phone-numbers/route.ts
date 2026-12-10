import { NextResponse } from 'next/server';
import { getAuthContext, isAuthError, type AuthContext } from '@/lib/api-auth';
import { phonesConnected, readPhoneNumbers, savePickupKpi, syncPhoneNumbersOnce } from '@/lib/phone-numbers';

// Phone Numbers (Clients menu) — every client's number(s) and whether each is
// still being answered. Rules in lib/phone-health.ts, GHL + database in
// lib/phone-numbers.ts. See NOTES.md 2026-12-10.
//
//   GET                        the page (brings the data up to date first when it is over 30 minutes old)
//   POST { action: 'refresh' } read GHL again now
//        { action: 'kpi', value }   admins — the pickup rate a number should stay above (%)

export const dynamic = 'force-dynamic';

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function isAdmin(ctx: AuthContext): Promise<boolean> {
  const { data } = await ctx.service.from('profiles').select('is_admin').eq('id', ctx.userId).maybeSingle();
  return data?.is_admin === true;
}

export async function GET() {
  const ctx = await getAuthContext();
  if (isAuthError(ctx)) return ctx;
  return NextResponse.json(await readPhoneNumbers(ctx.service, { canEdit: await isAdmin(ctx), refresh: true }));
}

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (isAuthError(ctx)) return ctx;
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const admin = await isAdmin(ctx);

  if (body.action === 'refresh') {
    if (!phonesConnected()) return bad('GoHighLevel is not connected here', 503);
    const done = await syncPhoneNumbersOnce(ctx.service, { maxPages: 6 });
    if (!done.ok) return bad(done.error === 'needs_setup' ? 'Phone Numbers needs a one-off database update first' : (done.error ?? 'Could not refresh'), 502);
    return NextResponse.json(await readPhoneNumbers(ctx.service, { canEdit: admin }));
  }

  if (body.action === 'kpi') {
    if (!admin) return bad('Only an admin can change the KPI', 403);
    const problem = await savePickupKpi(ctx.service, Number(body.value));
    if (problem) return bad(problem);
    return NextResponse.json(await readPhoneNumbers(ctx.service, { canEdit: admin }));
  }

  return bad('Unknown action');
}
