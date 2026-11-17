import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export function Pagination({
  page,
  pageSize,
  total,
  basePath,
  params,
}: {
  page: number;
  pageSize: number;
  total: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const makeHref = (target: number) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value) search.set(key, value);
    });
    search.set("page", String(target));
    return `${basePath}?${search.toString()}`;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Halaman">
      <p className="tabular text-muted">
        Menampilkan {from} sampai {to} dari {total} data
      </p>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link href={makeHref(page - 1)} className={buttonClass("secondary", "sm")}>
            Halaman sebelumnya
          </Link>
        ) : (
          <span className={buttonClass("secondary", "sm", "opacity-50")} aria-disabled="true">
            Halaman sebelumnya
          </span>
        )}
        <span className="tabular text-muted">
          {page} / {lastPage}
        </span>
        {page < lastPage ? (
          <Link href={makeHref(page + 1)} className={buttonClass("secondary", "sm")}>
            Halaman berikutnya
          </Link>
        ) : (
          <span className={buttonClass("secondary", "sm", "opacity-50")} aria-disabled="true">
            Halaman berikutnya
          </span>
        )}
      </div>
    </nav>
  );
}
