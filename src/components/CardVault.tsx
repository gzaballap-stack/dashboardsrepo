"use client";

// A client's card, stored locked (lib/card-vault.ts has the rules). This is the
// only screen that takes a card in or shows one. Cards are locked and unlocked
// here in the browser (lib/vault-crypto.ts): saving needs no password; showing
// one takes an admin and the vault password, which never leaves this page — or,
// on a device where that admin has turned it on, their fingerprint / face.

import { useEffect, useRef, useState } from "react";
import { EMPTY_CARD, brandOf, cardProblem, cardStarted, formatExp, formatNumber, tidyCard, type CardInput } from "@/lib/card-format";
import {
  FINGERPRINT_FAILED, changePassword, createPasskey, createVault, fingerprintAvailable, lockCard, makeRecoveryCode, openCard, openCardWithPasskey,
  passwordProblem, resetWithRecoveryCode, touchPasskey, unlockVaultKey, wrapForPasskey, type Envelope, type KeyCopy, type KeyMaterial, type PasskeyWrap,
} from "@/lib/vault-crypto";
import { cardToStripe } from "@/lib/stripe-browser";

const BORDER = "1px solid rgba(0,0,0,0.08)";
const INPUT = { background: "#ffffff", border: "1px solid rgba(0,0,0,0.162)", color: "#111111" } as const;
const SHOW_SECONDS = 60;

type Summary = { slot?: number; brand: string; last4: string; saved_by: string | null; saved_at: string | null };
type Status = {
  enabled: boolean; ready: boolean; setup?: boolean; public_key?: string | null; stripe_key?: string | null; can_reveal?: boolean;
  card?: Summary | null; cards?: Summary[]; max_cards?: number; history?: { user_name: string; action: string; at: string }[]; error?: string;
  // Admins only: who they are, and which of their devices open the vault by fingerprint.
  me?: { id: string; name: string }; fingerprint?: { ready: boolean; credentials: { credential_id: string; rp_id: string }[] };
  // Admins only: has a recovery code been made (null = that part is not set up yet).
  recovery?: boolean | null;
};
/** Turning fingerprint unlock on, part-way: the opened key, then the passkey this device made. */
type Enrolling = { key: CryptoKey; made?: { credential_id: string; output: BufferSource | null } };

const ACTION: Record<string, string> = {
  saved: "Saved", replaced: "Replaced", revealed: "Opened", denied: "not an admin", deleted: "Deleted",
  failed: "Wrong password", attempted: "result unknown",
};
const ACTION_COLOR: Record<string, string> = { denied: "#b91c1c", failed: "#b91c1c", attempted: "#b45309" };
/** The card history, in three lists: who opened it, who tried and failed, and the rest. */
const HISTORY_GROUPS: { title: string; actions: string[]; showAction: boolean }[] = [
  { title: "Opened By", actions: ["revealed"], showAction: false },
  { title: "Failed Attempts", actions: ["failed", "attempted", "denied"], showAction: false },
  { title: "Saved, Replaced or Deleted", actions: ["saved", "replaced", "deleted"], showAction: true },
];
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

async function call(body: Record<string, unknown>) {
  try {
    const res = await fetch("/api/card-vault", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    return res.ok ? json : { error: json.error ?? "Something went wrong" };
  } catch {
    return { error: "Could not reach the server" };
  }
}
/** Tell the vault log whether the card just handed out opened (true) or not (wrong password / fingerprint). */
async function report(logId: unknown, ok: boolean) {
  if (typeof logId === "string") await call({ action: "opened", log_id: logId, ok });
}

/**
 * Whose card it is: a roster client, or a past client — someone kept off the
 * roster whose survey is on file (the id is that survey's).
 */
export type CardOwner = { clientId: string } | { pastId: string };
const ownerOf = (clientId?: string, pastId?: string): CardOwner => (pastId ? { pastId } : { clientId: clientId ?? "" });
/** What the card is locked to. The server ties its own lock to the same text. */
const lockedTo = (o: CardOwner) => ("pastId" in o ? `past:${o.pastId}` : o.clientId);
const ownerParam = (o: CardOwner) => ("pastId" in o ? { past_id: o.pastId } : { client_id: o.clientId });
const readStatus = (owner?: CardOwner): Promise<Status> => {
  const q = !owner ? "" : "pastId" in owner ? `?past_id=${encodeURIComponent(owner.pastId)}` : `?client_id=${encodeURIComponent(owner.clientId)}`;
  return fetch(`/api/card-vault${q}`, { cache: "no-store" }).then(r => r.json());
};

/**
 * Whether a card can be saved here: storage on, and the vault password set.
 * `waiting` = on but no vault password yet; `admin` = this person may set it.
 */
export function useCardVault(): { on: boolean; waiting: boolean; admin: boolean; checked: boolean; refresh: () => void } {
  const [state, setState] = useState({ on: false, waiting: false, admin: false, checked: false });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    readStatus().then(d => setState({ on: !!d.enabled && !!d.ready && !!d.setup, waiting: !!d.enabled && !!d.ready && !d.setup, admin: !!d.can_reveal, checked: true }))
      .catch(() => setState({ on: false, waiting: false, admin: false, checked: true }));
  }, [tick]);
  return { ...state, refresh: () => setTick(n => n + 1) };
}

