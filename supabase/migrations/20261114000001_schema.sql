-- SIMRS Rawat Jalan: core schema
-- Timezone rule: business day uses Asia/Jakarta (WIB)

create schema if not exists private;

create type public.user_role as enum ('admin','registrasi','dokter','perawat','apoteker','analis_lab','kasir');
create type public.sex_type as enum ('L','P');
create type public.visit_status as enum ('menunggu','dipanggil','diperiksa','selesai','batal','tidak_hadir');
create type public.encounter_status as enum ('draft','final');
create type public.rx_status as enum ('menunggu','diproses','diserahkan','batal');
create type public.lab_status as enum ('dipesan','diproses','selesai','batal');
create type public.lab_flag as enum ('normal','rendah','tinggi');
create type public.invoice_status as enum ('belum_bayar','sebagian','lunas','batal');
create type public.payment_method as enum ('tunai','transfer','kartu_debit','kartu_kredit','qris');
create type public.invoice_item_type as enum ('konsultasi','tindakan','obat','laboratorium','lainnya');
create type public.stock_move_type as enum ('masuk','keluar','penyesuaian');
create type public.payer_type as enum ('umum','bpjs','asuransi','perusahaan');

-- helpers

create function private.app_today() returns date
language sql stable as $$
  select (now() at time zone 'Asia/Jakarta')::date
$$;

create function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

create table public.doc_counters (
  doc_type text not null,
  doc_date date not null,
  last_number int not null default 0,
  primary key (doc_type, doc_date)
);

