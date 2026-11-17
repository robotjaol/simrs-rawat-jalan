// config for generic master CRUD
export type MasterField = {
  name: string;
  label: string;
  type: "text" | "number" | "select" | "checkbox";
  required?: boolean;
  options?: { value: string; label: string }[];
  help?: string;
  nullable?: boolean;
  step?: string;
};

export type MasterEntity = {
  key: string;
  title: string;
  table: string;
  idField: string;
  orderBy: string;
  description: string;
  fields: MasterField[];
  listColumns: { name: string; label: string; format?: "rupiah" | "bool" | "percent" }[];
};

export const MASTER_ENTITIES: MasterEntity[] = [
  {
    key: "poli",
    title: "Poli",
    table: "polis",
    idField: "id",
    orderBy: "name",
    description: "Unit layanan rawat jalan, tarif konsultasi, dan awalan nomor antrean.",
    fields: [
      { name: "code", label: "Kode", type: "text", required: true, help: "Huruf besar atau angka, contoh UMUM" },
      { name: "name", label: "Nama poli", type: "text", required: true },
      { name: "queue_prefix", label: "Awalan antrean", type: "text", required: true, help: "Satu huruf besar, harus unik" },
      { name: "room", label: "Ruang", type: "text", nullable: true },
      { name: "consultation_fee", label: "Tarif konsultasi", type: "number", required: true },
      { name: "is_active", label: "Aktif", type: "checkbox" },
    ],
    listColumns: [
      { name: "code", label: "Kode" },
      { name: "name", label: "Nama" },
      { name: "queue_prefix", label: "Antrean" },
      { name: "consultation_fee", label: "Tarif", format: "rupiah" },
      { name: "is_active", label: "Aktif", format: "bool" },
    ],
  },
  {
    key: "penjamin",
    title: "Penjamin",
    table: "payers",
    idField: "id",
    orderBy: "name",
    description: "Cara pembayaran dan persentase biaya yang ditanggung penjamin.",
    fields: [
      { name: "name", label: "Nama penjamin", type: "text", required: true },
      {
        name: "payer_type",
        label: "Jenis",
        type: "select",
        required: true,
        options: [
          { value: "umum", label: "Umum" },
          { value: "bpjs", label: "BPJS" },
          { value: "asuransi", label: "Asuransi" },
          { value: "perusahaan", label: "Perusahaan" },
        ],
      },
      { name: "coverage_percent", label: "Ditanggung (persen)", type: "number", required: true, step: "0.01" },
      { name: "requires_member_no", label: "Wajib nomor kartu", type: "checkbox" },
      { name: "is_active", label: "Aktif", type: "checkbox" },
    ],
    listColumns: [
      { name: "name", label: "Nama" },
      { name: "payer_type", label: "Jenis" },
      { name: "coverage_percent", label: "Ditanggung", format: "percent" },
      { name: "is_active", label: "Aktif", format: "bool" },
    ],
  },
  {
    key: "layanan",
    title: "Tindakan dan layanan",
    table: "services",
    idField: "id",
    orderBy: "code",
    description: "Tarif tindakan medis dan layanan administrasi.",
    fields: [
      { name: "code", label: "Kode", type: "text", required: true },
      { name: "name", label: "Nama layanan", type: "text", required: true },
      {
        name: "category",
        label: "Kategori",
        type: "select",
        required: true,
        options: [
          { value: "tindakan", label: "Tindakan" },
          { value: "lainnya", label: "Lainnya" },
        ],
      },
      { name: "price", label: "Tarif", type: "number", required: true },
      { name: "is_active", label: "Aktif", type: "checkbox" },
    ],
    listColumns: [
      { name: "code", label: "Kode" },
      { name: "name", label: "Nama" },
      { name: "price", label: "Tarif", format: "rupiah" },
      { name: "is_active", label: "Aktif", format: "bool" },
    ],
  },
  {
    key: "tes-lab",
    title: "Jenis pemeriksaan laboratorium",
    table: "lab_tests",
    idField: "id",
    orderBy: "code",
    description: "Daftar tes, satuan, nilai rujukan, dan tarif.",
    fields: [
      { name: "code", label: "Kode", type: "text", required: true },
      { name: "name", label: "Nama pemeriksaan", type: "text", required: true },
      { name: "category", label: "Kategori", type: "text", required: true },
      { name: "specimen", label: "Spesimen", type: "text", nullable: true },
      { name: "unit", label: "Satuan", type: "text", nullable: true },
      { name: "ref_low", label: "Batas bawah", type: "number", nullable: true, step: "any" },
      { name: "ref_high", label: "Batas atas", type: "number", nullable: true, step: "any" },
      { name: "ref_text", label: "Teks nilai rujukan", type: "text", nullable: true },
      { name: "price", label: "Tarif", type: "number", required: true },
      { name: "is_active", label: "Aktif", type: "checkbox" },
    ],
    listColumns: [
      { name: "code", label: "Kode" },
      { name: "name", label: "Nama" },
      { name: "unit", label: "Satuan" },
      { name: "ref_text", label: "Rujukan" },
      { name: "price", label: "Tarif", format: "rupiah" },
      { name: "is_active", label: "Aktif", format: "bool" },
    ],
  },
  {
    key: "icd10",
    title: "Kode diagnosis ICD-10",
    table: "icd10_codes",
    idField: "code",
    orderBy: "code",
    description: "Daftar kode diagnosis yang dapat dipilih dokter.",
    fields: [
      { name: "code", label: "Kode ICD-10", type: "text", required: true },
      { name: "name", label: "Nama diagnosis", type: "text", required: true },
      { name: "is_active", label: "Aktif", type: "checkbox" },
    ],
    listColumns: [
      { name: "code", label: "Kode" },
      { name: "name", label: "Diagnosis" },
      { name: "is_active", label: "Aktif", format: "bool" },
    ],
  },
];

export function findEntity(key: string) {
  return MASTER_ENTITIES.find((entity) => entity.key === key);
}
