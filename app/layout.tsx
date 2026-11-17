import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree";
import "./globals.css";
import { ToastProvider } from "@/components/toast";
import { hospital } from "@/lib/env";

export const metadata: Metadata = {
  title: { default: `SIMRS Rawat Jalan | ${hospital.name}`, template: `%s | SIMRS Rawat Jalan` },
  description: "Sistem informasi manajemen rumah sakit untuk layanan rawat jalan.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
