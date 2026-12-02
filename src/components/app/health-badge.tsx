import { HEALTH_META, isHealthStatus } from "@/lib/health";
import { cn } from "@/lib/utils";

export function HealthBadge({ status, className }: { status: string; className?: string }) {
  if (!isHealthStatus(status)) return null;
  const meta = HEALTH_META[status];
  return (
    <span
      title={meta.description}
      className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", meta.className, className)}
    >
      {meta.label}
    </span>
  );
}