/** What happened to the card in Stripe (roster clients only). null = not tried (no Stripe here). */
export type StripeOutcome = { saved?: string; isDefault?: boolean; error?: string } | null;

/** The Stripe outcome in a few words, for under the card. */
export function stripeNote(s: StripeOutcome | undefined): { text: string; bad: boolean } | null {
  if (!s) return null;
  if (s.error) return { text: `Saved in the vault, but not added to Stripe: ${s.error}`, bad: true };
  return { text: `Also added to the client's Stripe${s.isDefault ? " — it is the card charges use" : ""}.`, bad: false };
}

/**
 * Lock a card in this browser and save it for a client. `slot`: a number replaces that card, "new" adds one more, left out is the first card.
 * A roster client's card is also handed to Stripe from this browser and put on their Stripe customer (`stripeKey`, V1 only).
 */
export async function saveCard(who: string | CardOwner, card: CardInput, publicKey?: string | null, slot?: number | "new", stripeKey?: string | null): Promise<{ card?: Summary; stripe?: StripeOutcome; error?: string }> {
  const owner: CardOwner = typeof who === "string" ? { clientId: who } : who;
  try {
    const status = publicKey && stripeKey !== undefined ? null : await readStatus();
    const key = publicKey ?? status?.public_key;
    if (!key) return { error: "The vault password has not been set yet" };
    const clean = tidyCard(card);
    const envelope = await lockCard(key, clean, lockedTo(owner));
    const toStripe = "clientId" in owner ? await cardToStripe(stripeKey !== undefined ? stripeKey : status?.stripe_key, clean) : {};
    const saved = await call({ action: "save", ...ownerParam(owner), envelope, brand: brandOf(clean.number), last4: clean.number.slice(-4), ...(slot === undefined ? {} : { slot }), ...(toStripe.id ? { payment_method: toStripe.id } : {}) });
    if (!saved.error && toStripe.error) saved.stripe = { error: toStripe.error };
    return saved;
  } catch {
    return { error: "This browser could not lock the card" };
  }
}

/** The four boxes (no billing zip since 2026-11-20 — the owner did not want it asked). Nothing typed here is kept by the browser's own card autofill. */
export function CardFields({ value, onChange, idPrefix = "vault" }: { value: CardInput; onChange: (c: CardInput) => void; idPrefix?: string }) {
  const set = (k: keyof CardInput, v: string) => onChange({ ...value, [k]: v });
  const box = (k: keyof CardInput, label: string, props: React.InputHTMLAttributes<HTMLInputElement>, wide = false) => (
    <div className={wide ? "sm:col-span-2" : ""}>
      <label htmlFor={`${idPrefix}-${k}`} className="block text-xs font-semibold mb-1.5" style={{ color: "#4a4a4a" }}>{label}</label>
      <input id={`${idPrefix}-${k}`} type="text" value={value[k]} autoComplete="off" data-lpignore="true" data-1p-ignore spellCheck={false}
        className="w-full px-3 py-2 rounded-lg text-sm outline-none" style={INPUT} {...props} />
    </div>
  );
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5">
      {box("name", "Name on card", { onChange: e => set("name", e.target.value) }, true)}
      {box("number", "Card number", { inputMode: "numeric", placeholder: "0000 0000 0000 0000", onChange: e => set("number", formatNumber(e.target.value)) }, true)}
      {box("exp", "Expiry", { inputMode: "numeric", placeholder: "MM/YY", onChange: e => set("exp", formatExp(e.target.value)) })}
      {box("cvc", "Security code", { inputMode: "numeric", placeholder: "CVC", onChange: e => set("cvc", e.target.value.replace(/\D/g, "").slice(0, 4)) })}
    </div>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-3 py-1.5" style={{ borderTop: BORDER }}>
      <span className="text-xs" style={{ color: "#767676" }}>{label}</span>
      <span className="flex items-center gap-2">
        <span className="text-sm font-semibold tabular-nums" style={{ color: "#111111", userSelect: "all" }}>{value}</span>
        <button type="button" className="text-xs px-2 py-1 rounded-md font-medium" style={{ background: "rgba(0,0,0,0.06)", color: "#111111" }}
          onClick={async () => { try { await navigator.clipboard.writeText(value.replace(/\s/g, "")); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch { /* select and copy by hand */ } }}>
          {copied ? "Copied" : "Copy"}
        </button>
      </span>
    </div>
  );
}

