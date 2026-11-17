import type { Tone } from "@/lib/clinical";

export const VISIT_STATUS: Record<string, { label: string; tone: Tone }> = {
  menunggu: { label: "Menunggu", tone: "neutral" },
  dipanggil: { label: "Dipanggil", tone: "warn" },
  diperiksa: { label: "Diperiksa", tone: "ok" },
  selesai: { label: "Selesai", tone: "ok" },
  batal: { label: "Batal", tone: "bad" },
  tidak_hadir: { label: "Tidak hadir", tone: "bad" },
};

export const RX_STATUS: Record<string, { label: string; tone: Tone }> = {
  menunggu: { label: "Menunggu", tone: "neutral" },
  diproses: { label: "Diproses", tone: "warn" },
  diserahkan: { label: "Diserahkan", tone: "ok" },
  batal: { label: "Batal", tone: "bad" },
};

export const LAB_STATUS: Record<string, { label: string; tone: Tone }> = {
  dipesan: { label: "Dipesan", tone: "neutral" },
  diproses: { label: "Diproses", tone: "warn" },
  selesai: { label: "Selesai", tone: "ok" },
  batal: { label: "Batal", tone: "bad" },
};

export const INVOICE_STATUS: Record<string, { label: string; tone: Tone }> = {
  belum_bayar: { label: "Belum bayar", tone: "warn" },
  sebagian: { label: "Dibayar sebagian", tone: "warn" },
  lunas: { label: "Lunas", tone: "ok" },
  batal: { label: "Batal", tone: "bad" },
};

export const PAYMENT_METHODS: Record<string, string> = {
  tunai: "Tunai",
  transfer: "Transfer bank",
  kartu_debit: "Kartu debit",
  kartu_kredit: "Kartu kredit",
  qris: "QRIS",
};

export const FLAG_LABEL: Record<string, { label: string; tone: Tone }> = {
  normal: { label: "Normal", tone: "ok" },
  rendah: { label: "Rendah", tone: "warn" },
  tinggi: { label: "Tinggi", tone: "bad" },
};
