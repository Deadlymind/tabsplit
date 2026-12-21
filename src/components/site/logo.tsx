import Link from "next/link";
import { cn } from "@/lib/utils";

/** A till receipt cut down the middle, one half slipped lower than the other. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <path d="M7.5 6.5h7.25v17.5l-1.81-1.6-1.81 1.6-1.82-1.6-1.81 1.6z" className="fill-brand-foreground" />
      <path d="M17.25 8.5h7.25V26l-1.81-1.6-1.81 1.6-1.82-1.6-1.81 1.6z" className="fill-brand-foreground" />
      <path d="M9.6 10.4h3.1M9.6 13.6h3.1M9.6 16.8h1.8M19.3 12.4h3.1M19.3 15.6h3.1M19.3 18.8h1.8" className="stroke-brand" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link translate="no" href="/" className={cn("flex items-center gap-2 font-heading text-[17px] font-extrabold tracking-tight", className)}>
      <LogoMark />
      <span>
        Tab<span className="rounded-[5px] bg-brand px-1 py-px text-brand-foreground">Split</span>
      </span>
    </Link>
  );
}
