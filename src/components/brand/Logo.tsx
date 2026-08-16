import { cn } from "@/lib/utils";

/** SnapBrief mark: a brief sheet with a spark, drawn from design tokens. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-8", className)}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="1" y="1" width="30" height="30" rx="9" fill="currentColor" />
      <path
        d="M11 9.5h10M11 14h7"
        stroke="var(--color-primary-foreground)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M19.6 16.2l-6.4 7.6h4.2l-1 4.7 6.6-8h-4.3l0.9-4.3z"
        fill="var(--color-accent)"
      />
    </svg>
  );
}

export function Logo({
  className,
  showWordmark = true,
}: {
  className?: string;
  showWordmark?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="size-8 text-primary" />
      {showWordmark && (
        <span className="text-display text-lg font-semibold tracking-tight">SnapBrief</span>
      )}
    </span>
  );
}
