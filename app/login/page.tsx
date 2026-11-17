import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { hospital } from "@/lib/env";
import { login } from "@/app/actions/auth";
import { ActionForm, Field, SubmitButton } from "@/components/form";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const session = await getSession();
  if (session) redirect(params.next && params.next.startsWith("/") && !params.next.startsWith("//") ? params.next : "/dashboard");

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6">
          <p className="text-sm text-muted">SIMRS Rawat Jalan</p>
          <h1 className="text-2xl font-semibold">{hospital.name}</h1>
        </div>
        <div className="rounded-lg border border-line bg-surface p-6 shadow-soft">
          <h2 className="mb-1 text-lg font-semibold">Masuk ke akun staf</h2>
          <p className="mb-5 text-sm text-muted">Gunakan email dan kata sandi yang diberikan administrator.</p>
          {params.error === "profil" ? (
            <p role="alert" className="mb-4 rounded-md border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
              Akun Anda belum aktif atau belum memiliki peran. Hubungi administrator untuk mengaktifkannya.
            </p>
          ) : null}
          <ActionForm action={login} className="space-y-4">
            <input type="hidden" name="next" value={params.next ?? ""} />
            <Field name="email" label="Email" type="email" required autoComplete="username" placeholder="nama@rs.co.id" />
            <Field name="password" label="Kata sandi" type="password" required autoComplete="current-password" />
            <SubmitButton pendingLabel="Memeriksa akun..." className="w-full">
              Masuk ke aplikasi
            </SubmitButton>
          </ActionForm>
        </div>
        <p className="mt-4 text-center text-sm text-muted">
          Papan antrean untuk ruang tunggu tersedia di{" "}
          <a className="font-medium text-accent underline" href="/antrean/display">
            halaman layar antrean
          </a>
          .
        </p>
      </div>
    </div>
  );
}
