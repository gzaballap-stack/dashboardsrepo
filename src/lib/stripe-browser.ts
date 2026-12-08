// Browser only. A card typed into the card vault is also handed straight to
// Stripe with the publishable key, so it can be put on the client's Stripe
// customer. Stripe answers with an id for it (`pm_…`); only that id goes to
// our server — the card number never does (same as the vault itself).

import { tidyCard, type CardInput } from "./card-format";

export async function cardToStripe(publishableKey: string | null | undefined, card: CardInput): Promise<{ id?: string; error?: string }> {
  if (!publishableKey) return {};
  const c = tidyCard(card);
  const [mm, yy] = c.exp.split("/");
  const body = new URLSearchParams({
    type: "card", "card[number]": c.number, "card[exp_month]": String(Number(mm)), "card[exp_year]": `20${yy}`, "card[cvc]": c.cvc,
    ...(c.name ? { "billing_details[name]": c.name } : {}),
  });
  try {
    const res = await fetch("https://api.stripe.com/v1/payment_methods", {
      method: "POST", headers: { Authorization: `Bearer ${publishableKey}`, "Content-Type": "application/x-www-form-urlencoded" }, body,
      signal: AbortSignal.timeout(20_000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || typeof json.id !== "string") return { error: json?.error?.message ?? "Stripe did not take the card" };
    return { id: json.id };
  } catch {
    return { error: "Could not reach Stripe" };
  }
}
