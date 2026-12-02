import { cn } from "@/lib/utils";

/** CustomerLoop mark: an open loop with a returning arrow — customers coming back. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <path
        d="M21.5 11.2A7 7 0 1 0 23 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        className="text-primary-foreground"
      />
      <path
        d="M23.6 8.4 23 12.4l-4-.9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-primary-foreground"
      />
      <circle cx="16" cy="16" r="2.2" className="fill-primary-foreground" />
    </svg>
  );
}

export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark />
      {withText && <span className="text-[1.05rem]">CustomerLoop</span>}
    </span>
  );
}
