import Link from "next/link";
import { cn } from "@/lib/cn";

export function StatCard({
  label,
  value,
  href,
  tone = "neutral",
  hint,
}: {
  label: string;
  value: string | number;
  href?: string;
  tone?: "neutral" | "warn" | "ok";
  hint?: string;
}) {
  const body = (
    <div
      className={cn(
        "rounded-lg border border-line bg-surface p-4 shadow-soft transition-colors",
        href && "hover:border-line-strong",
        tone === "warn" && "border-l-4 border-l-warn",
        tone === "ok" && "border-l-4 border-l-ok",
      )}
    >
      <p className="text-sm text-muted">{label}</p>
      <p className="tabular mt-1 text-2xl font-semibold">{value}</p>
      {hint ? <p className="mt-1 text-sm text-muted">{hint}</p> : null}
    </div>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}