create function private.next_doc_no(p_prefix text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_today date := private.app_today();
  v_number int;
begin
  insert into public.doc_counters (doc_type, doc_date, last_number)
  values (p_prefix, v_today, 1)
  on conflict (doc_type, doc_date)
  do update set last_number = public.doc_counters.last_number + 1
  returning last_number into v_number;
  return p_prefix || '-' || to_char(v_today, 'YYYYMMDD') || '-' || lpad(v_number::text, 4, '0');
end $$;

-- master data

create table public.polis (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{2,10}$'),
  name text not null,
  queue_prefix char(1) not null unique check (queue_prefix ~ '^[A-Z]$'),
  room text,
  consultation_fee numeric(12,2) not null default 0 check (consultation_fee >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  payer_type public.payer_type not null,
  coverage_percent numeric(5,2) not null default 0 check (coverage_percent between 0 and 100),
  requires_member_no boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  category text not null default 'tindakan',
  price numeric(12,2) not null check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.icd10_codes (
  code text primary key,
  name text not null,
  is_active boolean not null default true
);

create table public.lab_tests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  category text not null default 'umum',
  specimen text,
  unit text,
  ref_low numeric,
  ref_high numeric,
  ref_text text,
  price numeric(12,2) not null check (price >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ref_low is null or ref_high is null or ref_low <= ref_high)
);

create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  generic_name text,
  form text not null default 'tablet',
  strength text,
  unit text not null default 'tablet',
  price numeric(12,2) not null check (price >= 0),
  stock int not null default 0 check (stock >= 0),
  min_stock int not null default 10 check (min_stock >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- users

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (length(trim(full_name)) >= 2),
  email text,
  role public.user_role not null,
  poli_id uuid references public.polis (id) on delete set null,
  str_number text,
  specialization text,
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.doctor_schedules (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.profiles (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  start_time time not null,
  end_time time not null,
  quota int not null default 20 check (quota > 0),
  created_at timestamptz not null default now(),
  check (start_time < end_time),
  unique (doctor_id, day_of_week, start_time)
);

-- patients

create sequence public.medical_record_seq start 1;

create table public.patients (
  id uuid primary key default gen_random_uuid(),
  medical_record_no text not null unique
    default ('RM-' || lpad(nextval('public.medical_record_seq')::text, 6, '0')),
  nik text unique check (nik is null or nik ~ '^[0-9]{16}$'),
  full_name text not null check (length(trim(full_name)) >= 2),
  birth_place text,
  birth_date date not null check (birth_date <= current_date),
  sex public.sex_type not null,
  blood_type text check (blood_type is null or blood_type in ('A','B','AB','O')),
  marital_status text check (marital_status is null or marital_status in ('belum_menikah','menikah','cerai','janda_duda')),
  occupation text,
  address text not null,
  phone text,
  email text,
  emergency_name text,
  emergency_phone text,
  emergency_relation text,
  allergies text[] not null default '{}',
  payer_id uuid references public.payers (id),
  payer_member_no text,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index patients_name_idx on public.patients (lower(full_name));
create index patients_phone_idx on public.patients (phone);
create index patients_birth_idx on public.patients (birth_date);

create table public.patient_documents (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  doc_type text not null check (doc_type in ('ktp','kartu_bpjs','kartu_asuransi','surat_rujukan','lainnya')),
  file_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes <= 5242880),
  uploaded_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index patient_documents_patient_idx on public.patient_documents (patient_id);

-- visits and queue

create table public.queue_counters (
  poli_id uuid not null references public.polis (id) on delete cascade,
  visit_date date not null,
  last_number int not null default 0,
  primary key (poli_id, visit_date)
);

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  visit_no text not null unique default private.next_doc_no('KJ'),
  patient_id uuid not null references public.patients (id) on delete restrict,
  poli_id uuid not null references public.polis (id),
  doctor_id uuid not null references public.profiles (id),
  payer_id uuid not null references public.payers (id),
  payer_member_no text,
  visit_date date not null default private.app_today(),
  queue_number int not null check (queue_number > 0),
  queue_code text not null,
  visit_type text not null check (visit_type in ('baru','lama')),
  complaint text,
  status public.visit_status not null default 'menunggu',
  registered_by uuid references public.profiles (id),
  called_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (poli_id, visit_date, queue_number)
);
create unique index visits_one_active_per_day
  on public.visits (patient_id, poli_id, visit_date)
  where status not in ('batal','tidak_hadir');
create index visits_date_status_idx on public.visits (visit_date, status);
create index visits_patient_idx on public.visits (patient_id, visit_date desc);
create index visits_doctor_idx on public.visits (doctor_id, visit_date);

-- EMR

create table public.encounters (
  id uuid primary key default gen_random_uuid(),
  visit_id uuid not null unique references public.visits (id) on delete cascade,
  patient_id uuid not null references public.patients (id),
  doctor_id uuid not null references public.profiles (id),
  nurse_id uuid references public.profiles (id),
  systolic smallint check (systolic between 40 and 300),
  diastolic smallint check (diastolic between 20 and 200),
  heart_rate smallint check (heart_rate between 20 and 250),
  resp_rate smallint check (resp_rate between 4 and 80),
  temperature numeric(3,1) check (temperature between 30 and 45),
  spo2 smallint check (spo2 between 50 and 100),
  weight_kg numeric(5,1) check (weight_kg > 0 and weight_kg <= 500),
  height_cm numeric(5,1) check (height_cm > 0 and height_cm <= 260),
  pain_scale smallint check (pain_scale between 0 and 10),
  bmi numeric(4,1) generated always as (
    case when weight_kg is not null and height_cm is not null
      then round((weight_kg / power(height_cm / 100.0, 2))::numeric, 1) end
  ) stored,
  vitals_recorded_at timestamptz,
  subjective text,
  objective text,
  assessment text,
  plan text,
  status public.encounter_status not null default 'draft',
  finalized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index encounters_patient_idx on public.encounters (patient_id, created_at desc);

create table public.encounter_diagnoses (
  id uuid primary key default gen_random_uuid(),
  encounter_id uuid not null references public.encounters (id) on delete cascade,
  icd10_code text not null references public.icd10_codes (code),
  is_primary boolean not null default false,
  notes text,
  created_at timestamptz not null default now(),
  unique (encounter_id, icd10_code)
);
create unique index encounter_one_primary
  on public.encounter_diagnoses (encounter_id) where is_primary;

create table public.encounter_procedures (
  id uuid primary key default gen_random_uuid(),
  encounter_id uuid not null references public.encounters (id) on delete cascade,
  service_id uuid not null references public.services (id),
  quantity int not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);
create index encounter_procedures_enc_idx on public.encounter_procedures (encounter_id);

-- pharmacy

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  rx_no text not null unique default private.next_doc_no('RX'),
  encounter_id uuid not null unique references public.encounters (id) on delete cascade,
  visit_id uuid not null references public.visits (id),
  patient_id uuid not null references public.patients (id),
  doctor_id uuid not null references public.profiles (id),
  status public.rx_status not null default 'menunggu',
  notes text,
  dispensed_by uuid references public.profiles (id),
  dispensed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index prescriptions_status_idx on public.prescriptions (status, created_at);

create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions (id) on delete cascade,
  medicine_id uuid not null references public.medicines (id),
  quantity int not null check (quantity > 0),
  dosage text not null check (length(trim(dosage)) > 0),
  unit_price numeric(12,2) not null default 0,
  dispensed_quantity int not null default 0 check (dispensed_quantity >= 0),
  created_at timestamptz not null default now(),
  unique (prescription_id, medicine_id)
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  medicine_id uuid not null references public.medicines (id),
  movement_type public.stock_move_type not null,
  quantity int not null check (quantity <> 0),
  balance_after int not null check (balance_after >= 0),
  reference_type text,
  reference_id uuid,
  note text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index stock_movements_med_idx on public.stock_movements (medicine_id, created_at desc);

-- laboratory

create table public.lab_orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique default private.next_doc_no('LAB'),
  encounter_id uuid not null references public.encounters (id) on delete cascade,
  visit_id uuid not null references public.visits (id),
  patient_id uuid not null references public.patients (id),
  doctor_id uuid not null references public.profiles (id),
  status public.lab_status not null default 'dipesan',
  clinical_note text,
  completed_at timestamptz,
  verified_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lab_orders_status_idx on public.lab_orders (status, created_at);

create table public.lab_order_items (
  id uuid primary key default gen_random_uuid(),
  lab_order_id uuid not null references public.lab_orders (id) on delete cascade,
  lab_test_id uuid not null references public.lab_tests (id),
  unit_price numeric(12,2) not null default 0,
  unit text,
  ref_low numeric,
  ref_high numeric,
  ref_text text,
  result_value text,
  result_numeric numeric,
  flag public.lab_flag,
  note text,
  resulted_by uuid references public.profiles (id),
  resulted_at timestamptz,
  unique (lab_order_id, lab_test_id)
);

create table public.lab_attachments (
  id uuid primary key default gen_random_uuid(),
  lab_order_id uuid not null references public.lab_orders (id) on delete cascade,
  file_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes <= 5242880),
  uploaded_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

-- billing

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text not null unique default private.next_doc_no('INV'),
  visit_id uuid not null unique references public.visits (id),
  patient_id uuid not null references public.patients (id),
  payer_id uuid not null references public.payers (id),
  coverage_percent numeric(5,2) not null default 0,
  subtotal numeric(14,2) not null default 0,
  discount numeric(14,2) not null default 0 check (discount >= 0),
  discount_reason text,
  covered_amount numeric(14,2) not null default 0,
  total_due numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  status public.invoice_status not null default 'belum_bayar',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index invoices_status_idx on public.invoices (status, created_at desc);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  item_type public.invoice_item_type not null,
  description text not null,
  quantity int not null default 1 check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  amount numeric(14,2) generated always as (quantity * unit_price) stored,
  source_type text not null,
  source_id uuid not null,
  created_at timestamptz not null default now(),
  unique (source_type, source_id)
);
create index invoice_items_invoice_idx on public.invoice_items (invoice_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payment_no text not null unique default private.next_doc_no('PAY'),
  invoice_id uuid not null references public.invoices (id),
  amount numeric(14,2) not null check (amount > 0),
  method public.payment_method not null,
  reference_no text,
  note text,
  received_by uuid references public.profiles (id),
  paid_at timestamptz not null default now()
);
create index payments_invoice_idx on public.payments (invoice_id);
create index payments_paid_idx on public.payments (paid_at);

-- audit

create table public.audit_logs (
  id bigint generated always as identity primary key,
  table_name text not null,
  record_id text,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index audit_logs_table_idx on public.audit_logs (table_name, created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id, created_at desc);

-- updated_at triggers

do $$
declare t text;
begin
  foreach t in array array[
    'polis','payers','services','lab_tests','medicines','profiles','patients',
    'visits','encounters','prescriptions','lab_orders','invoices'
  ] loop
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
      t || '_updated_at', t);
  end loop;
end $$;
