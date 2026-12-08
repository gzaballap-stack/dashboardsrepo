import { getAuthContext, isAuthError } from '@/lib/api-auth';
import { NextResponse } from 'next/server';
import { cardVaultGet, cardVaultPost } from '@/lib/card-vault';
import { addVaultCardToStripe } from '@/lib/client-survey-server';

// Card vault — a client's card, stored encrypted. What it does, and the rules
// it keeps, are in lib/card-vault.ts. Reached with Onboarding access; reading a
// card back takes an admin and their password.

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const ctx = await getAuthContext();
  if (isAuthError(ctx)) return ctx;
  const params = new URL(req.url).searchParams;
  return cardVaultGet(ctx, params.get('client_id'), params.get('past_id'));
}

export async function POST(req: Request) {
  const ctx = await getAuthContext();
  if (isAuthError(ctx)) return ctx;
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const res = await cardVaultPost(ctx, body);
  // A roster client's card, also handed to Stripe by the browser: put it on
  // their Stripe customer once it is safely in the vault.
  if (body.action !== 'save' || !res.ok || typeof body.client_id !== 'string' || !body.payment_method) return res;
  const out = await res.json() as Record<string, unknown>;
  const stripe = await addVaultCardToStripe(ctx.service, body.client_id, body.payment_method);
  return NextResponse.json({ ...out, stripe }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}
