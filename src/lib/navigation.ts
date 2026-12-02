import type { Permission } from "@/lib/permissions";

export type NavIcon =
  | "overview"
  | "customers"
  | "segments"
  | "tasks"
  | "automation"
  | "occasions"
  | "campaigns"
  | "messages"
  | "appointments"
  | "loyalty"
  | "feedback"
  | "ai"
  | "analytics"
  | "integrations"
  | "team"
  | "settings";

export type NavItem = { href: string; label: string; icon: NavIcon; permission?: Permission };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { href: "/overview", label: "Overview", icon: "overview" },
      { href: "/customers", label: "Customers", icon: "customers", permission: "customers.read" },
      { href: "/segments", label: "Customer Segments", icon: "segments", permission: "segments.read" },
      { href: "/tasks", label: "Follow-up Tasks", icon: "tasks", permission: "tasks.read" },
    ],
  },
  {
    label: "Engage",
    items: [
      { href: "/automations", label: "Automation", icon: "automation", permission: "automations.read" },
      { href: "/occasions", label: "Birthdays & Occasions", icon: "occasions", permission: "customers.read_all" },
      { href: "/campaigns", label: "Campaigns", icon: "campaigns", permission: "campaigns.read" },
      { href: "/messages", label: "Communication Centre", icon: "messages", permission: "messages.read" },
      { href: "/appointments", label: "Appointments", icon: "appointments", permission: "appointments.read" },
    ],
  },
  {
    label: "Grow",
    items: [
      { href: "/loyalty", label: "Loyalty & Retention", icon: "loyalty", permission: "loyalty.read" },
      { href: "/feedback", label: "Feedback & Reviews", icon: "feedback", permission: "feedback.read" },
      { href: "/assistant", label: "AI Assistant", icon: "ai", permission: "ai.use" },
      { href: "/analytics", label: "Analytics & Reports", icon: "analytics", permission: "analytics.read" },
    ],
  },
  {
    label: "Manage",
    items: [
      { href: "/integrations", label: "Integrations", icon: "integrations", permission: "integrations.read" },
      { href: "/team", label: "Team", icon: "team", permission: "team.read" },
      { href: "/settings", label: "Settings", icon: "settings", permission: "settings.manage" },
    ],
  },
];
