import { z } from "zod";
import { ROLES } from "@/lib/rbac";

const required = (label: string) => z.string().trim().min(1, `${label} wajib diisi`);

const optionalText = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : null));

function numberFrom(text: string | undefined) {
  if (text === undefined || text.trim() === "") return null;
  const normalized = text.trim().replace(/\./g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isNaN(parsed) ? Number.NaN : parsed;
}

// plain decimals such as 36.5 or 36,5
function decimalFrom(text: string | undefined) {
  if (text === undefined || text.trim() === "") return null;
  const parsed = Number(text.trim().replace(",", "."));
  return Number.isNaN(parsed) ? Number.NaN : parsed;
}

export function optionalNumber(label: string, min: number, max: number, decimal = false) {
  return z
    .string()
    .optional()
    .transform((value, ctx) => {
      const parsed = decimal ? decimalFrom(value) : numberFrom(value);
      if (parsed === null) return null;
      if (Number.isNaN(parsed) || parsed < min || parsed > max) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${label} harus antara ${min} dan ${max}` });
        return z.NEVER;
      }
      return parsed;
    });
}

export function requiredNumber(label: string, min: number, max: number) {
  return z.string().transform((value, ctx) => {
    const parsed = numberFrom(value);
    if (parsed === null || Number.isNaN(parsed) || parsed < min || parsed > max) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${label} harus antara ${min} dan ${max}` });
      return z.NEVER;
    }
    return parsed;
  });
}

const uuid = (label: string) => z.string().uuid(`${label} belum dipilih`);

export const loginSchema = z.object({
  email: required("Email").email("Masukkan email seperti nama@rs.co.id"),
  password: required("Kata sandi"),
});

export const patientSchema = z.object({
  full_name: required("Nama lengkap").min(2, "Nama minimal 2 karakter"),
  nik: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : null))
    .refine((value) => value === null || /^[0-9]{16}$/.test(value), "NIK harus 16 digit angka"),
  birth_place: optionalText,
  birth_date: required("Tanggal lahir").refine(
    (value) => !Number.isNaN(Date.parse(value)) && new Date(value) <= new Date(),
    "Tanggal lahir tidak boleh di masa depan",
  ),
  sex: z.enum(["L", "P"], { errorMap: () => ({ message: "Jenis kelamin belum dipilih" }) }),
  blood_type: z
    .string()
    .optional()
    .transform((value) => (value ? value : null))
    .refine((value) => value === null || ["A", "B", "AB", "O"].includes(value), "Golongan darah tidak dikenal"),
  marital_status: z
    .string()
    .optional()
    .transform((value) => (value ? value : null)),
  occupation: optionalText,
  address: required("Alamat"),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : null))
    .refine((value) => value === null || /^[0-9+\-\s]{8,16}$/.test(value), "Nomor telepon seperti 081234567890"),
  email: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : null))
    .refine((value) => value === null || z.string().email().safeParse(value).success, "Email seperti nama@domain.com"),
  emergency_name: optionalText,
  emergency_phone: optionalText,
  emergency_relation: optionalText,
  allergies: z.string().optional(),
  payer_id: z
    .string()
    .optional()
    .transform((value) => (value ? value : null)),
  payer_member_no: optionalText,
});

export const visitSchema = z.object({
  patient_id: uuid("Pasien"),
  poli_id: uuid("Poli"),
  doctor_id: uuid("Dokter"),
  payer_id: uuid("Penjamin"),
  member_no: optionalText,
  complaint: optionalText,
});

export const vitalsSchema = z.object({
  systolic: optionalNumber("Sistolik", 40, 300),
  diastolic: optionalNumber("Diastolik", 20, 200),
  heart_rate: optionalNumber("Nadi", 20, 250),
  resp_rate: optionalNumber("Napas", 4, 80),
  temperature: optionalNumber("Suhu", 30, 45, true),
  spo2: optionalNumber("SpO2", 50, 100),
  weight_kg: optionalNumber("Berat badan", 1, 500, true),
  height_cm: optionalNumber("Tinggi badan", 30, 260, true),
  pain_scale: optionalNumber("Skala nyeri", 0, 10),
});

export const soapSchema = z.object({
  subjective: optionalText,
  objective: optionalText,
  assessment: optionalText,
  plan: optionalText,
});

export const diagnosisSchema = z.object({
  icd10: required("Diagnosis"),
  is_primary: z.string().optional(),
  notes: optionalText,
});

export const procedureSchema = z.object({
  service_id: uuid("Tindakan"),
  quantity: requiredNumber("Jumlah", 1, 20),
  notes: optionalText,
});

export const prescriptionItemSchema = z.object({
  medicine_id: uuid("Obat"),
  quantity: requiredNumber("Jumlah", 1, 500),
  dosage: required("Aturan pakai"),
  confirm_allergy: z.string().optional(),
});

export const labOrderSchema = z.object({
  clinical_note: optionalText,
});

export const medicineSchema = z.object({
  code: required("Kode").regex(/^[A-Za-z0-9\-]{3,20}$/, "Kode 3 sampai 20 huruf, angka atau tanda hubung"),
  name: required("Nama obat"),
  generic_name: optionalText,
  form: required("Bentuk sediaan"),
  strength: optionalText,
  unit: required("Satuan"),
  price: requiredNumber("Harga", 0, 100000000),
  min_stock: requiredNumber("Stok minimum", 0, 100000),
});

export const stockSchema = z.object({
  movement_type: z.enum(["masuk", "penyesuaian"]),
  quantity: requiredNumber("Jumlah", -100000, 100000),
  note: optionalText,
});

export const discountSchema = z.object({
  discount: requiredNumber("Diskon", 0, 1000000000),
  reason: optionalText,
});

export const paymentSchema = z.object({
  amount: requiredNumber("Jumlah bayar", 1, 1000000000),
  method: z.enum(["tunai", "transfer", "kartu_debit", "kartu_kredit", "qris"]),
  reference: optionalText,
  note: optionalText,
});

export const userCreateSchema = z.object({
  full_name: required("Nama lengkap").min(2, "Nama minimal 2 karakter"),
  email: required("Email").email("Masukkan email seperti nama@rs.co.id"),
  password: required("Kata sandi").min(10, "Kata sandi minimal 10 karakter"),
  role: z.enum(ROLES, { errorMap: () => ({ message: "Peran belum dipilih" }) }),
  poli_id: z.string().optional().transform((value) => (value ? value : null)),
  str_number: optionalText,
  specialization: optionalText,
  phone: optionalText,
});

export const userUpdateSchema = z.object({
  full_name: required("Nama lengkap").min(2, "Nama minimal 2 karakter"),
  role: z.enum(ROLES),
  poli_id: z.string().optional().transform((value) => (value ? value : null)),
  str_number: optionalText,
  specialization: optionalText,
  phone: optionalText,
  is_active: z.string().optional(),
  new_password: z.string().optional(),
});

export const scheduleSchema = z
  .object({
    doctor_id: uuid("Dokter"),
    day_of_week: requiredNumber("Hari", 0, 6),
    start_time: required("Jam mulai"),
    end_time: required("Jam selesai"),
    quota: requiredNumber("Kuota", 1, 500),
  })
  .refine((data) => data.start_time < data.end_time, {
    message: "Jam selesai harus setelah jam mulai",
    path: ["end_time"],
  });
