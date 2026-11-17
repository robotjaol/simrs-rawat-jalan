import Link from "next/link";
import { Search } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

type Hidden = Record<string, string | undefined>;

export function SearchBox({
  action,
  value,
  label = "Cari",
  placeholder,
  hidden = {},
  clearHref,
}: {
  action: string;
  value?: string;
  label?: string;
  placeholder?: string;
  hidden?: Hidden;
  clearHref?: string;
}) {
  return (
    <form action={action} method="get" role="search" className="flex flex-wrap items-end gap-2">
      {Object.entries(hidden).map(([key, val]) =>
        val ? <input key={key} type="hidden" name={key} value={val} /> : null,
      )}
      <div className="min-w-[220px] flex-1">
        <label htmlFor="q" className="mb-1 block text-sm font-medium">
          {label}
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            id="q"
            name="q"
            defaultValue={value}
            placeholder={placeholder}
            className="min-h-11 w-full rounded-md border border-line-strong bg-surface pr-3 pl-9 text-base"
          />
        </div>
      </div>
      <button type="submit" className={buttonClass("primary")}>
        Cari data
      </button>
      {value && clearHref ? (
        <Link href={clearHref} className={buttonClass("secondary")}>
          Hapus pencarian
        </Link>
      ) : null}
    </form>
  );
}
