import { cn } from "@/lib/cn";
import type { Tone } from "@/lib/clinical";

const TONES: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  neutral: "bg-slate-soft text-muted",
};

export function StatusChip({ tone = "neutral", label, className }: { tone?: Tone; label: string; className?: string }) {
  return (
    <span className={cn("inline-block rounded-md px-2 py-0.5 text-sm font-medium whitespace-nowrap", TONES[tone], className)}>
      {label}
    </span>
  );
}
