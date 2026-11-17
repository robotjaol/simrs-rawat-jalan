import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold">Halaman tidak ditemukan</h1>
      <p className="mt-2 text-sm text-muted">Alamat yang dibuka tidak tersedia atau datanya sudah dipindahkan.</p>
      <Link href="/dashboard" className={buttonClass("primary", "md", "mt-6")}>
        Buka dashboard
      </Link>
    </div>
  );
}
