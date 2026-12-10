"use client";

import { useCallback, useEffect, useState } from "react";
import { displayName } from "@/lib/display-name";
import { prettyNumber, rate, type PhoneClientView, type PhoneNumberView, type PhoneNumbersData } from "@/lib/phone-health";

/* ────────────────────────────────────────────────────────────────────────────
   Phone Numbers (Clients menu)

   Every client's number(s) and whether people still answer them. A number that
   has dropped under the pickup KPI is burned and due for cycling
   (PHONE-NUMBER-CYCLING.md). Nothing is typed in: the numbers and the calls
   come from GoHighLevel (lib/phone-numbers.ts); the rules are in
   lib/phone-health.ts.

   A Facebook Ads client keeps two numbers — the one in use and the previous
   one, kept so leads it already texted can still reply. An SMS-only client has
   one. Only the number in use is judged.
   ──────────────────────────────────────────────────────────────────────────── */

const CARD = "#ffffff";
const BORDER = "1px solid rgba(0,0,0,0.07)";
const SHADOW = "0 1px 2px rgba(0,0,0,0.03), 0 10px 28px -12px rgba(0,0,0,0.10)";
const INK = "#111111";
const MUTED = "#767676";
const FAINT = "#a8a8a8";
const GOOD = "#1a7f4b";
const BAD = "#b42318";
const WARN = "#8a6d1f";

const SERVICE: Record<string, string> = { facebook_ads: "FB Ads", sms: "SMS", both: "FB Ads + SMS" };
const pct = (v: number | null) => (v === null ? "—" : `${v.toFixed(1)}%`);
const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—");
const ago = (days: number | null) => (days === null ? "" : days === 0 ? "today" : days === 1 ? "1 day" : `${days} days`);
const when = (iso: string | null) => {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  return mins < 1 ? "just now" : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : day(iso);
};

const STATE = {
  below:    { label: "Rotate", color: BAD, bg: "rgba(180,35,24,0.10)" },
  healthy:  { label: "Healthy", color: GOOD, bg: "rgba(26,127,75,0.10)" },
  unknown:  { label: "Too Few Calls", color: MUTED, bg: "rgba(0,0,0,0.06)" },
  previous: { label: "Previous", color: MUTED, bg: "rgba(0,0,0,0.06)" },
} as const;

function Pill({ text, color, bg, title }: { text: string; color: string; bg: string; title?: string }) {
  return <span title={title} style={{ display: "inline-block", padding: "2px 9px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, color, background: bg, whiteSpace: "nowrap" }}>{text}</span>;
}

function Tile({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div style={{ background: CARD, border: BORDER, boxShadow: SHADOW, borderRadius: 16, padding: "14px 16px", minWidth: 0 }}>
      <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: FAINT }}>{label}</p>
      <p style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-0.02em", color: color ?? INK, marginTop: 4, fontVariantNumeric: "tabular-nums" }}>{value}</p>
      {sub && <p style={{ fontSize: 12, color: MUTED, marginTop: 2 }}>{sub}</p>}
    </div>
  );
}

// The last 14 days, one bar a day: how tall = the day's pickup rate, red when
// it was under the KPI. A day with under 5 calls is drawn faint — too few to read.
function Trend({ n, kpi }: { n: PhoneNumberView; kpi: number }) {
  const byDay = new Map(n.stats.daily.map(d => [d.d, d]));
  const days: { key: string; dials: number; pickups: number }[] = [];
  const today = new Date();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const hit = byDay.get(key);
    days.push({ key, dials: hit?.dials ?? 0, pickups: hit?.pickups ?? 0 });
  }
  const top = Math.max(kpi * 2.5, 30);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 28 }} aria-label="Pickup rate, last 14 days">
      {days.map(d => {
        const r = rate(d.pickups, d.dials);
        const thin = d.dials < 5;
        const h = r === null ? 2 : Math.max(2, Math.min(28, (r / top) * 28));
        return (
          <span key={d.key} title={`${d.key}: ${d.dials ? `${d.pickups} of ${d.dials} picked up (${pct(r)})` : "no calls"}`}
            style={{ width: 5, height: h, borderRadius: 2, background: r === null ? "rgba(0,0,0,0.10)" : r < kpi ? BAD : GOOD, opacity: r === null ? 1 : thin ? 0.3 : 0.85 }} />
        );
      })}
    </div>
  );
}

