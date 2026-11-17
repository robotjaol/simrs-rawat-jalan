export const ROLES = ["admin", "registrasi", "dokter", "perawat", "apoteker", "analis_lab", "kasir"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Administrator",
  registrasi: "Petugas registrasi",
  dokter: "Dokter",
  perawat: "Perawat",
  apoteker: "Apoteker",
  analis_lab: "Analis laboratorium",
  kasir: "Kasir",
};

export type NavItem = {
  href: string;
  label: string;
  icon: string;
  roles: Role[];
  group: "utama" | "klinis" | "penunjang" | "admin";
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "layout", roles: [...ROLES], group: "utama" },
  { href: "/registrasi", label: "Registrasi kunjungan", icon: "clipboard", roles: ["registrasi", "admin"], group: "utama" },
  { href: "/pasien", label: "Data pasien", icon: "users", roles: ["registrasi", "admin", "dokter", "perawat"], group: "utama" },
  { href: "/antrean", label: "Antrean", icon: "list", roles: ["registrasi", "perawat", "dokter", "admin"], group: "utama" },
  { href: "/pemeriksaan", label: "Pemeriksaan", icon: "stethoscope", roles: ["dokter", "perawat", "admin"], group: "klinis" },
  { href: "/rekam-medis", label: "Rekam medis", icon: "file", roles: ["dokter", "perawat", "admin"], group: "klinis" },
  { href: "/farmasi", label: "Resep farmasi", icon: "pill", roles: ["apoteker", "admin"], group: "penunjang" },
  { href: "/farmasi/stok", label: "Stok obat", icon: "package", roles: ["apoteker", "admin"], group: "penunjang" },
  { href: "/laboratorium", label: "Laboratorium", icon: "flask", roles: ["analis_lab", "dokter", "admin"], group: "penunjang" },
  { href: "/billing", label: "Billing dan pembayaran", icon: "receipt", roles: ["kasir", "registrasi", "admin"], group: "penunjang" },
  { href: "/laporan", label: "Laporan", icon: "chart", roles: ["admin", "kasir"], group: "penunjang" },
  { href: "/admin/pengguna", label: "Pengguna", icon: "user-cog", roles: ["admin"], group: "admin" },
  { href: "/admin/master", label: "Data master", icon: "database", roles: ["admin"], group: "admin" },
  { href: "/admin/jadwal", label: "Jadwal dokter", icon: "calendar", roles: ["admin"], group: "admin" },
  { href: "/admin/audit", label: "Jejak audit", icon: "scroll", roles: ["admin"], group: "admin" },
];

export const GROUP_LABEL: Record<NavItem["group"], string> = {
  utama: "Layanan depan",
  klinis: "Klinis",
  penunjang: "Penunjang dan keuangan",
  admin: "Administrasi",
};

export function navForRole(role: Role) {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function canAccess(role: Role, roles: readonly Role[]) {
  return roles.includes(role);
}
