"use client";

import StatSourceModal from "@/components/StatSourceModal";
import type { StatNumbers } from "@/lib/b2b-stat-sources";
import { useEffect, useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase-browser";
import { useRouter } from "next/navigation";
import RawDataTable from "./RawDataTable";
import HeatMap from "./HeatMap";
import AgentStats from "./AgentStats";
import AgentAdmin from "./AgentAdmin";
import RecordingBrowser from "./RecordingBrowser";
import GoalTracker from "./GoalTracker";
import AgentScorecards from "./AgentScorecards";
import AlertBanner, { type Alert } from "./AlertBanner";
import NotificationBell from "./NotificationBell";
import SetterSchedule from "./SetterSchedule";
import ClientRoster from "./ClientRoster";
import PhoneNumbers from "./PhoneNumbers";
import { NewClientSurveyPage, SubmittedSurveysPage } from "./ClientSurvey";
import UserManager from "./UserManager";
import ZipTool from "./ZipTool";
import BrandBackground from "./BrandBackground";
import TaskBoard from "./TaskBoard";
import HealthTracker from "./HealthTracker";
import ProfitLoss from "./ProfitLoss";
import ClientBilling from "./ClientBilling";
import SalesTracker from "./SalesTracker";
import Funnels from "./Funnels";
import SmsPayout from "./SmsPayout";
import { hasFeature, hasExplicitFeature, type FeatureId } from "@/lib/feature-access";
import { pathForRoute, routeForSlug, type DashRoute } from "@/lib/dashboard-routes";
import CampaignOverview from "./CampaignOverview";
import WeeklyBreakdown from "./WeeklyBreakdown";
import ReportShare from "./ReportShare";
import DateRangePicker, { fmtRange } from "./DateRangePicker";
import CreativeLeaderboard from "./CreativeLeaderboard";
import CSMDashboard from "./CSMDashboard";
import CreativeHub from "./CreativeHub";
import CopyHub from "./CopyHub";
import { displayName } from "@/lib/display-name";

type Client = { id: string; name: string; is_live?: boolean; is_internal?: boolean; service?: 'facebook_ads' | 'sms' | 'both' | null };
type Channel = 'ads' | 'sms';

type Metrics = {
  new_leads: number;
  booked_appointments: number;
  appt_booking_rate: number;
  appts_to_take_place: number;
  shows: number;
  no_shows: number;
  show_pct: number;
  ad_spend: number;
  cpl: number;
  cp_appt: number;
  cps: number;
  outbound_dials: number;
  dials_per_lead: number;
  pickups: number;
  pickup_pct: number;
  conversations: number;
  conversation_pct: number;
  callbacks: number;
  cb_pct: number;
  speed_to_lead_min: number;
  closes: number;
  total_revenue: number;
  avg_project_revenue: number;
  cost_per_close: number;
  close_rate: number;
  roi: number;
  total_booked_appointments?: number;
  total_appt_booking_rate?: number;
  total_appts_to_take_place?: number;
  total_cp_appt?: number;
  spam_leads?: number;
  spam_appointments?: number;
  sms_sent?: number;
  sms_cost?: number;
  sms_cost_per_message?: number;
};

type Cohort = { booked: number; show_rate: number; close_rate: number };
type B2bKpis = {
  leads?: number;
  no_closes?: number; follow_ups?: number;
  cash_collected: number; self_booked: number; team_booked: number;
  booking_leads: number; non_booking_leads: number;
  landing_visits: number; calendar_visits: number; bookings: number;
  lead_page_conversion: number; lead_booking_rate_funnel: number; landing_to_booking: number;
  landing_to_calendar?: number; calendar_to_booking?: number;
  precall_views: number; precall_view_rate: number; precall_25_rate: number; precall_50_rate: number; precall_75_rate: number; precall_100_rate: number;
  vsl_views: number; vsl_view_rate: number; vsl_25_rate: number; vsl_50_rate: number; vsl_75_rate: number; vsl_100_rate: number;
  correlation?: { precall_watched: Cohort; precall_not: Cohort; vsl_watched: Cohort; vsl_not: Cohort;
    precall_depth: { d25: Cohort; d50: Cohort; d75: Cohort; d100: Cohort };
    vsl_depth: { d25: Cohort; d50: Cohort; d75: Cohort; d100: Cohort }; };
};

type Preset = "this_month" | "last_month" | "last_30" | "last_7" | "week_before" | "all_time" | "custom";

type View =
  | "dashboard"
  | "campaign_overview"
  | "creative_leaderboard"
  | "leads"
  | "dials"
  | "appointments"
  | "speed_to_lead"
  | "ad_spend"
  | "heatmap_show"
  | "heatmap_pickup"
  | "heatmap_leads"
  | "agent_stats"
  | "agent_scorecards"
  | "recordings"
  | "goals"
  | "admin_agents"
  | "admin_clients"
  | "admin_share"
  | "admin_users"
  | "schedule"
  | "zip_tool"
  | "task_board"
  | "lift_tracker"
  | "sales_tracker"
  | "funnels"
  | "b2b_tracking";

// B2B view type alias — rendered under Tomsi Media section
type TomsiView =
  | "b2b_tracking" | "dashboard" | "sms_dashboard" | "campaign_overview" | "goals" | "sales_tracker" | "funnels"
  | "leads" | "dials" | "appointments" | "speed_to_lead"
  | "heatmap_show" | "heatmap_pickup" | "heatmap_leads";

// The Tomsi Media section reuses the client dashboard views, locked to the
// internal "Tomsi Media" client. Every id except b2b_tracking is also a View;
// sms_dashboard is the same dashboard page on the SMS channel (tomsiChannel).
const TOMSI_NAV: { group: string; items: { id: TomsiView; label: string; icon: string }[] }[] = [
  { group: "Overview", items: [
    { id: "dashboard",            label: "Ads Dashboard",        icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" },
    { id: "sms_dashboard",        label: "SMS Dashboard",        icon: "M21 12a8 8 0 0 1-8 8H8l-4 3v-6.5A8 8 0 1 1 21 12z" },
    { id: "goals",                label: "Goal Tracker",         icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
  ]},
  { group: "Sales", items: [
    { id: "sales_tracker",        label: "Sales Tracker",        icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" },
  ]},
  { group: "Funnel", items: [
    { id: "funnels",              label: "Funnels",              icon: "M3 4h18l-7 8v6l-4 2v-8L3 4z" },
  ]},
  { group: "Raw Data", items: [
    { id: "leads",         label: "New Leads",     icon: "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" },
    { id: "dials",         label: "All Dials",     icon: "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" },
    { id: "appointments",  label: "Demos",         icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" },
    { id: "speed_to_lead", label: "Speed to Lead", icon: "M13 10V3L4 14h7v7l9-11h-7z" },
  ]},
  { group: "Heat Maps", items: [
    { id: "heatmap_show",   label: "Show Rate",    icon: "M4 6h16M4 10h16M4 14h16M4 18h16" },
    { id: "heatmap_pickup", label: "Pick Up Rate", icon: "M4 6h16M4 10h16M4 14h16M4 18h16" },
    { id: "heatmap_leads",  label: "New Leads",    icon: "M4 6h16M4 10h16M4 14h16M4 18h16" },
  ]},
];
const TOMSI_LABEL: Record<TomsiView, string> = Object.fromEntries(TOMSI_NAV.flatMap(g => g.items.map(i => [i.id, i.label]))) as Record<TomsiView, string>;

const PRESET_LABELS: Record<Preset, string> = {
  this_month: "This Month",
  last_month: "Last Month",
  last_30: "Last 30 Days",
  last_7: "Last 7 Days",
  week_before: "Week Before",
  all_time: "All Time",
  custom: "Custom Range",
};

const NAV: { view: View; label: string; group?: string }[] = [
  { view: "dashboard",      label: "B2C Dashboard", group: "Overview"  },
  { view: "campaign_overview", label: "Campaign Overview", group: "Overview" },
  { view: "leads",          label: "New Leads",      group: "Raw Data"  },
  { view: "dials",          label: "All Dials",      group: "Raw Data"  },
  { view: "appointments",   label: "Appointments",   group: "Raw Data"  },
  { view: "speed_to_lead",  label: "Speed to Lead",  group: "Raw Data"  },
  { view: "ad_spend",       label: "Ad Spend",       group: "Raw Data"  },
  { view: "heatmap_show",   label: "Show Rate",      group: "Heat Maps"   },
  { view: "heatmap_pickup", label: "Pick Up Rate",   group: "Heat Maps"   },
  { view: "heatmap_leads",  label: "New Leads",      group: "Heat Maps"   },
  { view: "agent_stats",      label: "Agent Stats",      group: "Agent Stats" },
  { view: "agent_scorecards", label: "Scorecards",        group: "Agent Stats" },
  { view: "recordings",       label: "Call Recordings",   group: "Agent Stats" },
  { view: "goals",            label: "Goal Tracker",      group: "Overview"    },
  { view: "admin_agents",     label: "Agent Roster",      group: "Admin"       },
  { view: "schedule",         label: "Power Dialer Schedule", group: "Admin"    },
  { view: "zip_tool",         label: "Zip Score Engine",  group: "Tools"       },
  { view: "task_board",       label: "Task Board",        group: "Tools"       },
  { view: "lift_tracker",     label: "Health Tracker",    group: "Tools"       },
];

const SETTINGS_ICON = "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z";

const NAV_ICONS: Record<View, string> = {
  dashboard:     "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
  campaign_overview: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
  creative_leaderboard: "M7 21h10M12 3v18M5 7l7-4 7 4M5 7v6a7 7 0 0014 0V7M5 7l7 4 7-4",
  b2b_tracking:      "M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
  leads:         "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
  dials:         "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z",
  appointments:  "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  speed_to_lead: "M13 10V3L4 14h7v7l9-11h-7z",
  ad_spend:      "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  heatmap_show:  "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
  heatmap_pickup:"M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
  heatmap_leads: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
  agent_stats:   "M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z",
  admin_agents:     "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z",
  admin_clients:    "M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4",
  admin_share:      "M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z",
  admin_users:      "M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z",
  schedule:         "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z",
  agent_scorecards: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4",
  recordings:       "M15.536 8.464a5 5 0 010 7.072M12 18.364a9 9 0 010-12.728M8.464 15.536a5 5 0 010-7.072",
  goals:            "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z",
  task_board:       "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-6 0h.01M12 16h3m-6 0h.01",
  zip_tool:         "M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z M15 11a3 3 0 11-6 0 3 3 0 016 0z",
  lift_tracker:     "M6.5 6.5v11M17.5 6.5v11M3.5 9.5v5M20.5 9.5v5M6.5 12h11",
  sales_tracker:    "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4",  funnels:          "M3 4h18l-7 8v6l-4 2v-8L3 4z",
};

function getDateRange(p: Preset): { start: string; end: string } {
  const now = new Date();
  const today = now.toISOString().split("T")[0];
  if (p === "this_month") return {
    start: new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split("T")[0], end: today,
  };
  if (p === "last_month") return {
    start: new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split("T")[0],
    end: new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split("T")[0],
  };
  if (p === "last_30") return { start: new Date(now.getTime() - 30 * 86400000).toISOString().split("T")[0], end: today };
  if (p === "last_7")  return { start: new Date(now.getTime() - 7 * 86400000).toISOString().split("T")[0], end: today };
  if (p === "week_before") return {
    start: new Date(now.getTime() - 14 * 86400000).toISOString().split("T")[0],
    end:   new Date(now.getTime() - 7 * 86400000).toISOString().split("T")[0],
  };
  return { start: "", end: "" };
}

function KpiCard({ label, value, accent = false, note, onStat }: {
  label: string; value: string; accent?: boolean;
  // Optional KPI flag under the value. Only the B2B funnel tiles pass it.
  note?: { text: string; color: string };
  // B2B dashboard only: clicking the tile opens "where this number comes from".
  onStat?: (label: string, value: string) => void;
}) {
  return (
    <div className={`relative overflow-hidden rounded-2xl p-5 flex flex-col gap-2 group transition-all duration-200 hover:translate-y-[-1px]${onStat ? " cursor-pointer" : ""}`}
      {...(onStat ? {
        role: "button", tabIndex: 0, title: "See where this number comes from",
        onClick: () => onStat(label, value),
        onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onStat(label, value); } },
      } : {})}
      style={{ background: "linear-gradient(135deg, #ffffff 0%, #f7f7f7 100%)", border: "1px solid rgba(0,0,0,0.07)", boxShadow: "0 1px 2px rgba(0,0,0,0.03), 0 10px 28px -12px rgba(0,0,0,0.10)" }}>
      <div className="absolute top-0 left-0 w-1 h-full rounded-l-xl" style={{ background: accent ? "#000000" : "#000000" }} />
      <span className="text-xs font-medium tracking-wide pl-3" style={{ color: "#6b6b6b" }}>{label}</span>
      <span className="text-3xl font-bold pl-3" style={{ color: "#000000" }}>{value}</span>
      {note && <span className="text-[11px] font-semibold pl-3" style={{ color: note.color }}>{note.text}</span>}
    </div>
  );
}

// Channel switch: a segmented control on a soft track, the active option lifted
// on a white card so it reads as the selected tab. Clients dashboard and B2B
// Dashboard share it; only the ads label differs.
function ChannelToggle({ value, onChange, adsLabel }: { value: Channel; onChange: (c: Channel) => void; adsLabel: string }) {
  return (
    <div className="flex items-center gap-0.5 rounded-lg p-1 flex-shrink-0"
      style={{ background: "rgba(0,0,0,0.055)", border: "1px solid rgba(0,0,0,0.06)" }}>
      {([["ads", adsLabel], ["sms", "SMS"]] as [Channel, string][]).map(([id, label]) => {
        const active = value === id;
        return (
          <button key={id} onClick={() => onChange(id)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all whitespace-nowrap"
            style={active
              ? { background: "#ffffff", color: "#000000", boxShadow: "0 1px 2px rgba(0,0,0,0.08), 0 1px 6px rgba(0,0,0,0.06)" }
              : { background: "transparent", color: "#6b6b6b" }}
            onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#000000"; }}
            onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#6b6b6b"; }}
          >
            {id === "ads" ? (
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M13.5 22v-8.2h2.8l.4-3.2h-3.2V8.5c0-.9.3-1.6 1.6-1.6h1.7V4.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.4v3.2h2.8V22h3.3z" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12a8 8 0 0 1-8 8H8l-4 3v-6.5A8 8 0 1 1 21 12z" />
              </svg>
            )}
            {label}
          </button>
        );
      })}
    </div>
  );
}

function Select({ value, onChange, children, className = "" }: {
  value: string | number;
  onChange: (v: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className={`px-3 md:px-4 py-2 rounded-lg text-sm font-medium outline-none cursor-pointer transition-colors max-w-[45vw] md:max-w-none ${className}`}
      style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.162)", color: "#111111" }}
    >
      {children}
    </select>
  );
}

type ClientWithToken = Client & { share_token?: string };

function ShareReports({ clients }: { clients: Client[] }) {
  const [enriched, setEnriched] = useState<ClientWithToken[]>([]);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/clients")
      .then(r => r.json())
      .then(d => setEnriched(d.clients ?? []));
  }, []);

  function getUrl(token: string) {
    return `${window.location.origin}/report/${token}`;
  }

  function handleCopy(token: string) {
    navigator.clipboard.writeText(getUrl(token));
    setCopied(token);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-semibold" style={{ color: "#111111" }}>Share Reports</h2>
        <p className="text-sm mt-0.5" style={{ color: "#767676" }}>
          Each client has a unique read-only report link — no login required
        </p>
      </div>
      <div className="space-y-3">
        {(enriched.length ? enriched : clients).map((c: ClientWithToken) => (
          <div key={c.id} className="rounded-2xl px-5 py-4 flex items-center justify-between gap-4"
            style={{ background: "#fafafa", border: "1px solid rgba(0,0,0,0.06)", boxShadow: "0 1px 2px rgba(0,0,0,0.03), 0 10px 28px -12px rgba(0,0,0,0.10)" }}>
            <div>
              <p className="text-sm font-medium" style={{ color: "#111111" }}>{displayName(c.name)}</p>
              {c.share_token && (
                <p className="text-xs mt-0.5 font-mono truncate max-w-xs" style={{ color: "#949494" }}>
                  {getUrl(c.share_token)}
                </p>
              )}
            </div>
            {c.share_token && (
              <button onClick={() => handleCopy(c.share_token!)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold flex-shrink-0 transition-colors"
                style={copied === c.share_token
                  ? { background: "rgba(52,211,153,0.15)", color: "#333333" }
                  : { background: "rgba(0,0,0,0.072)", color: "#000000" }}>
                {copied === c.share_token ? "✓ Copied!" : "Copy Link"}
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Sections with a single page — tapping these opens it straight away (and
// shows the page in the sub-menu), since there is nothing to choose between.
const SECTION_IS_LEAF = new Set<string>(["payments"]);
const PROFIT_LOSS_ICON = "M3 17l6-6 4 4 8-8M15 7h6v6";

type PaymentsView = "profit_loss" | "client_billing";
const PAYMENTS_NAV: { id: PaymentsView; label: string; icon: string }[] = [
  { id: "profit_loss",    label: "Profit and Loss", icon: PROFIT_LOSS_ICON },
  { id: "client_billing", label: "Client Billing",  icon: "M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" },
];

const CLIENTS_NAV: { id: ClientsView; label: string; icon: string }[] = [
  { id: "client_survey", label: "New Client Survey", icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 12h6M9 16h4" },
  { id: "submitted_surveys", label: "Submitted Surveys", icon: "M9 12l2 2 4-4M7 3h10a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2z" },
  { id: "client_roster", label: "Client Roster", icon: NAV_ICONS.admin_clients },
  { id: "phone_numbers", label: "Phone Numbers", icon: "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" },
  { id: "csm_dashboard", label: "CSM Dashboard", icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" },
  { id: "share_reports", label: "Share Reports", icon: NAV_ICONS.admin_share },
];

type TopSection = "clients_dashboard" | "tomsi_media" | "creative_hub" | "clients" | "tools" | "payments" | "settings";
type ClientsView = "client_survey" | "submitted_surveys" | "client_roster" | "phone_numbers" | "csm_dashboard" | "share_reports";
// Both survey pages sit behind the old Onboarding permission (its id is in every account's allowed_views).
const clientsFeature = (id: ClientsView): string => (id === "client_survey" || id === "submitted_surveys" ? "onboarding" : id);

const TOP_SECTIONS: { id: TopSection; label: string; icon: string; badge?: string }[] = [
  {
    id: "clients_dashboard", label: "Clients Dashboard",
    icon: "M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6",
  },
  {
    id: "tomsi_media", label: "TM Dashboard",
    icon: "M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z",
  },
  {
    id: "creative_hub", label: "Creative & Copy Hub",
    icon: "M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z",
  },
  {
    id: "clients", label: "Clients",
    icon: "M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z",
  },
  {
    id: "tools", label: "Tools",
    icon: "M11.42 15.17L17.25 21A2.652 2.652 0 0021 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 11-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 004.486-6.336l-3.276 3.277a3.004 3.004 0 01-2.25-2.25l3.276-3.276a4.5 4.5 0 00-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085m-1.745 1.437L5.909 7.5H4.5L2.25 3.75l1.5-1.5L7.5 4.5v1.409l4.26 4.26m-1.745 1.437l1.745-1.437m6.615 8.206L15.75 15.75M4.867 19.125h.008v.008h-.008v-.008z",
  },
  {
    id: "payments", label: "Payments",
    icon: "M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z",
  },
];

const TOOLS_VIEWS: string[] = ["zip_tool", "task_board", "lift_tracker"];

// Creative & Copy Hub: two separate libraries (Tomsi Media's own ads, and the
// clients'), each with its library, its timeline and its creative leaderboard.
type HubView = "b2b_library" | "b2b_copy" | "b2b_timeline" | "b2b_leaderboard" | "b2c_library" | "b2c_copy" | "b2c_timeline" | "b2c_leaderboard";
const HUB_ICONS = {
  library:     "M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z",
  copy:        "M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z",
  timeline:    "M4 6h10M4 12h16M8 18h8",
  leaderboard: "M7 21h10M12 3v18M5 7l7-4 7 4M5 7v6a7 7 0 0014 0V7M5 7l7 4 7-4",
};
const HUB_NAV: { group: string; items: { id: HubView; label: string; icon: string }[] }[] = [
  { group: "B2B", items: [
    { id: "b2b_library",     label: "Library",              icon: HUB_ICONS.library },
    { id: "b2b_copy",        label: "Copy",                 icon: HUB_ICONS.copy },
    { id: "b2b_timeline",    label: "Timeline",             icon: HUB_ICONS.timeline },
    { id: "b2b_leaderboard", label: "Creative Leaderboard", icon: HUB_ICONS.leaderboard },
  ]},
  { group: "B2C", items: [
    { id: "b2c_library",     label: "Library",              icon: HUB_ICONS.library },
    { id: "b2c_copy",        label: "Copy",                 icon: HUB_ICONS.copy },
    { id: "b2c_timeline",    label: "Timeline",             icon: HUB_ICONS.timeline },
    { id: "b2c_leaderboard", label: "Creative Leaderboard", icon: HUB_ICONS.leaderboard },
  ]},
];
const HUB_VIEWS = HUB_NAV.flatMap(g => g.items.map(i => i.id));
const HUB_LABEL = Object.fromEntries(HUB_NAV.flatMap(g => g.items.map(i => [i.id, `${g.group} ${i.label}`]))) as Record<HubView, string>;

const NAV_STATE_KEY = "dashboard-nav-state";
const DISMISSED_ALERTS_KEY = "dismissed-alerts";
const CLOSED_BANNERS_KEY = "closed-banner-alerts";

// Keys a stale-booking alert to its current staleness episode (anchored to the last
// booking timestamp) and day count, so dismissing "3 days" today doesn't also suppress
// "4 days" tomorrow, but a fresh episode after a new booking starts undismissed again.
function alertKey(a: Alert) {
  return a.id;
}

export default function DashboardView({ initialRoute }: { initialRoute?: DashRoute | null }) {
  // Start on the section the URL names, from the very first render. Defaulting
  // to the clients dashboard and switching a beat later meant a Tomsi URL first
  // fired a request for every client's combined numbers — and when that slower
  // response landed after the correct Tomsi one, it overwrote it.
  const [topSection, setTopSection] = useState<TopSection>(() => (initialRoute?.section as TopSection) ?? "clients_dashboard");
  // B2B Tracking was folded into the merged B2B Dashboard, so that page is the
  // Tomsi landing view. A refresh of /dashboard/tm-dashboard carries no sub-view
  // and used to sit on the removed "b2b_tracking" default, rendering nothing.
  const [tomsiView, setTomsiView] = useState<TomsiView>("dashboard");
  // Tomsi Media: Ads Dashboard and SMS Dashboard are the same page on two
  // channels — split on the channel stamped on each row (ad_platform = sms),
  // like the Clients dashboard's switch.
  const tomsiChannel: Channel = tomsiView === "sms_dashboard" ? "sms" : "ads";
  const [tomsiPreset, setTomsiPreset] = useState<Preset>("this_month");
  const [clientsView, setClientsView] = useState<ClientsView>(() => (initialRoute?.clientsView as ClientsView) ?? "client_roster");
  const [hubView, setHubView] = useState<HubView>(() => (initialRoute?.hubView as HubView) ?? "b2b_library");
  const [paymentsView, setPaymentsView] = useState<PaymentsView>(() => (initialRoute?.paymentsView as PaymentsView) ?? "profit_loss");
  // Jumping between a client's Billing page and their Profit and Loss details:
  // which client the page being opened should land on. Cleared by the menu.
  const [paymentsFocus, setPaymentsFocus] = useState<{ billingClientId?: string; pnlClientKey?: string }>({});
  // Collapsed sidebar buys ~176px, which is what wide drawer tables need to
  // fit without a horizontal scroll.
  // The menu is a rail that opens on hover and closes when the pointer leaves,
  // so the extra width never eats into the tables. Mobile keeps the drawer.
  const [navHovered, setNavHovered] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  const navCollapsed = isDesktop && !navHovered;
  const [expandedSections, setExpandedSections] = useState<Set<TopSection>>(new Set(["clients_dashboard"]));
  const [view, setView] = useState<View>(() => (initialRoute?.view as View) ?? "dashboard");
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  // Clients dashboard: Facebook Ads (default) or SMS. Filters the client list by
  // the service set on the Client Roster, and switches the KPIs to the SMS set.
  const [channel, setChannel] = useState<Channel>("ads");
  const [preset, setPreset] = useState<Preset>("this_month");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [showPresetMenu, setShowPresetMenu] = useState(false);
  const [showRangePicker, setShowRangePicker] = useState(false); // the custom-range calendar
  const [heatmapDays, setHeatmapDays] = useState(0);
  const [heatmapClientId, setHeatmapClientId] = useState("");
  const [b2bKpis, setB2bKpis] = useState<B2bKpis | null>(null);
  // B2B dashboard: the tile whose "where this comes from" panel is open.
  const [statOpen, setStatOpen] = useState<{ label: string; value: string } | null>(null);
  const [showWeekly, setShowWeekly] = useState(false);
  const [showReportShare, setShowReportShare] = useState(false);
  const [showReportMenu, setShowReportMenu] = useState(false);
  const reportMenuRef = useRef<HTMLDivElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  // Who is signed in and what they're allowed to open. `allowed_views: null`
  // means no restriction, which is admins and every pre-existing account.
  const [me, setMe] = useState<{ is_admin: boolean; allowed_views: string[] | null } | null>(null);
  const [dismissedAlertKeys, setDismissedAlertKeys] = useState<Set<string>>(new Set());
  const [closedBannerKeys, setClosedBannerKeys] = useState<Set<string>>(new Set());
  const presetRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Restore nav position on mount. A URL wins over the saved position — someone
  // opening a link to a specific view should land on it, not on wherever they
  // happened to be last time.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(NAV_STATE_KEY) ?? "{}");
      if (saved.expandedSections) setExpandedSections(new Set(saved.expandedSections as TopSection[]));

      if (initialRoute) {
        setTopSection(initialRoute.section as TopSection);
        if (initialRoute.view) setView(initialRoute.view as View);
        if (initialRoute.clientsView) setClientsView(initialRoute.clientsView as ClientsView);
        if (initialRoute.hubView) setHubView(initialRoute.hubView as HubView);
        if (initialRoute.paymentsView) setPaymentsView(initialRoute.paymentsView as PaymentsView);
        return;
      }

      let savedTop = ["clients_dashboard","tomsi_media","creative_hub","tools","clients","payments","settings"].includes(saved.topSection)
        ? saved.topSection as TopSection
        : null;
      // Profit and Loss moved from Tools to Payments; a saved position follows it.
      if (saved.view === "profit_loss") {
        if (savedTop === "tools") savedTop = "payments";
        saved.view = "dashboard";
      }
      if (HUB_VIEWS.includes(saved.hubView)) setHubView(saved.hubView as HubView);
      // The Creative Leaderboard moved into the Creative & Copy Hub. Someone
      // whose saved position is the old page lands on its new home.
      if (saved.view === "creative_leaderboard" || saved.tomsiView === "creative_leaderboard") {
        if (savedTop === "tomsi_media" || savedTop === "clients_dashboard" || !savedTop) {
          setHubView(savedTop === "tomsi_media" ? "b2b_leaderboard" : "b2c_leaderboard");
          savedTop = "creative_hub";
        }
        if (saved.view === "creative_leaderboard") saved.view = "dashboard";
        if (saved.tomsiView === "creative_leaderboard") saved.tomsiView = "dashboard";
      }
      if (savedTop) setTopSection(savedTop);
      // Tools views only belong to the Tools section; restoring one anywhere else
      // would render the tool inside the Clients Dashboard.
      if (saved.view && !(TOOLS_VIEWS.includes(saved.view) && savedTop !== "tools")
        && !((saved.view === "sales_tracker" || saved.view === "funnels") && savedTop !== "tomsi_media"))
        setView(saved.view as View);
      if (saved.tomsiView) setTomsiView(saved.tomsiView as TomsiView);
      if (savedTop === "tomsi_media" && saved.tomsiView && !["b2b_tracking","campaign_overview"].includes(saved.tomsiView)) setView(saved.tomsiView === "sms_dashboard" ? "dashboard" : saved.tomsiView as View);
      // The Onboarding board was removed (2026-11-20); a saved position on it lands on the survey.
      if (saved.clientsView) setClientsView(saved.clientsView === "onboarding" ? "client_survey" : saved.clientsView as ClientsView);
      if (PAYMENTS_NAV.some(p => p.id === saved.paymentsView)) setPaymentsView(saved.paymentsView as PaymentsView);
    } catch {}
  }, [initialRoute]);

  // Keep the address bar on the view you're looking at, without a server round
  // trip — a Next navigation would re-run the page's auth check on every click.
  const urlSynced = useRef(false);
  useEffect(() => {
    const path = pathForRoute({ section: topSection, view, clientsView, hubView, paymentsView });
    if (window.location.pathname === path) { urlSynced.current = true; return; }
    // The first correction (a bare /dashboard resolving to the saved view)
    // replaces; real navigation after that builds normal back-button history.
    if (urlSynced.current) window.history.pushState(null, "", path);
    else window.history.replaceState(null, "", path);
    urlSynced.current = true;
  }, [topSection, view, clientsView, hubView, paymentsView]);

  // Back/forward between views.
  useEffect(() => {
    const onPop = () => {
      const parts = window.location.pathname.split("/").filter(Boolean).slice(1);
      const r = routeForSlug(parts);
      if (!r) return;
      setTopSection(r.section as TopSection);
      if (r.view) setView(r.view as View);
      if (r.clientsView) setClientsView(r.clientsView as ClientsView);
      if (r.hubView) setHubView(r.hubView as HubView);
      if (r.paymentsView) setPaymentsView(r.paymentsView as PaymentsView);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    fetch("/api/me")
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d) setMe({ is_admin: !!d.is_admin, allowed_views: d.allowed_views ?? null }); })
      .catch(() => {});
  }, []);

  // Persist nav position on every change
  useEffect(() => {
    try {
      localStorage.setItem(NAV_STATE_KEY, JSON.stringify({
        topSection, view, tomsiView, clientsView, hubView, paymentsView, expandedSections: Array.from(expandedSections),
      }));
    } catch {}
  }, [topSection, view, tomsiView, clientsView, hubView, paymentsView, expandedSections]);

  // Restore dismissed alerts + closed banners, then fetch current alerts on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DISMISSED_ALERTS_KEY);
      if (raw) setDismissedAlertKeys(new Set(JSON.parse(raw)));
    } catch {}
    try {
      const raw = localStorage.getItem(CLOSED_BANNERS_KEY);
      if (raw) setClosedBannerKeys(new Set(JSON.parse(raw)));
    } catch {}
    fetch("/api/alerts").then(r => r.json()).then(d => setAlerts(d.alerts ?? [])).catch(() => {});
  }, []);

  // Permanently dismiss — persisted to localStorage, removes from bell too
  const dismissAlert = (a: Alert) => {
    setDismissedAlertKeys(prev => {
      const next = new Set(prev);
      next.add(alertKey(a));
      try { localStorage.setItem(DISMISSED_ALERTS_KEY, JSON.stringify(Array.from(next))); } catch {}
      return next;
    });
  };

  // Close popup banner only — stays visible in notification bell. Persisted so it
  // survives a refresh; keyed on days_since_booking so tomorrow's higher count
  // reopens the banner as a new episode.
  const closeBanner = (a: Alert) => {
    setClosedBannerKeys(prev => {
      const next = new Set(prev).add(alertKey(a));
      try { localStorage.setItem(CLOSED_BANNERS_KEY, JSON.stringify(Array.from(next))); } catch {}
      return next;
    });
  };

  const visibleAlerts = alerts.filter(a => !dismissedAlertKeys.has(alertKey(a)));
  const bannerAlerts = visibleAlerts.filter(a => !closedBannerKeys.has(alertKey(a)));

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (presetRef.current && !presetRef.current.contains(e.target as Node)) setShowPresetMenu(false);
      if (reportMenuRef.current && !reportMenuRef.current.contains(e.target as Node)) { setShowReportMenu(false); setShowReportShare(false); }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    fetch("/api/clients").then(r => r.json()).then(d => setClients(d.clients ?? []));
  }, []);

  useEffect(() => {
    if (view !== "dashboard") return;
    const tomsi = topSection === "tomsi_media";
    const activePreset = tomsi ? tomsiPreset : preset;
    const { start, end } = activePreset === "custom" ? { start: customStart, end: customEnd } : getDateRange(activePreset);
    // In the Tomsi section, never fall back to all-clients: if the internal
    // client id isn't resolved yet, wait for it rather than flashing everyone's
    // combined numbers.
    const internalId = tomsi ? clients.find(c => c.is_internal)?.id : undefined;
    if (tomsi && !internalId) return;
    // Only the latest request may land. Without this, a slower earlier response
    // (a broader query) can arrive after a newer one and overwrite it.
    let alive = true;
    setMetricsLoading(true);
    const params = new URLSearchParams();
    if (internalId) params.set("client_id", internalId);
    else if (selectedClientId === "__live__") params.set("live_only", "true");
    else if (selectedClientId) params.set("client_id", selectedClientId);
    if (start) params.set("start_date", start);
    if (end) params.set("end_date", end);
    params.set("channel", internalId ? tomsiChannel : channel);
    fetch(`/api/metrics?${params}`)
      .then(r => r.json())
      .then(d => { if (alive) { setMetrics(d); setMetricsLoading(false); } })
      .catch(() => { if (alive) setMetricsLoading(false); });
    return () => { alive = false; };
  }, [view, selectedClientId, preset, customStart, customEnd, topSection, tomsiPreset, clients, channel, tomsiChannel]);

  // Tomsi dashboard extras: cash collected and self/team-booked demos live in B2B tracking.
  useEffect(() => {
    if (view !== "dashboard" || topSection !== "tomsi_media") return;
    const { start, end } = tomsiPreset === "custom" ? { start: customStart, end: customEnd } : getDateRange(tomsiPreset);
    let alive = true;
    const params = new URLSearchParams();
    if (start) params.set("start_date", start);
    if (end) params.set("end_date", end);
    params.set("channel", tomsiChannel);
    fetch(`/api/b2b-metrics?${params}`).then(r => r.json()).then(d => { if (alive) setB2bKpis(d); }).catch(() => { if (alive) setB2bKpis(null); });
    return () => { alive = false; };
  }, [view, topSection, tomsiPreset, customStart, customEnd, tomsiChannel]);

  async function handleSignOut() {
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const fmt$   = (v: number | null | undefined) => v != null ? `$${Math.round(v).toLocaleString("en-US")}` : "—";
  const fmtPct = (v: number | null | undefined) => v != null ? `${v.toFixed(2)}%` : "—";
  const fmtDec = (v: number | null | undefined) => v != null ? v.toFixed(2) : "—";
  const fmtInt = (v: number | null | undefined) => v != null ? Math.round(v).toString() : "—";

  const { start: dateStart, end: dateEnd } =
    preset === "custom" ? { start: customStart, end: customEnd } : getDateRange(preset);

  const tomsiDateRange = tomsiPreset === "custom"
    ? { start: customStart, end: customEnd }
    : getDateRange(tomsiPreset);

  // Tomsi Media section: the shared client views run locked to the internal
  // "Tomsi Media" client, on the Tomsi date range. Internal clients never show
  // in client-facing selectors.
  const inTomsi = topSection === "tomsi_media";
  const tomsiClient = clients.find(c => c.is_internal);
  const publicClients = clients.filter(c => !c.is_internal);
  // Facebook Ads shows ads + both + not-set clients; SMS shows sms + both.
  const channelClients = publicClients.filter(c => channel === "sms"
    ? (c.service === "sms" || c.service === "both")
    : (c.service !== "sms"));
  const lockClientId = inTomsi ? tomsiClient?.id : undefined;
  const viewClients = inTomsi ? (tomsiClient ? [tomsiClient] : []) : publicClients;
  const viewPreset = inTomsi ? tomsiPreset : preset;
  const viewStart = inTomsi ? tomsiDateRange.start : dateStart;
  const viewEnd = inTomsi ? tomsiDateRange.end : dateEnd;

  const today = new Date().toISOString().split("T")[0];
  const heatmapStart = heatmapDays > 0
    ? new Date(Date.now() - heatmapDays * 86400000).toISOString().split("T")[0]
    : undefined;
  const heatmapEnd = heatmapDays > 0 ? today : undefined;

  const isHeatmap = view.startsWith("heatmap_");
  const isRaw = ["leads", "dials", "appointments", "speed_to_lead", "ad_spend"].includes(view);
  const isAgentView = ["agent_stats", "agent_scorecards", "recordings"].includes(view);
  // "Tools" is deliberately absent: the Zip Score Engine lives under the Tools
  // top-level section, not inside the Clients Dashboard sub-nav.
  const allGroups = ["Overview", "Raw Data", "Heat Maps", "Agent Stats", "Admin"];

  // ── Feature access ──
  // Until /api/me answers, `me` is null and nothing is filtered — the menu is
  // never briefly emptied out for someone who does have access.
  const allowedViews = me?.allowed_views ?? null;
  const isAdmin = me?.is_admin ?? false;
  const can = (v: string) => hasFeature(v as FeatureId, allowedViews);

  const groups = allGroups.filter(g => NAV.some(n => n.group === g && can(n.view)));
  const toolsVisible = TOOLS_VIEWS.filter(v => can(v));
  const clientsNavVisible = CLIENTS_NAV.filter(c => can(clientsFeature(c.id)));
  // Client Billing moves real money: it needs an admin, or an account it has
  // been ticked for — "no restriction set" is not enough, and it stays hidden
  // until /api/me has answered.
  const canPayments = (id: PaymentsView) =>
    id === "client_billing" ? !!me && hasExplicitFeature("client_billing", isAdmin, allowedViews) : can(id);
  const paymentsNavVisible = PAYMENTS_NAV.filter(p => canPayments(p.id));
  // The leaderboards keep the access rule they had in their old homes.
  const canHub = (id: HubView) =>
    id === "b2b_leaderboard" ? can("creative_leaderboard") && can("b2b_tracking")
    : id === "b2c_leaderboard" ? can("creative_leaderboard")
    : can(id.startsWith("b2b") ? "creative_hub_b2b" : "creative_hub_b2c");
  const hubNavVisible = HUB_NAV
    .map(g => ({ ...g, items: g.items.filter(i => canHub(i.id)) }))
    .filter(g => g.items.length > 0);
  const inHub = topSection === "creative_hub";
  const hubIsLeaderboard = inHub && hubView.endsWith("_leaderboard");

  // Two separate permissions: "Ads Dashboard" (b2b_tracking) is every Tomsi
  // page but the SMS Dashboard, which has its own.
  const canTomsi = (id: TomsiView) => id === "sms_dashboard" ? can("sms_dashboard") : can("b2b_tracking");
  const tomsiNavVisible = TOMSI_NAV
    .map(g => ({ ...g, items: g.items.filter(i => canTomsi(i.id)) }))
    .filter(g => g.items.length > 0);
  const openTomsi = (id: TomsiView) => {
    setTomsiView(id);
    if (id !== "b2b_tracking") setView(id === "sms_dashboard" ? "dashboard" : id as View);
  };

  const sectionVisible = (id: TopSection) =>
    id === "clients_dashboard" ? groups.length > 0
    : id === "tomsi_media"     ? tomsiNavVisible.length > 0
    : id === "creative_hub"    ? hubNavVisible.length > 0
    : id === "clients"         ? clientsNavVisible.length > 0
    : id === "tools"           ? toolsVisible.length > 0
    : id === "payments"        ? paymentsNavVisible.length > 0
    : true;

  // Someone whose access was narrowed can still have a now-forbidden view saved
  // in localStorage — move them to the first thing they can actually open.
  useEffect(() => {
    if (!allowedViews) return;
    if (topSection === "tools") {
      if (!toolsVisible.length) { setTopSection("clients_dashboard"); return; }
      if (!toolsVisible.includes(view)) setView(toolsVisible[0] as View);
      return;
    }
    if (topSection === "clients_dashboard") {
      if (!groups.length) {
        const fallback = toolsVisible[0] ?? null;
        if (fallback) { setTopSection("tools"); setView(fallback as View); }
        else if (clientsNavVisible.length) setTopSection("clients");
        else if (tomsiNavVisible.length) { setTopSection("tomsi_media"); openTomsi(tomsiNavVisible[0].items[0].id); }
        return;
      }
      if (!can(view) || TOOLS_VIEWS.includes(view) || view === "sales_tracker" || view === "funnels") {
        const first = NAV.find(n => n.group === groups[0] && can(n.view));
        if (first) setView(first.view);
      }
      return;
    }
    if (!sectionVisible(topSection)) {
      const next = (["clients_dashboard", "tools", "clients", "tomsi_media"] as TopSection[])
        .find(sectionVisible);
      if (next) setTopSection(next);
      return;
    }
    if (topSection === "clients" && !can(clientsFeature(clientsView))) setClientsView(clientsNavVisible[0].id);
    if (topSection === "tomsi_media" && !canTomsi(tomsiView)) openTomsi(tomsiNavVisible[0].items[0].id);
    if (topSection === "creative_hub" && !canHub(hubView)) setHubView(hubNavVisible[0].items[0].id);
    if (topSection === "payments" && !canPayments(paymentsView)) setPaymentsView(paymentsNavVisible[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  // A link straight to a Payments page this account can't open lands on the
  // one it can.
  useEffect(() => {
    if (!me || topSection !== "payments") return;
    if (!canPayments(paymentsView) && paymentsNavVisible.length) setPaymentsView(paymentsNavVisible[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, topSection, paymentsView]);

  // Section + page, e.g. ["Clients", "Client Roster"]. Drives the header crumb
  // and the browser tab so they can't drift apart.
  const crumb: [string | null, string] =
    topSection === "tomsi_media" ? ["Tomsi Media", TOMSI_LABEL[tomsiView] ?? "Ads Dashboard"]
    : topSection === "creative_hub" ? ["Creative & Copy Hub", HUB_LABEL[hubView]]
    : topSection === "payments"  ? ["Payments", PAYMENTS_NAV.find(p => p.id === paymentsView)?.label ?? "Payments"]
    : topSection === "clients"   ? ["Clients", CLIENTS_NAV.find(c => c.id === clientsView)?.label ?? "Clients"]
    : topSection === "settings"  ? ["Settings", "Users"]
    : [NAV.find(n => n.view === view)?.group ?? null, NAV.find(n => n.view === view)?.label ?? "Dashboard"];

  const pageTitle = crumb[1];
  useEffect(() => {
    const title = `${pageTitle} — Tomsi Media`;
    document.title = title;
    // Next streams metadata after the initial UI, so on a fresh load the page's
    // own <title> can land *after* this runs and overwrite it — which is what
    // used to snap the tab back to "TFU AI — Call Center Dashboard". Re-assert
    // once the document has finished loading.
    if (document.readyState === "complete") return;
    const reassert = () => { document.title = title; };
    window.addEventListener("load", reassert);
    return () => window.removeEventListener("load", reassert);
  }, [pageTitle]);

  return (
    // 100dvh, not 100vh — on a phone the address bar is counted in vh, so the
    // last row of every screen sat below the fold.
    <div className="h-[100dvh] overflow-hidden flex" style={{ background: "transparent", position: "relative" }}>
      <BrandBackground />

      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/60 z-20 md:hidden backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Rail placeholder — keeps content clear of the menu without resizing
          when it opens on hover. */}
      <div className="hidden md:block flex-shrink-0" style={{ width: 64 }} />

      {/* Sidebar */}
      <aside
        onMouseEnter={() => setNavHovered(true)}
        onMouseLeave={() => setNavHovered(false)}
        className={`
        fixed top-0 left-0 h-full z-30 flex flex-col
        transition-transform duration-300
        ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
        md:translate-x-0 md:z-40
      `} style={{ width: navCollapsed ? 64 : 240, overflowX: "hidden", transition: "width 320ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 320ms ease", boxShadow: navCollapsed ? "0 0 0 rgba(0,0,0,0)" : "0 0 40px -8px rgba(0,0,0,0.18)", background: "rgba(255,255,255,0.82)", backdropFilter: "saturate(180%) blur(20px)", WebkitBackdropFilter: "saturate(180%) blur(20px)", borderRight: "1px solid rgba(0,0,0,0.07)" }}>

        {/* Logo */}
        <div className="flex justify-center items-center overflow-hidden px-2" style={{ borderBottom: "1px solid rgba(0,0,0,0.081)", paddingTop: 4, paddingBottom: 4 }}>
          <img
            src="/tomsi-logo-black.png"
            alt="Tomsi Media"
            style={{ width: navCollapsed ? 40 : 132, height: "auto", objectFit: "contain", transition: "width 320ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        </div>

        {/* Nav */}
        <nav className={`flex-1 overflow-y-auto py-4 ${navCollapsed ? "px-2" : "px-3"}`}>

          {/* Top-level sections */}
          {TOP_SECTIONS.filter(s => sectionVisible(s.id)).map(sec => {
            const isActive = topSection === sec.id;
            return (
              <div key={sec.id} className="mb-1">
                {/* Section header button */}
                <button
                  onClick={() => {
                    // Sections with children only expand or collapse — jumping
                    // somewhere on a single tap is disorienting. Navigation
                    // happens when a child is picked. Leaf sections still go
                    // straight there, since there is nothing to expand.
                    if (SECTION_IS_LEAF.has(sec.id) && !(sec.id === "payments" && paymentsNavVisible.length > 1)) {
                      setTopSection(sec.id);
                      setExpandedSections(prev => new Set(prev).add(sec.id));
                      setSidebarOpen(false);
                      return;
                    }
                    setExpandedSections(prev => {
                      const next = new Set(prev);
                      if (next.has(sec.id)) next.delete(sec.id);
                      else next.add(sec.id);
                      return next;
                    });
                  }}
                  title={navCollapsed ? sec.label : undefined}
                  className="w-full text-left py-2.5 rounded-lg flex items-center overflow-hidden whitespace-nowrap"
                  style={{
                    // Collapsed, the button is just the icon: no padding, no gap and
                    // no left rule, so it sits dead centre in the rail.
                    paddingLeft: navCollapsed ? 0 : 12,
                    paddingRight: navCollapsed ? 0 : 12,
                    gap: navCollapsed ? 0 : 12,
                    justifyContent: navCollapsed ? "center" : "flex-start",
                    transition: `padding 320ms cubic-bezier(0.22, 1, 0.36, 1), gap 320ms cubic-bezier(0.22, 1, 0.36, 1), background 150ms ease, color 150ms ease`,
                    ...(isActive
                      ? { background: "rgba(0,0,0,0.06)", color: "#000000" }
                      : { color: "#6b6b6b" }),
                    borderLeft: `2px solid ${isActive && !navCollapsed ? "#000000" : "transparent"}`,
                    borderRight: navCollapsed ? "2px solid transparent" : "none",
                  }}
                  onMouseEnter={e => { if (!isActive) (e.currentTarget as HTMLElement).style.color = "#4a4a4a"; }}
                  onMouseLeave={e => { if (!isActive) (e.currentTarget as HTMLElement).style.color = "#6b6b6b"; }}
                >
                  <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d={sec.icon} />
                  </svg>
                  <span className="text-sm font-semibold"
                    style={{ flex: navCollapsed ? "0 0 0px" : "1 1 auto", width: navCollapsed ? 0 : undefined, overflow: "hidden", opacity: navCollapsed ? 0 : 1, transition: `opacity 200ms ease 80ms` }}>{sec.label}</span>
                  {sec.badge && !navCollapsed && (
                    <span style={{ fontSize: 9, padding: "2px 5px", borderRadius: 4, background: "rgba(0,0,0,0.081)", color: "#949494", fontWeight: 600, letterSpacing: "0.04em" }}>
                      SOON
                    </span>
                  )}
                  <svg
                    className="h-3 flex-shrink-0"
                    style={{ width: navCollapsed ? 0 : 12, transform: expandedSections.has(sec.id) ? "rotate(90deg)" : "rotate(0deg)", opacity: navCollapsed ? 0 : 0.5, transition: `transform 200ms ease, opacity 200ms ease 80ms` }}
                    fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>

                {/* Sub-nav for Clients Dashboard */}
                {!navCollapsed && sec.id === "clients_dashboard" && expandedSections.has("clients_dashboard") && (
                  <div className="mt-1 mb-2" style={{ borderLeft: "1px solid rgba(0,0,0,0.081)", marginLeft: 20, paddingLeft: 8 }}>
                    {groups.map(group => (
                      <div key={group} className="mb-3">
                        <p className="text-[9px] font-bold uppercase tracking-widest px-2 mb-1" style={{ color: "#c2c2c2" }}>
                          {group}
                        </p>
                        {NAV.filter(n => n.group === group && can(n.view)).map(item => {
                          const active = topSection === "clients_dashboard" && view === item.view;
                          return (
                            <button
                              key={item.view}
                              onClick={() => { setTopSection("clients_dashboard"); setView(item.view); setSidebarOpen(false); }}
                              className="w-full text-left px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all duration-150 mb-0.5"
                              style={active
                                ? { background: "rgba(0,0,0,0.06)", color: "#000000" }
                                : { color: "#767676" }}
                              onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#4a4a4a"; }}
                              onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#767676"; }}
                            >
                              <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d={NAV_ICONS[item.view]} />
                              </svg>
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}

                {/* Sub-nav for Clients */}
                {!navCollapsed && sec.id === "clients" && expandedSections.has("clients") && (
                  <div className="mt-1 mb-2" style={{ borderLeft: "1px solid rgba(0,0,0,0.081)", marginLeft: 20, paddingLeft: 8 }}>
                    {clientsNavVisible.map(item => {
                      const active = topSection === "clients" && clientsView === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => { setTopSection("clients"); setClientsView(item.id); setSidebarOpen(false); }}
                          className="w-full text-left px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all duration-150 mb-0.5"
                          style={active
                            ? { background: "rgba(0,0,0,0.06)", color: "#000000" }
                            : { color: "#767676" }}
                          onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#4a4a4a"; }}
                          onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#767676"; }}
                        >
                          <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                          </svg>
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Sub-nav for Payments */}
                {!navCollapsed && sec.id === "payments" && expandedSections.has("payments") && (
                  <div className="mt-1 mb-2" style={{ borderLeft: "1px solid rgba(0,0,0,0.081)", marginLeft: 20, paddingLeft: 8 }}>
                    {paymentsNavVisible.map(item => {
                      const active = topSection === "payments" && paymentsView === item.id;
                      return (
                        <button
                          key={item.id}
                          onClick={() => { setTopSection("payments"); setPaymentsView(item.id); setPaymentsFocus({}); setSidebarOpen(false); }}
                          className="w-full text-left px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all duration-150 mb-0.5"
                          style={active
                            ? { background: "rgba(0,0,0,0.06)", color: "#000000" }
                            : { color: "#767676" }}
                          onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#4a4a4a"; }}
                          onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#767676"; }}
                        >
                          <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                          </svg>
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Sub-nav for Tools */}
                {!navCollapsed && sec.id === "tools" && expandedSections.has("tools") && (
                  <div className="mt-1 mb-2" style={{ borderLeft: "1px solid rgba(0,0,0,0.081)", marginLeft: 20, paddingLeft: 8 }}>
                    {NAV.filter(n => n.group === "Tools" && can(n.view)).map(item => {
                      const active = topSection === "tools" && view === item.view;
                      return (
                        <button
                          key={item.view}
                          onClick={() => { setTopSection("tools"); setView(item.view); setSidebarOpen(false); }}
                          className="w-full text-left px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all duration-150 mb-0.5"
                          style={active
                            ? { background: "rgba(0,0,0,0.06)", color: "#000000" }
                            : { color: "#767676" }}
                          onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#4a4a4a"; }}
                          onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#767676"; }}
                        >
                          <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d={NAV_ICONS[item.view]} />
                          </svg>
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Sub-nav for the Creative & Copy Hub */}
                {!navCollapsed && sec.id === "creative_hub" && expandedSections.has("creative_hub") && (
                  <div className="mt-1 mb-2" style={{ borderLeft: "1px solid rgba(0,0,0,0.081)", marginLeft: 20, paddingLeft: 8 }}>
                    {hubNavVisible.map(group => (
                      <div key={group.group} className="mb-3">
                        <p className="text-[9px] font-bold uppercase tracking-widest px-2 mb-1" style={{ color: "#c2c2c2" }}>{group.group}</p>
                        {group.items.map(item => {
                          const active = topSection === "creative_hub" && hubView === item.id;
                          return (
                            <button
                              key={item.id}
                              onClick={() => { setTopSection("creative_hub"); setHubView(item.id); setSidebarOpen(false); }}
                              className="w-full text-left px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all duration-150 mb-0.5"
                              style={active ? { background: "rgba(0,0,0,0.06)", color: "#000000" } : { color: "#767676" }}
                              onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#4a4a4a"; }}
                              onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#767676"; }}
                            >
                              <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                              </svg>
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}

                {/* Sub-nav for Tomsi Media Dashboard */}
                {!navCollapsed && sec.id === "tomsi_media" && expandedSections.has("tomsi_media") && (
                  <div className="mt-1 mb-2" style={{ borderLeft: "1px solid rgba(0,0,0,0.081)", marginLeft: 20, paddingLeft: 8 }}>
                    {tomsiNavVisible.map(group => (
                      <div key={group.group} className="mb-3">
                        <p className="text-[9px] font-bold uppercase tracking-widest px-2 mb-1" style={{ color: "#c2c2c2" }}>{group.group}</p>
                        {group.items.map(item => {
                          const active = topSection === "tomsi_media" && tomsiView === item.id;
                          return (
                            <button
                              key={item.id}
                              onClick={() => {
                                setTopSection("tomsi_media");
                                openTomsi(item.id);
                                setStatOpen(null);
                                setSidebarOpen(false);
                              }}
                              className="w-full text-left px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all duration-150 mb-0.5"
                              style={active ? { background: "rgba(0,0,0,0.06)", color: "#000000" } : { color: "#767676" }}
                              onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#4a4a4a"; }}
                              onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.color = "#767676"; }}
                            >
                              <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d={item.icon} />
                              </svg>
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Settings */}
        <div className={navCollapsed ? "px-2 py-4" : "px-3 py-4"} style={{ borderTop: "1px solid rgba(0,0,0,0.081)" }}>
          <button
            onClick={() => {
              setExpandedSections(prev => {
                const next = new Set(prev);
                if (next.has("settings")) next.delete("settings");
                else next.add("settings");
                return next;
              });
              setSidebarOpen(false);
            }}
            title={navCollapsed ? "Settings" : undefined}
            className="w-full text-left py-2.5 rounded-lg text-sm font-medium flex items-center overflow-hidden whitespace-nowrap"
            style={{
              paddingLeft: navCollapsed ? 0 : 12,
              paddingRight: navCollapsed ? 0 : 12,
              gap: navCollapsed ? 0 : 12,
              justifyContent: navCollapsed ? "center" : "flex-start",
              transition: `padding 320ms cubic-bezier(0.22, 1, 0.36, 1), color 150ms ease`,
              ...(topSection === "settings"
                ? { background: "rgba(0,0,0,0.048)", color: "#000000" }
                : { color: "#949494" }),
            }}
            onMouseEnter={e => { if (topSection !== "settings") (e.currentTarget as HTMLElement).style.color = "#6b6b6b"; }}
            onMouseLeave={e => { if (topSection !== "settings") (e.currentTarget as HTMLElement).style.color = "#949494"; }}
          >
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d={SETTINGS_ICON} />
            </svg>
            <span style={{ width: navCollapsed ? 0 : undefined, overflow: "hidden", opacity: navCollapsed ? 0 : 1, transition: "opacity 200ms ease 80ms" }}>Settings</span>
          </button>

          {!navCollapsed && expandedSections.has("settings") && (
            <div className="mt-1" style={{ borderLeft: "1px solid rgba(0,0,0,0.081)", marginLeft: 20, paddingLeft: 8 }}>
              {isAdmin && <button
                onClick={() => { setTopSection("settings"); setView("admin_users"); setSidebarOpen(false); }}
                className="w-full text-left px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all duration-150 mb-0.5"
                style={topSection === "settings" && view === "admin_users"
                  ? { background: "rgba(0,0,0,0.06)", color: "#000000" }
                  : { color: "#767676" }}
                onMouseEnter={e => { if (!(topSection === "settings" && view === "admin_users")) (e.currentTarget as HTMLElement).style.color = "#4a4a4a"; }}
                onMouseLeave={e => { if (!(topSection === "settings" && view === "admin_users")) (e.currentTarget as HTMLElement).style.color = "#767676"; }}
              >
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d={NAV_ICONS.admin_users} />
                </svg>
                Users
              </button>}
              <button
                onClick={handleSignOut}
                className="w-full text-left px-2 py-1.5 rounded-md text-xs font-medium flex items-center gap-2 transition-all duration-150"
                style={{ color: "#767676" }}
                onMouseEnter={e => (e.currentTarget as HTMLElement).style.color = "#4a4a4a"}
                onMouseLeave={e => (e.currentTarget as HTMLElement).style.color = "#767676"}
              >
                <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Sign Out
              </button>
            </div>
          )}
        </div>

      </aside>

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col" style={{ position: "relative", zIndex: 1 }}>

        {/* Header */}
        <header className="flex items-center gap-2 md:gap-3 px-4 py-3 md:px-6 md:py-4 flex-wrap"
          style={{ position: "relative", zIndex: 30, background: "rgba(255,255,255,0.72)", backdropFilter: "saturate(180%) blur(20px)", WebkitBackdropFilter: "saturate(180%) blur(20px)", borderBottom: "1px solid rgba(0,0,0,0.07)" }}>

          <button className="md:hidden -ml-1 p-1.5 flex-shrink-0" aria-label="Open menu" onClick={() => setSidebarOpen(true)}
            style={{ color: "#767676" }}>
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>


          {/* The parent crumb is dropped on a phone — it costs half the bar and
              the menu already says where you are. */}
          <h1 className="text-sm md:text-base font-semibold mr-auto min-w-0 truncate" style={{ color: "#111111" }}>
            {crumb[0] && <span className="hidden md:inline" style={{ color: "#949494" }}>{crumb[0]} / </span>}
            {crumb[1]}
          </h1>

          {/* Weekly breakdown (B2B only) */}
          {topSection === "tomsi_media" && tomsiView === "dashboard" && (
            <button onClick={() => setShowWeekly(true)} title="Weekly breakdown"
              className="flex items-center justify-center rounded-lg flex-shrink-0"
              style={{ width: 38, height: 38, background: "#fff", border: "1px solid rgba(0,0,0,0.162)", color: "#111" }}>
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 6h18M3 14h18M3 18h18" />
              </svg>
            </button>
          )}
          {showWeekly && <WeeklyBreakdown onClose={() => setShowWeekly(false)} />}

          {/* Tomsi Media: one "Download" button → Full brief / Update (Markdown files
              to paste into an AI chat) or Link (a read-only URL an AI project can fetch). */}
          {topSection === "tomsi_media" && can("b2b_tracking") && (
            <div className="relative flex-shrink-0" ref={reportMenuRef}>
              <button onClick={() => { setShowReportMenu(v => !v); setShowReportShare(false); }} title="Media-buying reports"
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium"
                style={{ background: showReportMenu ? "rgba(0,0,0,0.05)" : "#fff", border: "1px solid rgba(0,0,0,0.162)", color: "#111" }}>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v12m0 0l-4-4m4 4l4-4M4 20h16" />
                </svg>
                Download
                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" /></svg>
              </button>
              {showReportMenu && !showReportShare && (
                <div className="absolute right-0 mt-2 z-50 rounded-xl py-1 w-56" style={{ background: "#fff", border: "1px solid rgba(0,0,0,0.1)", boxShadow: "0 12px 32px -12px rgba(0,0,0,0.25)" }}>
                  <a href="/api/meta-b2b-report?mode=full&download=1" onClick={() => setShowReportMenu(false)}
                    className="block px-3 py-2 text-sm" style={{ color: "#111" }}>
                    Full Brief
                    <span className="block text-[11px]" style={{ color: "#767676" }}>Everything, for a chat with no context</span>
                  </a>
                  <a href="/api/meta-b2b-report?mode=update&download=1" onClick={() => setShowReportMenu(false)}
                    className="block px-3 py-2 text-sm" style={{ color: "#111", borderTop: "1px solid rgba(0,0,0,0.06)" }}>
                    Update
                    <span className="block text-[11px]" style={{ color: "#767676" }}>Last 7 days, for a chat that has the brief</span>
                  </a>
                  <button onClick={() => setShowReportShare(true)}
                    className="block w-full text-left px-3 py-2 text-sm" style={{ color: "#111", borderTop: "1px solid rgba(0,0,0,0.06)" }}>
                    Link
                    <span className="block text-[11px]" style={{ color: "#767676" }}>Read-only URL a Claude project can fetch</span>
                  </button>
                </div>
              )}
              {showReportShare && <ReportShare onClose={() => { setShowReportShare(false); setShowReportMenu(false); }} />}
            </div>
          )}

          {/* Tomsi Media date range selector (the Sales Tracker has its own) */}
          {topSection === "tomsi_media" && tomsiView !== "sales_tracker" && tomsiView !== "funnels" && (
            <div className="relative" ref={presetRef}>
              <button
                onClick={() => setShowPresetMenu(v => !v)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors flex-shrink-0 min-w-[9rem]"
                style={{ background: "#000000", color: "#fff" }}
              >
                <span className="flex-1 text-left">{PRESET_LABELS[tomsiPreset]}</span>
                <svg className="w-3.5 h-3.5 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {showPresetMenu && (
                <div className="absolute top-full right-0 mt-1.5 rounded-2xl overflow-hidden z-20 w-48"
                  style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.08)", boxShadow: "0 12px 32px -8px rgba(0,0,0,0.18)" }}>
                  {(Object.keys(PRESET_LABELS) as Preset[]).filter(p => p !== "week_before").map(p => (
                    <button key={p} onClick={() => { setTomsiPreset(p); setShowPresetMenu(false); if (p === "custom") setShowRangePicker(true); }}
                      className="block w-full text-left px-4 py-2.5 text-sm transition-colors"
                      style={tomsiPreset === p
                        ? { background: "rgba(0,0,0,0.09)", color: "#000000", fontWeight: 600 }
                        : { color: "#4a4a4a" }}
                      onMouseEnter={e => { if (tomsiPreset !== p) (e.currentTarget as HTMLElement).style.background = "rgba(0,0,0,0.068)"; }}
                      onMouseLeave={e => { if (tomsiPreset !== p) (e.currentTarget as HTMLElement).style.background = ""; }}
                    >
                      {PRESET_LABELS[p]}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {topSection === "tomsi_media" && tomsiView !== "sales_tracker" && tomsiView !== "funnels" && tomsiPreset === "custom" && (
            <div className="relative">
              <button onClick={() => setShowRangePicker(true)} className="px-3 py-2 rounded-lg text-sm" style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.162)", color: "#111111" }}>
                {fmtRange(customStart, customEnd)}<span className="ml-2 text-xs" style={{ color: "#949494" }}>Change</span>
              </button>
              {showRangePicker && (
                <DateRangePicker start={customStart} end={customEnd}
                  onChange={(s, e) => { setCustomStart(s); setCustomEnd(e); }}
                  onClose={() => setShowRangePicker(false)} />
              )}
            </div>
          )}

          {/* Dashboard, raw data, and agent/recording views filters */}
          {/* Only where these filters apply: the Clients dashboard views and the hub
              leaderboard. Other sections (Payments, Clients, Settings…) keep the last
              `view` around, so without this the bar followed you there. */}
          {(topSection === "clients_dashboard" || inHub) && (inHub ? hubIsLeaderboard : (view === "dashboard" || isRaw || isAgentView || view === "goals" || view === "recordings") && !view.startsWith("admin_")) && (
            <>
              {view === "dashboard" && !inHub && (
                <>
                  <ChannelToggle value={channel} adsLabel="Facebook Ads" onChange={id => { setChannel(id); setSelectedClientId(""); }} />
                  <Select value={selectedClientId} onChange={v => setSelectedClientId(v)}>
                    <option value="">All Clients</option>
                    <option value="__live__">Live Clients</option>
                    {channelClients.map(c => <option key={c.id} value={c.id}>{displayName(c.name)}{c.is_live === false ? " (offline)" : ""}</option>)}
                  </Select>
                </>
              )}

              <div className="relative" ref={presetRef}>
                <button
                  onClick={() => setShowPresetMenu(v => !v)}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors flex-shrink-0 min-w-[9rem]"
                  style={{ background: "#000000", color: "#fff" }}
                >
                  <span className="flex-1 text-left">{PRESET_LABELS[preset]}</span>
                  <svg className="w-3.5 h-3.5 opacity-70" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {showPresetMenu && (
                  <div className="absolute top-full right-0 mt-1.5 rounded-2xl overflow-hidden z-20 w-48"
                    style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.08)", boxShadow: "0 12px 32px -8px rgba(0,0,0,0.18)" }}>
                    {(Object.keys(PRESET_LABELS) as Preset[]).map(p => (
                      <button key={p} onClick={() => { setPreset(p); setShowPresetMenu(false); }}
                        className="block w-full text-left px-4 py-2.5 text-sm transition-colors"
                        style={preset === p
                          ? { background: "rgba(0,0,0,0.09)", color: "#000000", fontWeight: 600 }
                          : { color: "#4a4a4a" }}
                        onMouseEnter={e => { if (preset !== p) (e.currentTarget as HTMLElement).style.background = "rgba(0,0,0,0.068)"; }}
                        onMouseLeave={e => { if (preset !== p) (e.currentTarget as HTMLElement).style.background = ""; }}
                      >
                        {PRESET_LABELS[p]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {preset === "custom" && (
                <>
                  <input type="date" value={customStart} onChange={e => setCustomStart(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm outline-none"
                    style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.162)", color: "#111111" }} />
                  <span className="text-sm" style={{ color: "#949494" }}>to</span>
                  <input type="date" value={customEnd} onChange={e => setCustomEnd(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm outline-none"
                    style={{ background: "#ffffff", border: "1px solid rgba(0,0,0,0.162)", color: "#111111" }} />
                </>
              )}
            </>
          )}

          {/* Heat map controls */}
          {isHeatmap && !inHub && (
            <>
              {!inTomsi && <Select value={heatmapClientId} onChange={v => setHeatmapClientId(v)}>
                <option value="">All Clients</option>
                <option value="__live__">Live Clients</option>
                {publicClients.map(c => <option key={c.id} value={c.id}>{displayName(c.name)}{c.is_live === false ? " (offline)" : ""}</option>)}
              </Select>}
              <Select value={heatmapDays} onChange={v => setHeatmapDays(Number(v))}>
                <option value={0}>All Time</option>
                <option value={7}>Last 7 Days</option>
                <option value={14}>Last 14 Days</option>
                <option value={30}>Last 30 Days</option>
                <option value={60}>Last 60 Days</option>
                <option value={90}>Last 90 Days</option>
              </Select>
            </>
          )}

          <NotificationBell alerts={visibleAlerts} onDismiss={dismissAlert} />
        </header>

        {/* Content */}
        <main className={`flex-1 overflow-auto ${view === "zip_tool" && topSection === "tools" ? "p-0 flex flex-col" : "p-4 sm:p-6 md:p-8"}`} style={{ background: "transparent" }}>

          {/* ── Tomsi Media Dashboard ── */}

          {topSection === "clients" && clientsView === "client_survey" && <NewClientSurveyPage onSeeSubmitted={() => setClientsView("submitted_surveys")} />}
          {topSection === "clients" && clientsView === "submitted_surveys" && <SubmittedSurveysPage />}
          {topSection === "clients" && clientsView === "client_roster" && <ClientRoster />}
          {topSection === "clients" && clientsView === "phone_numbers" && <PhoneNumbers />}
          {topSection === "clients" && clientsView === "csm_dashboard" && <CSMDashboard />}
          {topSection === "clients" && clientsView === "share_reports" && <ShareReports clients={clients} />}

          {topSection === "settings" && isAdmin && <UserManager />}

          {/* ── Creative & Copy Hub ── */}
          {inHub && canHub(hubView) && (
            hubView === "b2b_leaderboard" ? (tomsiClient && <CreativeLeaderboard key="hub-b2b" startDate={dateStart} endDate={dateEnd} clientId={tomsiClient.id} />)
            : hubView === "b2c_leaderboard" ? <CreativeLeaderboard key="hub-b2c" startDate={dateStart} endDate={dateEnd} />
            : hubView.endsWith("_copy") ? <CopyHub key={hubView} scope={hubView.startsWith("b2b") ? "b2b" : "b2c"} />
            : <CreativeHub key={hubView.slice(0, 3)} scope={hubView.startsWith("b2b") ? "b2b" : "b2c"} tab={hubView.endsWith("_timeline") ? "timeline" : "library"} clients={publicClients} />
          )}

          {topSection === "payments" && paymentsView === "profit_loss" && can("profit_loss") && (
            <ProfitLoss key={paymentsFocus.pnlClientKey ?? "pnl"} openClientKey={paymentsFocus.pnlClientKey}
              onOpenBilling={canPayments("client_billing")
                ? id => { setPaymentsFocus({ billingClientId: id }); setPaymentsView("client_billing"); }
                : undefined} />
          )}
          {topSection === "payments" && paymentsView === "client_billing" && canPayments("client_billing") && (
            <ClientBilling key={paymentsFocus.billingClientId ?? "billing"} openClientId={paymentsFocus.billingClientId}
              onOpenProfitLoss={can("profit_loss")
                ? key => { setPaymentsFocus({ pnlClientKey: key }); setPaymentsView("profit_loss"); }
                : undefined} />
          )}

          {(topSection === "clients_dashboard" || topSection === "tools" || (topSection === "tomsi_media" && tomsiView !== "b2b_tracking")) && (<>

          {/* Each section only shows its own alerts; the bell shows all. */}
          {(topSection === "clients_dashboard" || topSection === "tomsi_media" || topSection === "tools") && (
            <AlertBanner
              alerts={bannerAlerts.filter(a => a.section === topSection)}
              onDismiss={closeBanner}
            />
          )}

          {/* ── Dashboard KPIs ── */}
          {view === "dashboard" && (
            metricsLoading ? (
              <div className="flex items-center justify-center py-24">
                <div className="flex items-center gap-3" style={{ color: "#949494" }}>
                  <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
                  </svg>
                  <span className="text-sm font-medium">Loading metrics…</span>
                </div>
              </div>
            ) : metrics && inTomsi && tomsiChannel === "sms" ? (() => {
              // B2B SMS acquisition: the cost is messages sent × the per-message
              // rate (same rate as the client SMS channel); every row counted here
              // carries the SMS channel — the reply, and the demo / show / close
              // that followed it.
              const cost = metrics.sms_cost ?? metrics.ad_spend;
              const sent = metrics.sms_sent ?? 0;
              const repliesN = metrics.new_leads;
              const bookings = metrics.total_booked_appointments ?? metrics.booked_appointments;
              const money = (v: number) => `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
              const per = (den: number) => den > 0 ? money(cost / den) : "—";
              const openStat = (label: string, value: string) => setStatOpen({ label, value });
              const statNumbers: StatNumbers = {
                ad_spend: cost, sms_sent: sent, sms_cost: cost, leads: repliesN,
                booked_pending: metrics.booked_appointments, total_booked: bookings, bookings,
                shows: metrics.shows, no_shows: metrics.no_shows, closes: metrics.closes,
                revenue: metrics.total_revenue ?? 0, cash: 0,
                spam_leads: metrics.spam_leads ?? 0, spam_appointments: metrics.spam_appointments ?? 0,
                dials: metrics.outbound_dials, pickups: metrics.pickups, conversations: metrics.conversations,
                callbacks: metrics.callbacks, speed_to_lead_min: metrics.speed_to_lead_min,
                self_booked: 0, team_booked: 0, booking_leads: 0, non_booking_leads: 0, b2b_leads: repliesN,
                landing_visits: 0, calendar_visits: 0, precall_views: 0, vsl_views: 0,
              };
              const EVEN = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 } as React.CSSProperties;
              return (
              <div className="space-y-8 max-w-7xl">
                {statOpen && (
                  <StatSourceModal label={statOpen.label} value={statOpen.value} numbers={statNumbers}
                    startDate={viewStart} endDate={viewEnd} channel="sms" onClose={() => setStatOpen(null)} />
                )}
                <section>
                  <h2 className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "#949494" }}>SMS</h2>
                  <div style={EVEN}>
                    <KpiCard onStat={openStat} label="SMS Sent" value={fmtInt(sent)} />
                    <KpiCard onStat={openStat} label="SMS Cost" value={money(cost)} />
                    <KpiCard onStat={openStat} label="Positive Replies" value={fmtInt(repliesN)} />
                    <KpiCard onStat={openStat} label="Positive Reply Rate" value={sent > 0 ? fmtPct((repliesN / sent) * 100) : "—"} accent />
                    <KpiCard onStat={openStat} label="Cost per Positive Reply" value={per(repliesN)} />
                    <KpiCard onStat={openStat} label="Bookings" value={fmtInt(bookings)} />
                    <KpiCard onStat={openStat} label="Reply → Booking Rate" value={repliesN > 0 ? fmtPct((bookings / repliesN) * 100) : "—"} accent />
                    <KpiCard onStat={openStat} label="Cost per Booking" value={per(bookings)} />
                    <KpiCard onStat={openStat} label="Shows" value={fmtInt(metrics.shows)} accent />
                    <KpiCard onStat={openStat} label="Cost per Show" value={per(metrics.shows)} />
                    <KpiCard onStat={openStat} label="Closes" value={fmtInt(metrics.closes)} />
                    <KpiCard onStat={openStat} label="Closing Rate" value={metrics.shows > 0 ? fmtPct(metrics.close_rate) : "—"} accent />
                    <KpiCard onStat={openStat} label="Cost per Acquisition" value={per(metrics.closes)} />
                  </div>
                </section>

                <div style={{ borderTop: "1px solid rgba(0,0,0,0.081)" }} />

                <SmsPayout startDate={viewStart} endDate={viewEnd} />
              </div>
              );
            })() : metrics && inTomsi ? (() => {
              const cash = b2bKpis?.cash_collected ?? 0;
              const selfBooked = b2bKpis?.self_booked ?? 0, teamBooked = b2bKpis?.team_booked ?? 0;
              const bookedByKnown = selfBooked + teamBooked > 0;
              // Leads we had to call to book, as a share of leads that didn't book themselves.
              const callable = Math.max(metrics.new_leads - selfBooked, 0);
              const leadBookingRate = bookedByKnown && callable > 0 ? (teamBooked / callable) * 100 : null;
              const bookingLeads = b2bKpis?.booking_leads ?? 0;
              const nonBookingLeads = b2bKpis ? b2bKpis.non_booking_leads : Math.max(0, metrics.new_leads - metrics.booked_appointments);
              // Even, gap-free grid: cards flow edge to edge and the last row stretches to fill.
              const openStat = (label: string, value: string) => setStatOpen({ label, value });
              const statNumbers: StatNumbers = {
                ad_spend: metrics.ad_spend, leads: metrics.new_leads,
                booked_pending: metrics.booked_appointments,
                total_booked: metrics.total_booked_appointments ?? metrics.booked_appointments,
                shows: metrics.shows, no_shows: metrics.no_shows, closes: metrics.closes,
                revenue: metrics.total_revenue ?? 0, cash,
                spam_leads: metrics.spam_leads ?? 0, spam_appointments: metrics.spam_appointments ?? 0,
                dials: metrics.outbound_dials, pickups: metrics.pickups, conversations: metrics.conversations,
                callbacks: metrics.callbacks, speed_to_lead_min: metrics.speed_to_lead_min,
                self_booked: selfBooked, team_booked: teamBooked,
                booking_leads: bookingLeads, non_booking_leads: nonBookingLeads,
                b2b_leads: b2bKpis?.leads ?? metrics.new_leads,
                landing_visits: b2bKpis?.landing_visits ?? 0, calendar_visits: b2bKpis?.calendar_visits ?? 0,
                bookings: b2bKpis?.bookings ?? 0, precall_views: b2bKpis?.precall_views ?? 0, vsl_views: b2bKpis?.vsl_views ?? 0,
                no_closes: b2bKpis?.no_closes ?? 0, follow_ups: b2bKpis?.follow_ups ?? 0,
              };
              const EVEN = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 } as React.CSSProperties;
              return (
              <div className="space-y-8 max-w-7xl">
                {statOpen && (
                  <StatSourceModal label={statOpen.label} value={statOpen.value} numbers={statNumbers}
                    startDate={viewStart} endDate={viewEnd} channel="ads" onClose={() => setStatOpen(null)} />
                )}
                <section>
                  <h2 className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "#949494" }}>Overview</h2>
                  <div style={EVEN}>
                    <KpiCard onStat={openStat} label="Ad Spend" value={fmt$(metrics.ad_spend)} />
                    <KpiCard onStat={openStat} label="Leads" value={fmtInt(metrics.new_leads)} />
                    <KpiCard onStat={openStat} label="Booking Leads" value={fmtInt(bookingLeads)} />
                    <KpiCard onStat={openStat} label="Non-Booking Leads" value={fmtInt(nonBookingLeads)} />
                    <KpiCard onStat={openStat} label="Demos Booked" value={fmtInt(metrics.total_booked_appointments ?? metrics.booked_appointments)} />
                    <KpiCard onStat={openStat} label="Demo Booking Rate" value={fmtPct(metrics.total_appt_booking_rate ?? metrics.appt_booking_rate)} accent />
                    <KpiCard onStat={openStat} label="Demos To Take Place" value={fmtInt(metrics.total_appts_to_take_place ?? metrics.appts_to_take_place)} />
                    <KpiCard onStat={openStat} label="Shows" value={fmtInt(metrics.shows)} accent />
                    <KpiCard onStat={openStat} label="No Shows" value={fmtInt(metrics.no_shows)} />
                    <KpiCard onStat={openStat} label="Show Rate" value={fmtPct(metrics.show_pct)} accent />
                    <KpiCard onStat={openStat} label="CPL" value={metrics.new_leads > 0 ? fmt$(metrics.cpl) : "—"} />
                    <KpiCard onStat={openStat} label="CP Demo Booked" value={(metrics.total_booked_appointments ?? 0) > 0 ? fmt$(metrics.total_cp_appt ?? 0) : "—"} />
                    <KpiCard onStat={openStat} label="CP Demo Shown" value={metrics.shows > 0 ? fmt$(metrics.ad_spend / metrics.shows) : "—"} />
                    <KpiCard onStat={openStat} label="CAC" value={metrics.closes > 0 ? fmt$(metrics.ad_spend / metrics.closes) : "—"} />
                    <KpiCard onStat={openStat} label="Close Rate" value={metrics.shows > 0 ? fmtPct(metrics.close_rate) : "—"} accent />
                    <KpiCard onStat={openStat} label="No Closes" value={fmtInt(b2bKpis?.no_closes ?? 0)} />
                    <KpiCard onStat={openStat} label="Follow Ups" value={fmtInt(b2bKpis?.follow_ups ?? 0)} />
                    <KpiCard onStat={openStat} label="Cash Collected" value={cash > 0 ? fmt$(cash) : "—"} accent />
                    <KpiCard onStat={openStat} label="ROAS" value={metrics.ad_spend > 0 && cash > 0 ? `${(cash / metrics.ad_spend).toFixed(2)}x` : "—"} accent />
                    {/* ROI needs revenue generated — arrives with the payment tracker. */}
                    <KpiCard onStat={openStat} label="ROI" value={metrics.ad_spend > 0 && cash > 0 ? `${(metrics.roi * 100).toFixed(0)}%` : "—"} />
                    <KpiCard onStat={openStat} label="Fake Leads" value={fmtInt(metrics.spam_leads ?? 0)} />
                    <KpiCard onStat={openStat} label="Fake Demos" value={fmtInt(metrics.spam_appointments ?? 0)} />
                  </div>
                </section>

                <div style={{ borderTop: "1px solid rgba(0,0,0,0.081)" }} />

                <section>
                  <h2 className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "#949494" }}>Calling Stats</h2>
                  <div style={EVEN}>
                    <KpiCard onStat={openStat} label="Speed To Lead (Min)" value={fmtDec(metrics.speed_to_lead_min)} />
                    <KpiCard onStat={openStat} label="Outbound Dials" value={fmtInt(metrics.outbound_dials)} />
                    <KpiCard onStat={openStat} label="Dials Per Lead" value={fmtDec(metrics.dials_per_lead)} />
                    <KpiCard onStat={openStat} label="Pickups (45s+)" value={fmtInt(metrics.pickups)} />
                    <KpiCard onStat={openStat} label="Pick Up Rate" value={fmtPct(metrics.pickup_pct)} accent />
                    <KpiCard onStat={openStat} label="Conversations (2m+)" value={fmtInt(metrics.conversations)} />
                    <KpiCard onStat={openStat} label="Conversation Rate" value={fmtPct(metrics.conversation_pct)} />
                    <KpiCard onStat={openStat} label="Callback Requests" value={fmtInt(metrics.callbacks)} />
                    <KpiCard onStat={openStat} label="Callback Rate" value={fmtPct(metrics.cb_pct)} />
                    <KpiCard onStat={openStat} label="Leads To Call" value={fmtInt(Math.max(0, metrics.new_leads - selfBooked))} />
                    <KpiCard onStat={openStat} label="Hand-Booked Demos" value={bookedByKnown ? fmtInt(teamBooked) : "—"} />
                    <KpiCard onStat={openStat} label="Lead Demo Booking Rate" value={leadBookingRate != null ? fmtPct(leadBookingRate) : "—"} accent />
                  </div>
                </section>

                <div style={{ borderTop: "1px solid rgba(0,0,0,0.081)" }} />

                <section>
                  <h2 className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "#949494" }}>Funnel Stats</h2>
                  <div style={EVEN}>
                    <KpiCard onStat={openStat} label="Landing Page Visits" value={fmtInt(b2bKpis?.landing_visits ?? 0)} />
                    <KpiCard onStat={openStat} label="Calendar Page Visits" value={fmtInt(b2bKpis?.calendar_visits ?? 0)} />
                    <KpiCard onStat={openStat} label="Bookings" value={fmtInt(b2bKpis?.bookings ?? 0)} />
                    <KpiCard onStat={openStat} label="Landing → Calendar Rate" value={b2bKpis?.landing_visits ? fmtPct(b2bKpis.landing_to_calendar ?? 0) : "—"} accent />
                    <KpiCard onStat={openStat} label="Calendar → Booking Rate" value={b2bKpis?.calendar_visits ? fmtPct(b2bKpis.calendar_to_booking ?? 0) : "—"} accent />
                    <KpiCard onStat={openStat} label="Landing → Booking Rate" value={b2bKpis?.landing_visits ? fmtPct(b2bKpis.landing_to_booking) : "—"} accent
                      note={b2bKpis?.landing_visits
                        ? (b2bKpis.landing_to_booking >= 5
                            ? { text: "On target · KPI 5%+", color: "#15803d" }
                            : { text: "Below KPI · 5% minimum", color: "#b91c1c" })
                        : undefined} />
                    <KpiCard onStat={openStat} label="Lead Page Conversion" value={b2bKpis?.landing_visits ? fmtPct(b2bKpis.lead_page_conversion) : "—"} accent />
                    <KpiCard onStat={openStat} label="Lead Booking Rate" value={metrics.new_leads ? fmtPct(b2bKpis?.lead_booking_rate_funnel ?? 0) : "—"} accent />
                    <KpiCard onStat={openStat} label="Pre-Call Views" value={fmtInt(b2bKpis?.precall_views ?? 0)} />
                    <KpiCard onStat={openStat} label="Pre-Call View Rate" value={b2bKpis?.bookings ? fmtPct(b2bKpis.precall_view_rate) : "—"} accent />
                    <KpiCard onStat={openStat} label="Pre-Call 25%+" value={b2bKpis?.bookings ? fmtPct(b2bKpis.precall_25_rate) : "—"} />
                    <KpiCard onStat={openStat} label="Pre-Call 50%+" value={b2bKpis?.bookings ? fmtPct(b2bKpis.precall_50_rate) : "—"} />
                    <KpiCard onStat={openStat} label="Pre-Call 75%+" value={b2bKpis?.bookings ? fmtPct(b2bKpis.precall_75_rate) : "—"} />
                    <KpiCard onStat={openStat} label="Pre-Call 100%" value={b2bKpis?.bookings ? fmtPct(b2bKpis.precall_100_rate) : "—"} />
                    <KpiCard onStat={openStat} label="VSL Views" value={fmtInt(b2bKpis?.vsl_views ?? 0)} />
                    <KpiCard onStat={openStat} label="VSL View Rate" value={b2bKpis?.bookings ? fmtPct(b2bKpis.vsl_view_rate) : "—"} accent />
                    <KpiCard onStat={openStat} label="VSL 25%+" value={b2bKpis?.bookings ? fmtPct(b2bKpis.vsl_25_rate) : "—"} />
                    <KpiCard onStat={openStat} label="VSL 50%+" value={b2bKpis?.bookings ? fmtPct(b2bKpis.vsl_50_rate) : "—"} />
                    <KpiCard onStat={openStat} label="VSL 75%+" value={b2bKpis?.bookings ? fmtPct(b2bKpis.vsl_75_rate) : "—"} />
                    <KpiCard onStat={openStat} label="VSL 100%" value={b2bKpis?.bookings ? fmtPct(b2bKpis.vsl_100_rate) : "—"} />
                  </div>
                </section>

                <div style={{ borderTop: "1px solid rgba(0,0,0,0.081)" }} />

                <section>
                  <h2 className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "#949494" }}>Show &amp; Close by Watch Behaviour</h2>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {([["Pre-Call", b2bKpis?.correlation?.precall_watched, b2bKpis?.correlation?.precall_not, b2bKpis?.correlation?.precall_depth],
                       ["VSL", b2bKpis?.correlation?.vsl_watched, b2bKpis?.correlation?.vsl_not, b2bKpis?.correlation?.vsl_depth]] as const).map(([title, watched, not, depth]) => (
                      <div key={title} className="rounded-2xl overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.07)", background: "#fff" }}>
                        <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
                          <thead><tr style={{ background: "#fafafa" }}>
                            <th className="text-left px-3 py-2 text-[10px] font-bold uppercase tracking-wide" style={{ color: "#6b6b6b" }}>{title}</th>
                            <th className="text-right px-3 py-2 text-[10px] font-bold uppercase" style={{ color: "#6b6b6b" }}>Demos</th>
                            <th className="text-right px-3 py-2 text-[10px] font-bold uppercase" style={{ color: "#6b6b6b" }}>Show Rate</th>
                            <th className="text-right px-3 py-2 text-[10px] font-bold uppercase" style={{ color: "#6b6b6b" }}>Close Rate</th>
                          </tr></thead>
                          <tbody>
                            {([["Watched", watched],["Didn't watch", not],["25%+", depth?.d25],["50%+", depth?.d50],["75%+", depth?.d75],["100%", depth?.d100]] as const).map(([lbl, c]) => (
                              <tr key={lbl} style={{ borderTop: "1px solid rgba(0,0,0,0.05)" }}>
                                <td className="px-3 py-2" style={{ color: "#111" }}>{lbl}</td>
                                <td className="text-right px-3 py-2" style={{ color: "#4a4a4a" }}>{c ? fmtInt(c.booked) : "—"}</td>
                                <td className="text-right px-3 py-2" style={{ color: "#111" }}>{c && c.booked ? fmtPct(c.show_rate) : "—"}</td>
                                <td className="text-right px-3 py-2" style={{ color: "#111" }}>{c && c.booked ? fmtPct(c.close_rate) : "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                </section>

                <div style={{ borderTop: "1px solid rgba(0,0,0,0.081)" }} />

                <section>
                  <h2 className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "#949494" }}>Campaigns</h2>
                  {lockClientId && <CampaignOverview key="tomsi-dash" startDate={viewStart} endDate={viewEnd} clientId={lockClientId} />}
                </section>
              </div>
              );
            })() : metrics ? (
              <div className="space-y-8 max-w-7xl">
                <section>
                  <h2 className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "#949494" }}>KPIs</h2>
                  {channel === "sms" ? (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
                        <KpiCard label="SMS Sent" value={fmtInt(metrics.sms_sent ?? 0)} />
                        <KpiCard label="New Leads" value={fmtInt(metrics.new_leads)} />
                        <KpiCard label="Booked Appointments" value={fmtInt(metrics.booked_appointments)} />
                        <KpiCard label="Appt Booking Rate" value={fmtPct(metrics.appt_booking_rate)} />
                        <KpiCard label="Appts To Take Place" value={fmtInt(metrics.appts_to_take_place)} />
                        <KpiCard label="Shows" value={fmtInt(metrics.shows)} accent />
                        <KpiCard label="No Shows" value={fmtInt(metrics.no_shows)} />
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mt-3">
                        <KpiCard label="Cost per SMS Sent" value={`$${(metrics.sms_cost_per_message ?? 0).toFixed(3)}`} />
                        <KpiCard label="CPL" value={metrics.new_leads > 0 ? fmt$(metrics.cpl) : "—"} />
                        <KpiCard label="CP Appointment" value={metrics.booked_appointments > 0 ? fmt$(metrics.cp_appt) : "—"} />
                        <KpiCard label="CPS" value={metrics.shows > 0 ? fmt$(metrics.cps) : "—"} />
                        <KpiCard label="Show Rate" value={fmtPct(metrics.show_pct)} accent />
                        <KpiCard label="Total SMS Cost" value={fmt$(metrics.sms_cost ?? 0)} />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        <KpiCard label="New Leads" value={fmtInt(metrics.new_leads)} />
                        <KpiCard label="Booked Appointments" value={fmtInt(metrics.booked_appointments)} />
                        <KpiCard label="Appt Booking Rate" value={fmtPct(metrics.appt_booking_rate)} />
                        <KpiCard label="Appts To Take Place" value={fmtInt(metrics.appts_to_take_place)} />
                        <KpiCard label="Shows" value={fmtInt(metrics.shows)} accent />
                        <KpiCard label="No Shows" value={fmtInt(metrics.no_shows)} />
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-3">
                        <KpiCard label="Ad Spend" value={fmt$(metrics.ad_spend)} />
                        <KpiCard label="CPL" value={fmt$(metrics.cpl)} />
                        <KpiCard label="CP Appointment" value={fmt$(metrics.cp_appt)} />
                        <KpiCard label="CPS" value={fmt$(metrics.cps)} />
                        <KpiCard label="Show Rate" value={fmtPct(metrics.show_pct)} accent />
                      </div>
                    </>
                  )}
                  {metrics.closes > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-3">
                      <KpiCard label="Closed Jobs" value={fmtInt(metrics.closes)} accent />
                      <KpiCard label="Close Rate" value={fmtPct(metrics.close_rate)} />
                      <KpiCard label="Avg Project Revenue" value={fmt$(metrics.avg_project_revenue)} accent />
                      <KpiCard label="Cost per Closed Job" value={fmt$(metrics.cost_per_close)} />
                      <KpiCard label="Return Investment" value={`${fmtDec(metrics.roi)}x`} accent />
                    </div>
                  )}
                </section>

                <div style={{ borderTop: "1px solid rgba(0,0,0,0.081)" }} />

                <section>
                  <h2 className="text-xs font-bold uppercase tracking-widest mb-4" style={{ color: "#949494" }}>Calling Stats</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                    <KpiCard label="Speed To Lead (Min)" value={fmtDec(metrics.speed_to_lead_min)} />
                    <KpiCard label="Outbound Dials" value={fmtInt(metrics.outbound_dials)} />
                    <KpiCard label="Dials Per Lead" value={fmtDec(metrics.dials_per_lead)} />
                    <KpiCard label="Pickups (45s+)" value={fmtInt(metrics.pickups)} />
                    <KpiCard label="Pick Up Rate" value={fmtPct(metrics.pickup_pct)} accent />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                    <KpiCard label="Conversations (2m+)" value={fmtInt(metrics.conversations)} />
                    <KpiCard label="Conversation Rate" value={fmtPct(metrics.conversation_pct)} />
                    <KpiCard label="Callback Requests" value={fmtInt(metrics.callbacks)} />
                    <KpiCard label="Callback Rate" value={fmtPct(metrics.cb_pct)} />
                  </div>
                </section>
              </div>
            ) : null
          )}

          {/* ── Raw Data Tables ── */}
          {isRaw && (
            <RawDataTable
              key={inTomsi ? "tomsi" : "clients"}
              type={view as "leads" | "dials" | "appointments" | "speed_to_lead" | "ad_spend"}
              clients={viewClients}
              preset={viewPreset}
              startDate={viewStart}
              endDate={viewEnd}
              lockClientId={lockClientId}
            />
          )}

          {/* ── Heat Maps ── */}
          {view === "heatmap_show"   && <HeatMap b2b={inTomsi} type="show_rate"    startDate={heatmapStart} endDate={heatmapEnd} clientId={lockClientId ?? (heatmapClientId !== "__live__" ? heatmapClientId || undefined : undefined)} liveOnly={!lockClientId && heatmapClientId === "__live__"} />}
          {view === "heatmap_pickup" && <HeatMap type="pickup_rate"  startDate={heatmapStart} endDate={heatmapEnd} clientId={lockClientId ?? (heatmapClientId !== "__live__" ? heatmapClientId || undefined : undefined)} liveOnly={!lockClientId && heatmapClientId === "__live__"} />}
          {view === "heatmap_leads"  && <HeatMap type="new_leads"    startDate={heatmapStart} endDate={heatmapEnd} clientId={lockClientId ?? (heatmapClientId !== "__live__" ? heatmapClientId || undefined : undefined)} liveOnly={!lockClientId && heatmapClientId === "__live__"} />}

          {/* ── Agent Stats ── */}
          {view === "agent_stats" && (
            <AgentStats
              clients={publicClients}
              preset={preset}
              startDate={dateStart}
              endDate={dateEnd}
            />
          )}

          {/* ── Agent Scorecards ── */}
          {view === "agent_scorecards" && (
            <AgentScorecards clients={publicClients} startDate={dateStart} endDate={dateEnd} />
          )}

          {/* ── Call Recordings ── */}
          {view === "recordings" && (
            <RecordingBrowser clients={publicClients} startDate={dateStart} endDate={dateEnd} />
          )}

          {/* ── Goal Tracker ── */}
          {view === "goals" && (
            <GoalTracker key={inTomsi ? "tomsi" : "clients"} clients={viewClients} startDate={viewStart} endDate={viewEnd} lockClientId={lockClientId} />
          )}

          {/* ── Campaign Overview (all clients) ── */}
          {view === "campaign_overview" && (!inTomsi || lockClientId) && (
            <CampaignOverview key={inTomsi ? "tomsi" : "clients"} startDate={viewStart} endDate={viewEnd} clientId={lockClientId} />
          )}

          {/* ── Admin ── */}
          {view === "admin_agents"  && <AgentAdmin />}
          {view === "admin_clients" && <ClientRoster />}
          {view === "schedule"      && <SetterSchedule clients={publicClients} />}
          {view === "zip_tool" && topSection === "tools" && <ZipTool />}
          {view === "task_board" && topSection === "tools" && <TaskBoard />}
          {view === "lift_tracker" && topSection === "tools" && <HealthTracker />}
          {view === "sales_tracker" && inTomsi && <SalesTracker />}
          {view === "funnels" && inTomsi && <Funnels />}

          </>)}

        </main>
      </div>
    </div>
  );
}