function NumberRow({ n, kpi, minDials }: { n: PhoneNumberView; kpi: number; minDials: number }) {
  const h = n.health;
  const st = STATE[h.state];
  const judged = h.state === "below" || h.state === "healthy";
  const thirty = rate(n.stats.pickups_30d, n.stats.dials_30d);
  const cell: React.CSSProperties = { minWidth: 0 };
  const label: React.CSSProperties = { fontSize: 10.5, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase", color: FAINT };
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(170px,1.5fr) minmax(110px,1fr) minmax(130px,1.1fr) minmax(110px,1fr) 100px minmax(110px,auto)", gap: 14, alignItems: "center", padding: "12px 0", borderTop: "1px solid rgba(0,0,0,0.06)", opacity: n.role === "previous" ? 0.72 : 1 }}>
      <div style={cell}>
        <p style={{ fontSize: 14.5, fontWeight: 700, color: INK, fontVariantNumeric: "tabular-nums" }}>{prettyNumber(n.number)}</p>
        <p style={{ fontSize: 12, color: MUTED, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={n.friendly_name}>
          {n.role === "current" ? "In use" : "Previous — kept for replies"}{n.friendly_name ? ` · ${n.friendly_name}` : ""}
        </p>
      </div>
      <div style={cell}>
        <p style={label}>Since</p>
        <p style={{ fontSize: 13, color: INK, marginTop: 2 }}>{day(n.added_at)}</p>
        <p style={{ fontSize: 12, color: MUTED }}>{ago(n.age_days)}</p>
      </div>
      <div style={cell}>
        <p style={label}>{n.role === "previous" ? "Pickup rate · 30 days" : judged ? `Pickup rate · last ${h.window === "7d" ? "7" : "30"} days` : "Pickup rate"}</p>
        <p style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.02em", marginTop: 1, fontVariantNumeric: "tabular-nums", color: h.state === "below" ? BAD : h.state === "healthy" ? GOOD : MUTED }}>{pct(h.rate)}</p>
        <p style={{ fontSize: 12, color: MUTED }}>{h.dials ? `${h.pickups} of ${h.dials} calls` : "no calls yet"}</p>
      </div>
      <div style={cell}>
        <p style={label}>30 days</p>
        <p style={{ fontSize: 13, color: INK, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>{pct(thirty)}</p>
        <p style={{ fontSize: 12, color: MUTED }}>{n.stats.dials_30d} calls · {n.stats.inbound_30d} in</p>
      </div>
      <div style={cell}><Trend n={n} kpi={kpi} /></div>
      <div style={{ ...cell, textAlign: "right" }}>
        <Pill text={st.label} color={st.color} bg={st.bg}
          title={h.state === "below" ? `Under the ${kpi}% KPI — time to cycle this number`
            : h.state === "healthy" ? `At or above the ${kpi}% KPI`
            : h.state === "unknown" ? `Fewer than ${minDials} calls in the last 30 days — too few to judge`
            : "Nothing dials from this number any more"} />
      </div>
    </div>
  );
}

function ClientCard({ c, kpi, minDials }: { c: PhoneClientView; kpi: number; minDials: number }) {
  const count = c.numbers.length;
  const countNote = count < c.expected ? `${count} number — the second one comes with its first rotation`
    : count > c.expected ? `${count} numbers — ${c.expected} expected` : null;
  return (
    <div style={{ background: CARD, border: BORDER, boxShadow: SHADOW, borderRadius: 16, padding: "14px 18px 6px", borderLeft: c.needs_rotation ? `4px solid ${BAD}` : BORDER }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", paddingBottom: 10 }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: INK, letterSpacing: "-0.01em" }}>{displayName(c.client_name)}</h3>
        {c.service && <Pill text={SERVICE[c.service] ?? c.service} color={MUTED} bg="rgba(0,0,0,0.06)" />}
        {!c.live && <Pill text="Offline" color={MUTED} bg="rgba(0,0,0,0.06)" />}
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 12.5, color: MUTED }}>
          {c.last_rotated_at ? `Last rotated ${day(c.last_rotated_at)}` : "No rotation on record"}
          {c.retired.length > 0 ? ` · ${c.retired.length} retired` : ""}
        </span>
      </div>
      {c.numbers.map(n => <NumberRow key={n.number} n={n} kpi={kpi} minDials={minDials} />)}
      {countNote && <p style={{ fontSize: 12, color: count > c.expected ? WARN : FAINT, padding: "8px 0 10px", borderTop: "1px solid rgba(0,0,0,0.06)" }}>{countNote}</p>}
    </div>
  );
}

export default function PhoneNumbers() {
  const [data, setData] = useState<PhoneNumbersData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [kpiDraft, setKpiDraft] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/phone-numbers", { cache: "no-store" }).then(r => r.json())
      .then((d: PhoneNumbersData) => { setData(d); setError(d.ready ? null : d.error ?? "Could not load the phone numbers"); })
      .catch(() => setError("Could not load the phone numbers"));
  }, []);
  useEffect(() => { load(); }, [load]);

  const post = async (body: Record<string, unknown>) => {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/phone-numbers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(json.error ?? "Something went wrong");
      else setData(json as PhoneNumbersData);
    } catch { setError("Could not reach the server"); }
    setBusy(false);
  };

  if (!data) return <p style={{ fontSize: 13, color: MUTED }}>{error ?? "Loading the phone numbers…"}</p>;
  if (!data.ready) return <p style={{ fontSize: 13, color: BAD }}>{data.error ?? error}</p>;

  const t = data.totals;
  const fleet = rate(t.pickups_7d, t.dials_7d);
  const saveKpi = () => {
    const v = Number((kpiDraft ?? "").replace("%", "").trim());
    if (!Number.isFinite(v) || v <= 0 || v > 100) { setError("The KPI is a percentage between 1 and 100"); return; }
    setKpiDraft(null);
    if (v !== data.kpi) post({ action: "kpi", value: v });
  };

  return (
    <div className="max-w-7xl" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 12, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <h2 style={{ fontSize: 22, fontWeight: 700, color: INK, letterSpacing: "-0.02em" }}>Phone Numbers</h2>
          <p style={{ fontSize: 13, color: MUTED, marginTop: 3 }}>
            {`A pickup is a call that lasted ${data.pickup_seconds} seconds or more. A number in use that falls under the KPI is due for rotating.`}
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12.5, color: MUTED }}>Pickup KPI</span>
          {data.can_edit ? (
            <input value={kpiDraft ?? `${data.kpi}%`} onChange={e => setKpiDraft(e.target.value)} onBlur={() => kpiDraft !== null && saveKpi()}
              onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setKpiDraft(null); }}
              disabled={busy} inputMode="decimal" aria-label="Pickup rate KPI, percent"
              style={{ width: 70, border: "1px solid rgba(0,0,0,0.14)", borderRadius: 8, padding: "6px 8px", fontSize: 13, fontWeight: 600, color: INK, background: "#fff", textAlign: "center" }} />
          ) : <span style={{ fontSize: 13, fontWeight: 700, color: INK }}>{data.kpi}%</span>}
        </div>
        <button onClick={() => post({ action: "refresh" })} disabled={busy || !data.connected}
          title={data.connected ? "Read the numbers and calls from GoHighLevel again" : "GoHighLevel is not connected here"}
          style={{ padding: "8px 14px", borderRadius: 10, fontSize: 13, fontWeight: 600, background: "#000000", color: "#ffffff", opacity: busy || !data.connected ? 0.4 : 1 }}>
          {busy ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      <p style={{ fontSize: 12, color: FAINT, marginTop: -8 }}>
        {`From GoHighLevel · updated ${when(data.synced_at)}`}{data.sync_error ? ` · last refresh failed: ${data.sync_error}` : ""}
      </p>
      {error && <p style={{ fontSize: 13, color: BAD }}>{error}</p>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
        <Tile label="Need Rotating" value={String(t.below)} color={t.below ? BAD : INK} sub={`under ${data.kpi}%`} />
        <Tile label="Healthy" value={String(t.healthy)} color={GOOD} />
        <Tile label="Too Few Calls" value={String(t.unknown)} sub={`under ${data.min_dials} calls`} />
        <Tile label="Numbers in Use" value={String(t.in_use)} sub={`${data.clients.reduce((s, c) => s + c.numbers.length, 0) + data.unlinked.length} in the phone system`} />
        <Tile label="Pickup Rate · 7 Days" value={pct(fleet)} sub={`${t.pickups_7d} of ${t.dials_7d} calls`} color={fleet !== null && fleet < data.kpi ? BAD : INK} />
      </div>

      {data.clients.length === 0 && <p style={{ fontSize: 13, color: MUTED }}>No numbers yet — press Refresh to read them from GoHighLevel.</p>}
      {data.clients.map(c => <ClientCard key={c.client_id ?? c.client_name} c={c} kpi={data.kpi} minDials={data.min_dials} />)}

      {data.missing.length > 0 && (
        <div style={{ background: CARD, border: BORDER, borderRadius: 16, padding: "14px 18px" }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: INK }}>Live Clients With No Number Found</h3>
          <p style={{ fontSize: 12.5, color: MUTED, marginTop: 3 }}>No number in the phone system is named after them.</p>
          <p style={{ fontSize: 13, color: INK, marginTop: 8 }}>{data.missing.map(m => `${displayName(m.client_name)}${m.service ? ` (${SERVICE[m.service] ?? m.service})` : ""}`).join(" · ")}</p>
        </div>
      )}

      {data.unlinked.length > 0 && (
        <div style={{ background: CARD, border: BORDER, borderRadius: 16, padding: "14px 18px 6px" }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: INK }}>Numbers Not Tied to a Roster Client</h3>
          <p style={{ fontSize: 12.5, color: MUTED, marginTop: 3, paddingBottom: 10 }}>In the phone system and paid for each month, but no client on the roster has that name.</p>
          {data.unlinked.map(n => <NumberRow key={n.number} n={n} kpi={data.kpi} minDials={data.min_dials} />)}
        </div>
      )}
    </div>
  );
}
