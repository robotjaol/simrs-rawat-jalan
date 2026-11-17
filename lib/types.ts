import type { Role } from "@/lib/rbac";

export type VisitStatus = "menunggu" | "dipanggil" | "diperiksa" | "selesai" | "batal" | "tidak_hadir";
export type RxStatus = "menunggu" | "diproses" | "diserahkan" | "batal";
export type LabStatus = "dipesan" | "diproses" | "selesai" | "batal";
export type InvoiceStatus = "belum_bayar" | "sebagian" | "lunas" | "batal";
export type PaymentMethod = "tunai" | "transfer" | "kartu_debit" | "kartu_kredit" | "qris";

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  role: Role;
  poli_id: string | null;
  str_number: string | null;
  specialization: string | null;
  phone: string | null;
  is_active: boolean;
}

export interface Poli {
  id: string;
  code: string;
  name: string;
  queue_prefix: string;
  room: string | null;
  consultation_fee: number;
  is_active: boolean;
}

export interface Payer {
  id: string;
  name: string;
  payer_type: "umum" | "bpjs" | "asuransi" | "perusahaan";
  coverage_percent: number;
  requires_member_no: boolean;
  is_active: boolean;
}

export interface Patient {
  id: string;
  medical_record_no: string;
  nik: string | null;
  full_name: string;
  birth_place: string | null;
  birth_date: string;
  sex: "L" | "P";
  blood_type: string | null;
  marital_status: string | null;
  occupation: string | null;
  address: string;
  phone: string | null;
  email: string | null;
  emergency_name: string | null;
  emergency_phone: string | null;
  emergency_relation: string | null;
  allergies: string[];
  payer_id: string | null;
  payer_member_no: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Visit {
  id: string;
  visit_no: string;
  patient_id: string;
  poli_id: string;
  doctor_id: string;
  payer_id: string;
  payer_member_no: string | null;
  visit_date: string;
  queue_number: number;
  queue_code: string;
  visit_type: "baru" | "lama";
  complaint: string | null;
  status: VisitStatus;
  called_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  cancel_reason: string | null;
  created_at: string;
}

export interface Encounter {
  id: string;
  visit_id: string;
  patient_id: string;
  doctor_id: string;
  nurse_id: string | null;
  systolic: number | null;
  diastolic: number | null;
  heart_rate: number | null;
  resp_rate: number | null;
  temperature: number | null;
  spo2: number | null;
  weight_kg: number | null;
  height_cm: number | null;
  pain_scale: number | null;
  bmi: number | null;
  vitals_recorded_at: string | null;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  status: "draft" | "final";
  finalized_at: string | null;
}

export interface Medicine {
  id: string;
  code: string;
  name: string;
  generic_name: string | null;
  form: string;
  strength: string | null;
  unit: string;
  price: number;
  stock: number;
  min_stock: number;
  is_active: boolean;
}

export interface Invoice {
  id: string;
  invoice_no: string;
  visit_id: string;
  patient_id: string;
  payer_id: string;
  coverage_percent: number;
  subtotal: number;
  discount: number;
  discount_reason: string | null;
  covered_amount: number;
  total_due: number;
  paid_amount: number;
  status: InvoiceStatus;
  created_at: string;
}

// Joined rows from Supabase selects with embedded relations are not typed
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
