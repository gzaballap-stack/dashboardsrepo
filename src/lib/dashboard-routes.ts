// URL ↔ nav-state mapping for the dashboard.
//
// The dashboard is one client-rendered page, so before this every view sat on
// `/dashboard` and the address bar never moved. `app/dashboard/[[...slug]]`
// now accepts `/dashboard/<section>/<view>`, which gives every menu item its
// own shareable URL and — because the title is resolved here, on the server —
// its own browser-tab name.
//
// Next streams metadata after the initial UI, so a `<title>` set from the
// client during hydration gets overwritten by the late flush. Resolving the
// title from the URL is what actually stops the tab reverting.

export type DashSection =
  | "clients_dashboard" | "tomsi_media" | "creative_hub" | "clients" | "tools" | "payments" | "settings";

export type DashRoute = {
  section: DashSection;
  /** NAV view id, for the sections that have a sub-nav of views. */
  view?: string;
  /** CLIENTS_NAV id. */
  clientsView?: string;
  /** Creative & Copy Hub page id. */
  hubView?: string;
  /** Payments page id. */
  paymentsView?: string;
};

export const SECTION_SLUGS: Record<DashSection, string> = {
  clients_dashboard: "clients-dashboard",
  tomsi_media:       "tm-dashboard",
  creative_hub:      "creative-hub",
  clients:           "clients",
  tools:             "tools",
  payments:          "payments",
  settings:          "settings",
};

const SECTION_TITLES: Record<DashSection, string> = {
  clients_dashboard: "Clients Dashboard",
  tomsi_media:       "B2B Tracking",
  creative_hub:      "Creative & Copy Hub",
  clients:           "Clients",
  tools:             "Tools",
  payments:          "Profit and Loss",
  settings:          "Users",
};

// view id → { slug, label }. Labels match the sidebar so the tab reads the same
// as the page you're looking at.
export const VIEW_ROUTES: Record<string, { slug: string; label: string; section: DashSection }> = {
  dashboard:            { slug: "dashboard",             label: "Dashboard",             section: "clients_dashboard" },
  campaign_overview:    { slug: "campaign-overview",     label: "Campaign Overview",     section: "clients_dashboard" },
  goals:                { slug: "goal-tracker",          label: "Goal Tracker",          section: "clients_dashboard" },
  leads:                { slug: "new-leads",             label: "New Leads",             section: "clients_dashboard" },
  dials:                { slug: "all-dials",             label: "All Dials",             section: "clients_dashboard" },
  appointments:         { slug: "appointments",          label: "Appointments",          section: "clients_dashboard" },
  speed_to_lead:        { slug: "speed-to-lead",         label: "Speed to Lead",         section: "clients_dashboard" },
  ad_spend:             { slug: "ad-spend",              label: "Ad Spend",              section: "clients_dashboard" },
  heatmap_show:         { slug: "show-rate",             label: "Show Rate",             section: "clients_dashboard" },
  heatmap_pickup:       { slug: "pick-up-rate",          label: "Pick Up Rate",          section: "clients_dashboard" },
  heatmap_leads:        { slug: "heatmap-new-leads",     label: "New Leads",             section: "clients_dashboard" },
  agent_stats:          { slug: "agent-stats",           label: "Agent Stats",           section: "clients_dashboard" },
  agent_scorecards:     { slug: "scorecards",            label: "Scorecards",            section: "clients_dashboard" },
  recordings:           { slug: "call-recordings",       label: "Call Recordings",       section: "clients_dashboard" },
  admin_agents:         { slug: "agent-roster",          label: "Agent Roster",          section: "clients_dashboard" },
  schedule:             { slug: "power-dialer-schedule", label: "Power Dialer Schedule", section: "clients_dashboard" },
  zip_tool:             { slug: "zip-score-engine",      label: "Zip Score Engine",      section: "tools" },
  task_board:           { slug: "task-board",            label: "Task Board",            section: "tools" },
  lift_tracker:         { slug: "health-tracker",        label: "Health Tracker",        section: "tools" },
};

export const CLIENTS_VIEW_ROUTES: Record<string, { slug: string; label: string }> = {
  client_survey: { slug: "new-client-survey", label: "New Client Survey" },
  submitted_surveys: { slug: "submitted-surveys", label: "Submitted Surveys" },
  client_roster: { slug: "client-roster", label: "Client Roster" },
  phone_numbers: { slug: "phone-numbers", label: "Phone Numbers" },
  csm_dashboard: { slug: "csm-dashboard", label: "CSM Dashboard" },
  share_reports: { slug: "share-reports", label: "Share Reports" },
};

// Payments pages. Profit and Loss keeps the bare /dashboard/payments address it
// has always had.
export const PAYMENTS_VIEW_ROUTES: Record<string, { slug: string; label: string }> = {
  profit_loss:    { slug: "profit-and-loss", label: "Profit and Loss" },
  client_billing: { slug: "client-billing",  label: "Client Billing" },
};