/** A password box with the usual eye inside it to show or hide what was typed. */
function Secret({ id, label, value, onChange, autoFocus = false }: { id: string; label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold mb-1.5" style={{ color: "#4a4a4a" }}>{label}</label>
      <div className="relative">
        <input id={id} type={visible ? "text" : "password"} autoFocus={autoFocus} autoComplete="off" data-lpignore="true" data-1p-ignore spellCheck={false} value={value} onChange={e => onChange(e.target.value)}
          className="w-full pl-3 pr-9 py-1.5 rounded-lg text-sm outline-none" style={INPUT} />
        <button type="button" onClick={() => setVisible(v => !v)} aria-label={visible ? "Hide password" : "Show password"} title={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 flex items-center justify-center px-2.5" style={{ color: "#767676" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="M4 4l16 16" />}
          </svg>
        </button>
      </div>
    </div>
  );
}

/**
 * A recovery code, on screen once — right after it is made. It was made in this
 * browser and is not sent or saved anywhere; closing this is the last anyone
 * sees of it.
 */
function CodeShown({ code, onDone }: { code: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3">
      <p className="text-xs" style={{ color: "#4a4a4a" }}>
        <span className="font-semibold" style={{ color: "#111111" }}>Recovery Code.</span> If the vault password is ever forgotten, this code sets a new one.
        <span className="font-semibold" style={{ color: "#b91c1c" }}> It is shown once, now, and is not saved anywhere.</span> Print it or keep it in a password manager — not in an email or a chat.
      </p>
      <div className="flex items-center justify-between gap-3 rounded-lg px-3 py-2.5" style={{ background: "#ffffff", border: BORDER }}>
        <span className="text-sm font-semibold" style={{ color: "#111111", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", letterSpacing: "0.04em", userSelect: "all", wordBreak: "break-word" }}>{code}</span>
        <button type="button" className="text-xs px-2 py-1 rounded-md font-medium shrink-0" style={{ background: "rgba(0,0,0,0.06)", color: "#111111" }}
          onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1200); } catch { /* select and copy by hand */ } }}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <label className="flex items-start gap-2 text-xs" style={{ color: "#4a4a4a" }}>
        <input type="checkbox" checked={saved} onChange={e => setSaved(e.target.checked)} className="mt-0.5" />
        I have saved the recovery code somewhere safe.
      </label>
      <div className="flex justify-end">
        <button type="button" disabled={!saved} onClick={onDone} className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: "#000000", color: "#ffffff", opacity: saved ? 1 : 0.4 }}>Done</button>
      </div>
    </div>
  );
}

/**
 * Choosing the vault password, once. Shown to admins wherever a card would be
 * saved — the survey and the onboarding card — until it has been set. Not a
 * <form> on purpose: it sits inside the survey's own form.
 */
export function VaultSetup({ onDone, idPrefix = "vault-setup" }: { onDone: () => void; idPrefix?: string }) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);   // the recovery code, shown before this closes
  const ready = !busy && agreed && !!next;

  async function submit() {
    if (!ready) return;
    const problem = passwordProblem(next, again);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null);
    try {
      const made = await createVault(next);
      const r = await call({ action: "setup", ...made.vault });   // the code itself stays here
      if (r.error) setError(r.error);
      else { setNext(""); setAgain(""); setCode(made.code); }
    } catch (e) { setError(e instanceof Error ? e.message : "This browser could not set up the vault"); }
    setBusy(false);
  }
  const onEnter = (e: React.KeyboardEvent) => { if (e.key === "Enter") { e.preventDefault(); submit(); } };

  if (code) return <CodeShown code={code} onDone={() => { setCode(null); onDone(); }} />;
  if (!open) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs" style={{ color: "#4a4a4a" }}>Set a vault password before any card can be saved.</span>
        <button type="button" className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: "#000000", color: "#ffffff" }} onClick={() => setOpen(true)}>Set Vault Password</button>
      </div>
    );
  }
  return (
    <div className="space-y-3" onKeyDown={onEnter}>
      <p className="text-xs" style={{ color: "#4a4a4a" }}>
        This password opens every stored card. It is not saved anywhere — not in the dashboard, not by anyone who works on it.
        Write it down somewhere safe. You get a recovery code next, in case it is forgotten.
        <span className="font-semibold" style={{ color: "#b91c1c" }}> Lose both and the stored cards are gone for good.</span>
      </p>
      <Secret id={`${idPrefix}-new`} label="Vault Password (12 characters or more)" value={next} onChange={v => { setError(null); setNext(v); }} autoFocus />
      <Secret id={`${idPrefix}-again`} label="Type It Again" value={again} onChange={v => { setError(null); setAgain(v); }} />
      <label className="flex items-start gap-2 text-xs" style={{ color: "#4a4a4a" }}>
        <input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} className="mt-0.5" />
        I have written the password down.
      </label>
      <div className="flex items-center justify-end gap-2">
        <button type="button" className="text-xs px-2" style={{ color: "#767676" }} onClick={() => { setOpen(false); setNext(""); setAgain(""); setAgreed(false); setError(null); }}>Cancel</button>
        <button type="button" disabled={!ready} onClick={submit} className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ background: "#000000", color: "#ffffff", opacity: ready ? 1 : 0.4 }}>{busy ? "Setting Up…" : "Set Vault Password"}</button>
      </div>
      {error && <p className="text-xs" style={{ color: "#b91c1c" }}>{error}</p>}
    </div>
  );
}

