export const HEALTH_STATUSES = ["new", "active", "engaged", "at_risk", "inactive", "reactivated", "vip"] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];

export const HEALTH_META: Record<HealthStatus, { label: string; description: string; className: string }> = {
  new: {
    label: "New",
    description: "Added recently and still within the new-customer window.",
    className: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  },
  active: {
    label: "Active",
    description: "Purchased or visited within your at-risk threshold.",
    className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  },
  engaged: {
    label: "Engaged",
    description: "Active and interacted with your business recently.",
    className: "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300",
  },
  at_risk: {
    label: "At risk",
    description: "Has not purchased for longer than your at-risk threshold.",
    className: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  },
  inactive: {
    label: "Inactive",
    description: "Has not purchased for longer than your inactivity threshold.",
    className: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300",
  },
  reactivated: {
    label: "Reactivated",
    description: "Returned after being inactive.",
    className: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  },
  vip: {
    label: "VIP",
    description: "Meets your VIP lifetime-value or purchase-count rule.",
    className: "bg-yellow-100 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-300",
  },
};

export function isHealthStatus(v: string): v is HealthStatus {
  return (HEALTH_STATUSES as readonly string[]).includes(v);
}
