"use client";

import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold">Halaman belum dapat dimuat</h1>
      <p className="mt-2 text-sm text-muted">
        Terjadi kendala di server. Data Anda tidak berubah. Muat ulang halaman, atau salin kode galat untuk tim IT.
      </p>
      <div className="mt-6 flex gap-2">
        <Button variant="primary" onClick={reset}>
          Muat ulang halaman
        </Button>
        <Button variant="secondary" onClick={() => navigator.clipboard?.writeText(error.digest ?? error.message)}>
          Salin kode galat
        </Button>
      </div>
    </div>
  );
}