type Mode = "idle" | "add" | "ask" | "confirm-delete" | "change" | "finger" | "recovery" | "forgot";

export default function CardVaultPanel({ clientId, pastId }: {
  clientId?: string;
  /** A past client (not on the roster): the id of their saved survey. */
  pastId?: string;
}) {
  const owner = ownerOf(clientId, pastId);
  const [status, setStatus] = useState<Status | null>(null);
  const [mode, setMode] = useState<Mode>("idle");
  const [draft, setDraft] = useState<CardInput>(EMPTY_CARD);
  const [pw, setPw] = useState({ current: "", next: "", again: "" });
  const [shown, setShown] = useState<CardInput | null>(null);
  const [slot, setSlot] = useState<number | "new">(1);   // which of the client's cards is being worked on
  const [left, setLeft] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const [canFinger, setCanFinger] = useState(false);   // this device has a sensor the browser can use
  const [touching, setTouching] = useState(false);     // vault password accepted; waiting on the sensor
  const [code, setCode] = useState<string | null>(null); // a recovery code just made, on screen once
  const [typedCode, setTypedCode] = useState("");
  const enrolling = useRef<Enrolling | null>(null);
  const uid = (pastId ?? clientId ?? "").slice(0, 6);

  useEffect(() => { fingerprintAvailable().then(setCanFinger); }, []);

  useEffect(() => {
    readStatus(ownerOf(clientId, pastId)).then(d => setStatus(d)).catch(() => setStatus({ enabled: false, ready: false, error: "Could not load the card" }));
  }, [clientId, pastId, reloads]);

  // A card on screen hides itself.
  useEffect(() => {
    if (!shown) return;
    const t = setInterval(() => setLeft(n => {
      if (n <= 1) { setShown(null); return 0; }
      return n - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [shown]);

  const reset = () => { setMode("idle"); setDraft(EMPTY_CARD); setPw({ current: "", next: "", again: "" }); setError(null); setTouching(false); setTypedCode(""); enrolling.current = null; };
  const go = (m: Mode) => { setError(null); setNotice(null); setMode(m); };
  const pick = (s: number | "new", m: Mode) => { setSlot(s); go(m); };
  const at = typeof slot === "number" ? slot : 1;
  const fail = (e: unknown, fallback: string) => setError(e instanceof Error ? e.message : fallback);

  async function change() {
    const problem = passwordProblem(pw.next, pw.again);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null);
    try {
      const got = await call({ action: "key" });
      if (got.error || !got.key) setError(got.error ?? "Could not reach the vault");
      else {
        const r = await call({ action: "rewrap", ...(await changePassword(got.key as KeyMaterial, pw.current, pw.next)) });
        if (r.error) setError(r.error);
        else { reset(); setNotice("Vault password changed. Fingerprint unlock is now off for everyone — turn it on again with the new password."); setReloads(n => n + 1); }
      }
    } catch (e) { fail(e, "Could not change the vault password"); }
    setBusy(false);
  }

  /** A (new) recovery code for a vault that already has its password. */
  async function makeCode() {
    if (!pw.current) return;
    setBusy(true); setError(null);
    try {
      const got = await call({ action: "key" });
      if (got.error || !got.key) throw new Error(got.error ?? "Could not reach the vault");
      const made = await makeRecoveryCode(got.key as KeyMaterial, pw.current);
      const r = await call({ action: "recovery_set", recovery: made.recovery });   // the code itself stays here
      if (r.error) throw new Error(r.error);
      reset(); setCode(made.code);
    } catch (e) { fail(e, "Could not make a recovery code"); setPw(p => ({ ...p, current: "" })); }
    setBusy(false);
  }

  /** Forgot the vault password: the recovery code sets a new one. */
  async function forgotReset() {
    const problem = passwordProblem(pw.next, pw.again);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null);
    try {
      const got = await call({ action: "recovery_key" });
      if (got.error || !got.recovery) throw new Error(got.error ?? "Could not reach the vault");
      const r = await call({ action: "rewrap", via: "recovery", ...(await resetWithRecoveryCode(got.recovery as KeyCopy, typedCode, pw.next)) });
      if (r.error) throw new Error(r.error);
      reset(); setNotice("New vault password set. The recovery code still works. Fingerprint unlock is now off for everyone — turn it on again with the new password."); setReloads(n => n + 1);
    } catch (e) { fail(e, "Could not set a new vault password"); }
    setBusy(false);
  }

  async function save() {
    const problem = cardProblem(draft);
    if (problem) { setError(problem); return; }
    setBusy(true); setError(null);
    const r = await saveCard(owner, draft, status?.public_key, slot, status?.stripe_key ?? null);
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    reset(); setShown(null); setReloads(n => n + 1);
    const note = stripeNote(r.stripe);
    if (note) { if (note.bad) setError(note.text); else setNotice(note.text); }
  }

  async function reveal() {
    if (!pw.current) return;
    setBusy(true); setError(null);
    try {
      const r = await call({ action: "open", ...ownerParam(owner), slot: at });
      if (r.error || !r.envelope || !r.key) setError(r.error ?? "Could not fetch the card");
      else {
        let card: CardInput;
        try {
          card = await openCard(r.key as KeyMaterial, pw.current, r.envelope as Envelope, lockedTo(owner));
        } catch (e) {
          await report(r.log_id, false);
          throw e;
        }
        await report(r.log_id, true);
        reset(); setShown(card); setLeft(SHOW_SECONDS); setReloads(n => n + 1);
      }
    } catch (e) { fail(e, "Could not open the card"); setPw(p => ({ ...p, current: "" })); setReloads(n => n + 1); }
    setBusy(false);
  }

  // A passkey only works on the address it was made on (the live site, or the old one).
  const credentials = status?.fingerprint?.credentials ?? [];
  const here = typeof window === "undefined" ? "" : window.location.hostname;
  const mine = credentials.filter(c => c.rp_id === here).map(c => c.credential_id);

  /** Show Card by fingerprint. The sensor comes first: nothing is fetched, or logged, until it has been touched. */
  async function touchReveal(s: number = at) {
    setSlot(s); setBusy(true); setError(null); setNotice(null);
    try {
      const touch = await touchPasskey(mine);
      const r = await call({ action: "open", ...ownerParam(owner), slot: s, credential_id: touch.credential_id });
      if (r.error || !r.envelope || !r.passkey) throw new Error(r.error ?? "Could not fetch the card");
      let card: CardInput;
      try {
        card = await openCardWithPasskey(r.passkey as PasskeyWrap, touch.output, r.envelope as Envelope, lockedTo(owner));
      } catch (e) {
        await report(r.log_id, false);
        throw e;
      }
      await report(r.log_id, true);
      reset(); setShown(card); setLeft(SHOW_SECONDS); setReloads(n => n + 1);
    } catch (e) { setMode("ask"); fail(e, FINGERPRINT_FAILED); setReloads(n => n + 1); }
    setBusy(false);
  }

  /** Turning it on, first half: the vault password, once. */
  async function fingerStart() {
    if (!pw.current) return;
    setBusy(true); setError(null);
    try {
      const got = await call({ action: "key" });
      if (got.error || !got.key) throw new Error(got.error ?? "Could not reach the vault");
      enrolling.current = { key: await unlockVaultKey(got.key as KeyMaterial, pw.current) };
    } catch (e) { fail(e, "Could not open the vault"); setPw(p => ({ ...p, current: "" })); setBusy(false); return; }
    setPw(p => ({ ...p, current: "" })); setTouching(true);
    await fingerFinish();
  }

  /** Second half: the sensor. Safe to press again — it picks up where it stopped. */
  async function fingerFinish() {
    const e = enrolling.current;
    if (!e || !status?.me) return;
    setBusy(true); setError(null);
    try {
      e.made ??= await createPasskey(status.me, credentials.map(c => c.credential_id));
      e.made.output ??= (await touchPasskey([e.made.credential_id])).output;
      const r = await call({ action: "passkey_add", credential_id: e.made.credential_id, rp_id: here, ...(await wrapForPasskey(e.key, e.made.output)) });
      if (r.error) throw new Error(r.error);
      reset(); setNotice("Fingerprint unlock is on for this device."); setReloads(n => n + 1);
    } catch (err) { fail(err, FINGERPRINT_FAILED); }
    setBusy(false);
  }

  async function fingerOff() {
    setBusy(true); setError(null); setNotice(null);
    const r = await call({ action: "passkey_remove" });
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    setNotice("Fingerprint unlock is off."); setReloads(n => n + 1);
  }

  async function remove() {
    setBusy(true); setError(null);
    const r = await call({ action: "delete", ...ownerParam(owner), slot: at });
    setBusy(false);
    if (r.error) { setError(r.error); return; }
    reset(); setShown(null); setReloads(n => n + 1);
  }

  if (!status) return null;
  const head = <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#949494" }}>Card on File</p>;
  const btn = "px-3 py-1.5 rounded-lg text-xs font-semibold";
  const black = { background: "#000000", color: "#ffffff" };
  const grey = { background: "rgba(0,0,0,0.06)", color: "#111111" };

  if (!status.ready || !status.enabled) {
    return (
      <div>
        {head}
        <p className="text-xs mt-1.5" style={{ color: "#949494" }}>{!status.ready ? (status.error ?? "Card storage needs a database update first.") : "Card storage is not switched on yet."}</p>
      </div>
    );
  }

  // Nothing can be saved until an admin has chosen the vault password.
  if (!status.setup) {
    return (
      <div>
        {head}
        <div className="rounded-xl mt-1.5 px-3 py-3" style={{ background: "#fafafa", border: BORDER }}>
          {!status.can_reveal ? (
            <p className="text-xs" style={{ color: "#4a4a4a" }}>Cards can be saved once an admin has set the vault password.</p>
          ) : (
            <VaultSetup idPrefix={`vault-setup-${uid}`} onDone={() => { setNotice("Vault password set. Cards can be saved now."); setReloads(n => n + 1); }} />
          )}
          {error && <p className="text-xs mt-2" style={{ color: "#b91c1c" }}>{error}</p>}
        </div>
      </div>
    );
  }

  const cards: Summary[] = status.cards ?? (status.card ? [status.card] : []);
  const name = (c: { brand: string; last4: string }) => `${c.brand} •••• ${c.last4}`;
  const active = typeof slot === "number" ? cards.find(c => (c.slot ?? 1) === slot) : undefined;
  const several = cards.length > 1;
  const room = cards.length < (status.max_cards ?? 1);
  const fingerReady = !!status.fingerprint?.ready && canFinger;   // can be turned on here
  const byTouch = fingerReady && mine.length > 0;                  // is on, on this device
  return (
    <div>
      {head}
      <div className="rounded-xl mt-1.5 px-3 py-2.5" style={{ background: "#fafafa", border: BORDER }}>
        {!cards.length && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs" style={{ color: "#4a4a4a" }}>No card saved for this client.</span>
            {mode === "idle" && !shown && <button type="button" className={btn} style={grey} onClick={() => pick("new", "add")}>Add Card</button>}
          </div>
        )}
        {cards.map((c, i) => {
          const n = c.slot ?? 1;
          return (
            <div key={n} className="flex flex-wrap items-center justify-between gap-2" style={i ? { borderTop: BORDER, marginTop: 8, paddingTop: 8 } : undefined}>
              <span className="text-sm" style={{ color: "#111111" }}>
                <span className="font-semibold">{name(c)}</span>
                <span className="text-xs" style={{ color: "#949494" }}>{c.saved_by ? ` · saved by ${c.saved_by}` : ""}{c.saved_at ? `, ${when(c.saved_at)}` : ""}</span>
              </span>
              {mode === "idle" && !shown && (
                <span className="flex items-center gap-1.5">
                  {status.can_reveal && (
                    <button type="button" disabled={busy} className={btn} style={{ ...black, opacity: busy ? 0.4 : 1 }} onClick={() => (byTouch ? touchReveal(n) : pick(n, "ask"))}>
                      {busy && byTouch && slot === n ? "Waiting for Fingerprint…" : "Show Card"}
                    </button>
                  )}
                  <button type="button" disabled={busy} className={btn} style={grey} onClick={() => pick(n, "add")}>Replace</button>
                  {status.can_reveal && <button type="button" disabled={busy} className="text-xs px-1" style={{ color: "#949494" }} onClick={() => pick(n, "confirm-delete")}>Delete</button>}
                </span>
              )}
            </div>
          );
        })}
        {cards.length > 0 && room && mode === "idle" && !shown && (
          <div className="mt-2.5">
            <button type="button" disabled={busy} className={btn} style={grey} onClick={() => pick("new", "add")}>Add Another Card</button>
          </div>
        )}

        {mode === "add" && (
          <div className="mt-3">
            {cards.length > 0 && <p className="text-xs font-semibold mb-2" style={{ color: "#4a4a4a" }}>{active ? `Replacing ${name(active)}` : "Another card for this client"}</p>}
            <CardFields value={draft} onChange={c => { setError(null); setDraft(c); }} idPrefix={`vault-${uid}`} />
            <div className="flex items-center justify-end gap-2 mt-3">
              <button type="button" className="text-xs px-2" style={{ color: "#767676" }} onClick={reset}>Cancel</button>
              <button type="button" disabled={busy || !cardStarted(draft)} className={btn} style={{ ...black, opacity: busy || !cardStarted(draft) ? 0.4 : 1 }} onClick={save}>
                {busy ? "Saving…" : "Save Card"}
              </button>
            </div>
          </div>
        )}

        {mode === "ask" && (
          <form className="mt-3" onSubmit={e => { e.preventDefault(); reveal(); }}>
            {several && active && <p className="text-xs font-semibold mb-2" style={{ color: "#4a4a4a" }}>Opening {name(active)}</p>}
            <div className="flex items-end gap-2">
              <div className="flex-1" style={{ minWidth: 0 }}>
                <Secret id={`vault-pw-${uid}`} label="Vault Password" value={pw.current} onChange={v => { setError(null); setPw(p => ({ ...p, current: v })); }} autoFocus />
              </div>
              <button type="submit" disabled={busy || !pw.current} className={btn} style={{ ...black, opacity: busy || !pw.current ? 0.4 : 1 }}>{busy ? "Opening…" : "Submit"}</button>
              <button type="button" className="text-xs px-1 pb-2" style={{ color: "#767676" }} onClick={reset}>Cancel</button>
            </div>
            <p className="text-xs mt-1.5" style={{ color: "#949494" }}>
              Each opening is logged with your name and the time.
              {byTouch && <> <button type="button" disabled={busy} className="underline" onClick={() => touchReveal()}>Use Fingerprint Instead</button></>}
              {" "}<button type="button" className="underline" onClick={() => go("forgot")}>Forgot the Password?</button>
            </p>
          </form>
        )}

        {mode === "recovery" && (
          <form className="mt-3" onSubmit={e => { e.preventDefault(); makeCode(); }}>
            <p className="text-xs mb-2" style={{ color: "#4a4a4a" }}>
              {status.recovery
                ? "Type the vault password to make a new recovery code. The old code stops working."
                : "Type the vault password to make a recovery code — the way back in if the password is ever forgotten."}
            </p>
            <div className="flex items-end gap-2">
              <div className="flex-1" style={{ minWidth: 0 }}>
                <Secret id={`vault-rec-${uid}`} label="Vault Password" value={pw.current} onChange={v => { setError(null); setPw(p => ({ ...p, current: v })); }} autoFocus />
              </div>
              <button type="submit" disabled={busy || !pw.current} className={btn} style={{ ...black, opacity: busy || !pw.current ? 0.4 : 1 }}>{busy ? "Making…" : "Make Code"}</button>
              <button type="button" className="text-xs px-1 pb-2" style={{ color: "#767676" }} onClick={reset}>Cancel</button>
            </div>
          </form>
        )}

        {mode === "forgot" && !status.recovery && (
          <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
            <span className="text-xs" style={{ color: "#4a4a4a" }}>No recovery code was made for this vault, so the password cannot be reset.</span>
            <button type="button" className="text-xs px-1" style={{ color: "#767676" }} onClick={reset}>Close</button>
          </div>
        )}

        {mode === "forgot" && !!status.recovery && (
          <form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); forgotReset(); }}>
            <div>
              <label htmlFor={`vault-code-${uid}`} className="block text-xs font-semibold mb-1.5" style={{ color: "#4a4a4a" }}>Recovery Code</label>
              <input id={`vault-code-${uid}`} type="text" autoFocus autoComplete="off" data-lpignore="true" data-1p-ignore spellCheck={false} value={typedCode}
                onChange={e => { setError(null); setTypedCode(e.target.value); }} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
                className="w-full px-3 py-1.5 rounded-lg text-sm outline-none" style={{ ...INPUT, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }} />
            </div>
            <Secret id={`vault-fnew-${uid}`} label="New Vault Password (12 characters or more)" value={pw.next} onChange={v => { setError(null); setPw(p => ({ ...p, next: v })); }} />
            <Secret id={`vault-fagain-${uid}`} label="Type the New One Again" value={pw.again} onChange={v => { setError(null); setPw(p => ({ ...p, again: v })); }} />
            <div className="flex items-center justify-end gap-2">
              <button type="button" className="text-xs px-2" style={{ color: "#767676" }} onClick={reset}>Cancel</button>
              <button type="submit" disabled={busy || !typedCode || !pw.next} className={btn} style={{ ...black, opacity: busy || !typedCode || !pw.next ? 0.4 : 1 }}>{busy ? "Setting…" : "Set New Vault Password"}</button>
            </div>
          </form>
        )}

        {code && <div className="mt-3"><CodeShown code={code} onDone={() => { setCode(null); setNotice("Recovery code saved."); setReloads(n => n + 1); }} /></div>}

        {mode === "finger" && !touching && (
          <form className="mt-3" onSubmit={e => { e.preventDefault(); fingerStart(); }}>
            <p className="text-xs mb-2" style={{ color: "#4a4a4a" }}>
              Type the vault password once. After that, this device opens cards with your fingerprint or face. The vault password keeps working.
            </p>
            <div className="flex items-end gap-2">
              <div className="flex-1" style={{ minWidth: 0 }}>
                <Secret id={`vault-finger-${uid}`} label="Vault Password" value={pw.current} onChange={v => { setError(null); setPw(p => ({ ...p, current: v })); }} autoFocus />
              </div>
              <button type="submit" disabled={busy || !pw.current} className={btn} style={{ ...black, opacity: busy || !pw.current ? 0.4 : 1 }}>{busy ? "Checking…" : "Continue"}</button>
              <button type="button" className="text-xs px-1 pb-2" style={{ color: "#767676" }} onClick={reset}>Cancel</button>
            </div>
          </form>
        )}

        {mode === "finger" && touching && (
          <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
            <span className="text-xs" style={{ color: "#4a4a4a" }}>{busy ? "Follow the prompt on your device — it may ask twice." : "The fingerprint step did not finish."}</span>
            <span className="flex items-center gap-2">
              {!busy && <button type="button" className={btn} style={black} onClick={fingerFinish}>Try Again</button>}
              <button type="button" className="text-xs px-1" style={{ color: "#767676" }} onClick={reset}>Cancel</button>
            </span>
          </div>
        )}

        {mode === "change" && (
          <form className="mt-3 space-y-3" onSubmit={e => { e.preventDefault(); change(); }}>
            <Secret id={`vault-old-${uid}`} label="Current Vault Password" value={pw.current} onChange={v => { setError(null); setPw(p => ({ ...p, current: v })); }} autoFocus />
            <Secret id={`vault-new-${uid}`} label="New Vault Password (12 characters or more)" value={pw.next} onChange={v => { setError(null); setPw(p => ({ ...p, next: v })); }} />
            <Secret id={`vault-again-${uid}`} label="Type the New One Again" value={pw.again} onChange={v => { setError(null); setPw(p => ({ ...p, again: v })); }} />
            <div className="flex items-center justify-end gap-2">
              <button type="button" className="text-xs underline mr-auto" style={{ color: "#767676" }} onClick={() => go("forgot")}>Forgot the Current One?</button>
              <button type="button" className="text-xs px-2" style={{ color: "#767676" }} onClick={reset}>Cancel</button>
              <button type="submit" disabled={busy || !pw.current || !pw.next} className={btn} style={{ ...black, opacity: busy || !pw.current || !pw.next ? 0.4 : 1 }}>{busy ? "Changing…" : "Change Vault Password"}</button>
            </div>
          </form>
        )}

        {mode === "confirm-delete" && (
          <div className="flex items-center justify-end gap-2 mt-3">
            <span className="text-xs" style={{ color: "#4a4a4a" }}>Delete {active ? name(active) : "this card"} for good?</span>
            <button type="button" disabled={busy} className={btn} style={{ color: "#b91c1c", background: "rgba(185,28,28,0.12)" }} onClick={remove}>{busy ? "Deleting…" : "Delete Card"}</button>
            <button type="button" className="text-xs px-1" style={{ color: "#767676" }} onClick={reset}>Cancel</button>
          </div>
        )}

        {shown && (
          <div className="mt-3">
            {several && <p className="text-xs font-semibold mb-1" style={{ color: "#4a4a4a" }}>{name({ brand: brandOf(shown.number), last4: shown.number.slice(-4) })}</p>}
            <CopyRow label="Name on Card" value={shown.name} />
            <CopyRow label="Card Number" value={formatNumber(shown.number)} />
            <CopyRow label="Expiry" value={shown.exp} />
            <CopyRow label="Security Code" value={shown.cvc} />
            {/* only a card saved before the zip box was removed can still have one */}
            {shown.zip && <CopyRow label="Billing Zip Code" value={shown.zip} />}
            <div className="flex items-center justify-between pt-2" style={{ borderTop: BORDER }}>
              <span className="text-xs" style={{ color: "#949494" }}>Hides itself in {left}s</span>
              <button type="button" className={btn} style={grey} onClick={() => setShown(null)}>Hide Now</button>
            </div>
          </div>
        )}

        {error && <p className="text-xs mt-2" style={{ color: "#b91c1c" }}>{error}</p>}
        {notice && <p className="text-xs mt-2" style={{ color: "#15803d" }}>{notice}</p>}
        {status.can_reveal && status.recovery === false && mode === "idle" && !code && (
          <p className="text-xs mt-2" style={{ color: "#b45309" }}>No recovery code yet. Without one, a forgotten vault password means the cards are gone for good.</p>
        )}

        {!!status.history?.length && (
          <details className="mt-2">
            <summary className="text-xs cursor-pointer" style={{ color: "#949494" }}>{several ? "Who Has Touched These Cards" : "Who Has Touched This Card"}</summary>
            {HISTORY_GROUPS.map(g => {
              const rows = status.history!.filter(h => g.actions.includes(h.action));
              return (
                <div key={g.title} className="mt-2">
                  <p className="text-xs font-semibold" style={{ color: "#4a4a4a" }}>{g.title}</p>
                  {!rows.length ? <p className="text-xs" style={{ color: "#949494" }}>None</p> : (
                    <ul className="mt-0.5 space-y-0.5">
                      {rows.map((h, i) => (
                        <li key={i} className="text-xs" style={{ color: ACTION_COLOR[h.action] ?? "#4a4a4a" }}>
                          {g.showAction ? `${ACTION[h.action] ?? h.action} by ` : ""}{h.user_name}{!g.showAction && h.action !== g.actions[0] ? ` (${ACTION[h.action] ?? h.action})` : ""} · {when(h.at)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </details>
        )}
      </div>
      <p className="text-xs mt-1.5" style={{ color: "#949494" }}>
        Locked with the vault password. Only an admin who knows it can open a card.
        {status.can_reveal && mode === "idle" && <> <button type="button" className="underline" onClick={() => go("change")}>Change Vault Password</button></>}
        {status.can_reveal && mode === "idle" && !code && typeof status.recovery === "boolean" && <> · <button type="button" className="underline" onClick={() => go("recovery")}>{status.recovery ? "New Recovery Code" : "Make a Recovery Code"}</button></>}
        {status.can_reveal && mode === "idle" && fingerReady && !mine.length && <> · <button type="button" className="underline" onClick={() => go("finger")}>Turn On Fingerprint Unlock</button></>}
        {status.can_reveal && mode === "idle" && !!credentials.length && <> · <button type="button" disabled={busy} className="underline" onClick={fingerOff}>Turn Off Fingerprint Unlock</button></>}
      </p>
    </div>
  );
}