// Creative & Copy Hub pages. The two halves are separate libraries: B2B is
// Tomsi Media's own ads, B2C is the clients'.
export const HUB_VIEW_ROUTES: Record<string, { slug: string; label: string }> = {
  b2b_library:     { slug: "b2b-library",              label: "B2B Library" },
  b2b_copy:        { slug: "b2b-copy",                 label: "B2B Copy" },
  b2b_timeline:    { slug: "b2b-timeline",             label: "B2B Timeline" },
  b2b_leaderboard: { slug: "b2b-creative-leaderboard", label: "B2B Creative Leaderboard" },
  b2c_library:     { slug: "b2c-library",              label: "B2C Library" },
  b2c_copy:        { slug: "b2c-copy",                 label: "B2C Copy" },
  b2c_timeline:    { slug: "b2c-timeline",             label: "B2C Timeline" },
  b2c_leaderboard: { slug: "b2c-creative-leaderboard", label: "B2C Creative Leaderboard" },
};

/** `/dashboard/<section>/<view>` for a nav position. */
export function pathForRoute(r: DashRoute): string {
  const section = SECTION_SLUGS[r.section] ?? SECTION_SLUGS.clients_dashboard;
  if (r.section === "clients" && r.clientsView && CLIENTS_VIEW_ROUTES[r.clientsView]) {
    return `/dashboard/${section}/${CLIENTS_VIEW_ROUTES[r.clientsView].slug}`;
  }
  if (r.section === "creative_hub" && r.hubView && HUB_VIEW_ROUTES[r.hubView]) {
    return `/dashboard/${section}/${HUB_VIEW_ROUTES[r.hubView].slug}`;
  }
  if (r.section === "payments" && r.paymentsView && r.paymentsView !== "profit_loss" && PAYMENTS_VIEW_ROUTES[r.paymentsView]) {
    return `/dashboard/${section}/${PAYMENTS_VIEW_ROUTES[r.paymentsView].slug}`;
  }
  if ((r.section === "clients_dashboard" || r.section === "tools") && r.view && VIEW_ROUTES[r.view]) {
    return `/dashboard/${section}/${VIEW_ROUTES[r.view].slug}`;
  }
  return `/dashboard/${section}`;
}

/** Inverse of pathForRoute. Unknown slugs fall back to the default landing view. */
export function routeForSlug(slug: string[] | undefined): DashRoute | null {
  if (!slug?.length) return null;
  const [sectionSlug, viewSlug] = slug;

  const section = (Object.keys(SECTION_SLUGS) as DashSection[])
    .find(s => SECTION_SLUGS[s] === sectionSlug);
  if (!section) return null;

  if (section === "clients") {
    // The old Onboarding board's address (removed 2026-11-20) opens the survey.
    const cv = viewSlug === "onboarding" ? "client_survey" : Object.keys(CLIENTS_VIEW_ROUTES).find(k => CLIENTS_VIEW_ROUTES[k].slug === viewSlug);
    return { section, clientsView: cv ?? "client_roster" };
  }
  if (section === "creative_hub") {
    const hv = Object.keys(HUB_VIEW_ROUTES).find(k => HUB_VIEW_ROUTES[k].slug === viewSlug);
    return { section, hubView: hv ?? "b2b_library" };
  }
  if (section === "payments") {
    const pv = Object.keys(PAYMENTS_VIEW_ROUTES).find(k => PAYMENTS_VIEW_ROUTES[k].slug === viewSlug);
    return { section, paymentsView: pv ?? "profit_loss" };
  }
  // The Creative Leaderboard used to live in the Clients Dashboard; old links follow it.
  if (section === "clients_dashboard" && viewSlug === "creative-leaderboard") {
    return { section: "creative_hub", hubView: "b2c_leaderboard" };
  }
  // Profit and Loss moved from Tools to Payments; old links follow it.
  if (section === "tools" && viewSlug === "profit-and-loss") return { section: "payments", paymentsView: "profit_loss" };
  if (section === "clients_dashboard" || section === "tools") {
    const v = Object.keys(VIEW_ROUTES).find(k => VIEW_ROUTES[k].slug === viewSlug && VIEW_ROUTES[k].section === section);
    if (v) return { section, view: v };
    return { section, view: section === "tools" ? "zip_tool" : "dashboard" };
  }
  return { section };
}

/** Browser-tab name for a URL. */
export function titleForSlug(slug: string[] | undefined): string {
  const r = routeForSlug(slug);
  if (!r) return "Dashboard";
  if (r.section === "clients" && r.clientsView) return CLIENTS_VIEW_ROUTES[r.clientsView]?.label ?? "Clients";
  if (r.hubView && HUB_VIEW_ROUTES[r.hubView]) return HUB_VIEW_ROUTES[r.hubView].label;
  if (r.section === "payments" && r.paymentsView && PAYMENTS_VIEW_ROUTES[r.paymentsView]) return PAYMENTS_VIEW_ROUTES[r.paymentsView].label;
  if (r.view && VIEW_ROUTES[r.view]) return VIEW_ROUTES[r.view].label;
  return SECTION_TITLES[r.section];
}
