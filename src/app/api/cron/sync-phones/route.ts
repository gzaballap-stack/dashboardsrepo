import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase';
import { validateWebhookSecret } from '@/lib/api-auth';
import { syncPhoneNumbersOnce } from '@/lib/phone-numbers';

// Phone Numbers: read the numbers and the calls from GoHighLevel into the
// database (lib/phone-numbers.ts). The scheduled spend sync calls the same
// function three times a day, and the page refreshes itself when its data is
// over 30 minutes old — this route is for the first fill and for a refill.
// Body (optional): { full: true } reads every call GHL has, not just the new ones;
//                  { pages: n } caps how many pages of 500 calls one run reads.

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!validateWebhookSecret(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const body = await req.json().catch(() => ({})) as { full?: unknown; pages?: unknown };
  const pages = Number(body.pages);
  const done = await syncPhoneNumbersOnce(createServiceClient(), {
    full: body.full === true,
    ...(Number.isInteger(pages) && pages > 0 && pages <= 200 ? { maxPages: pages } : {}),
  });
  return NextResponse.json(done, { status: done.ok ? 200 : 502 });
}
