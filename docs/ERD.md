# ERD SIMRS Rawat Jalan

Dokumen ini dihasilkan otomatis oleh `npm run docs:erd` dari migrasi di `supabase/migrations`. Jangan diedit manual.

Jumlah tabel: 26. Jumlah relasi foreign key: 46. Jumlah indeks selain primary key: 46.

## Diagram menyeluruh

Diagram berikut hanya memuat tabel inti agar terbaca. Rincian kolom ada per kelompok di bawahnya.

```mermaid
erDiagram
  profiles ||--o{ encounters : "doctor_id"
  profiles ||--o{ encounters : "nurse_id"
  patients ||--o{ encounters : "patient_id"
  visits ||--o{ encounters : "visit_id"
  patients ||--o{ invoices : "patient_id"
  payers ||--o{ invoices : "payer_id"
  visits ||--o{ invoices : "visit_id"
  profiles ||--o{ lab_orders : "doctor_id"
  encounters ||--o{ lab_orders : "encounter_id"
  patients ||--o{ lab_orders : "patient_id"
  profiles ||--o{ lab_orders : "verified_by"
  visits ||--o{ lab_orders : "visit_id"
  profiles ||--o{ patients : "created_by"
  payers ||--o{ patients : "payer_id"
  invoices ||--o{ payments : "invoice_id"
  profiles ||--o{ payments : "received_by"
  profiles ||--o{ prescriptions : "dispensed_by"
  profiles ||--o{ prescriptions : "doctor_id"
  encounters ||--o{ prescriptions : "encounter_id"
  patients ||--o{ prescriptions : "patient_id"
  visits ||--o{ prescriptions : "visit_id"
  polis ||--o{ profiles : "poli_id"
  profiles ||--o{ visits : "doctor_id"
  patients ||--o{ visits : "patient_id"
  payers ||--o{ visits : "payer_id"
  polis ||--o{ visits : "poli_id"
  profiles ||--o{ visits : "registered_by"
```

## Data master

```mermaid
erDiagram
  polis {
    uuid id PK
    text code UK
    text name
    character queue_prefix UK
    text room
    numeric consultation_fee
    boolean is_active
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  payers {
    uuid id PK
    text name UK
    payer_type payer_type
    numeric coverage_percent
    boolean requires_member_no
    boolean is_active
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  services {
    uuid id PK
    text code UK
    text name
    text category
    numeric price
    boolean is_active
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  icd10_codes {
    text code PK
    text name
    boolean is_active
  }
  lab_tests {
    uuid id PK
    text code UK
    text name
    text category
    text specimen
    text unit
    numeric ref_low
    numeric ref_high
    text ref_text
    numeric price
    boolean is_active
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  medicines {
    uuid id PK
    text code UK
    text name
    text generic_name
    text form
    text strength
    text unit
    numeric price
    integer stock
    integer min_stock
    boolean is_active
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
```

## Pengguna dan jadwal

```mermaid
erDiagram
  profiles {
    uuid id PK,FK
    text full_name
    text email
    user_role role
    uuid poli_id FK
    text str_number
    text specialization
    text phone
    boolean is_active
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  doctor_schedules {
    uuid id PK
    uuid doctor_id FK,UK
    smallint day_of_week UK
    time_without_time_zone start_time UK
    time_without_time_zone end_time
    integer quota
    timestamp_with_time_zone created_at
  }
  profiles ||--o{ doctor_schedules : "doctor_id"
```

## Pasien, kunjungan, dan antrean

```mermaid
erDiagram
  patients {
    uuid id PK
    text medical_record_no UK
    text nik UK
    text full_name
    text birth_place
    date birth_date
    sex_type sex
    text blood_type
    text marital_status
    text occupation
    text address
    text phone
    text email
    text emergency_name
    text emergency_phone
    text emergency_relation
    text[] allergies
    uuid payer_id FK
    text payer_member_no
    boolean is_active
    uuid created_by FK
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  patient_documents {
    uuid id PK
    uuid patient_id FK
    text doc_type
    text file_path UK
    text file_name
    text mime_type
    bigint size_bytes
    uuid uploaded_by FK
    timestamp_with_time_zone created_at
  }
  visits {
    uuid id PK
    text visit_no UK
    uuid patient_id FK
    uuid poli_id FK,UK
    uuid doctor_id FK
    uuid payer_id FK
    text payer_member_no
    date visit_date UK
    integer queue_number UK
    text queue_code
    text visit_type
    text complaint
    visit_status status
    uuid registered_by FK
    timestamp_with_time_zone called_at
    timestamp_with_time_zone started_at
    timestamp_with_time_zone finished_at
    text cancel_reason
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  queue_counters {
    uuid poli_id PK,FK
    date visit_date PK
    integer last_number
  }
  patients ||--o{ patient_documents : "patient_id"
  patients ||--o{ visits : "patient_id"
```

## Rekam medis elektronik

```mermaid
erDiagram
  encounters {
    uuid id PK
    uuid visit_id FK,UK
    uuid patient_id FK
    uuid doctor_id FK
    uuid nurse_id FK
    smallint systolic
    smallint diastolic
    smallint heart_rate
    smallint resp_rate
    numeric temperature
    smallint spo2
    numeric weight_kg
    numeric height_cm
    smallint pain_scale
    numeric bmi
    timestamp_with_time_zone vitals_recorded_at
    text subjective
    text objective
    text assessment
    text plan
    encounter_status status
    timestamp_with_time_zone finalized_at
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  encounter_diagnoses {
    uuid id PK
    uuid encounter_id FK,UK
    text icd10_code FK,UK
    boolean is_primary
    text notes
    timestamp_with_time_zone created_at
  }
  encounter_procedures {
    uuid id PK
    uuid encounter_id FK
    uuid service_id FK
    integer quantity
    numeric unit_price
    text notes
    timestamp_with_time_zone created_at
  }
  encounters ||--o{ encounter_diagnoses : "encounter_id"
  encounters ||--o{ encounter_procedures : "encounter_id"
```

## Farmasi

```mermaid
erDiagram
  prescriptions {
    uuid id PK
    text rx_no UK
    uuid encounter_id FK,UK
    uuid visit_id FK
    uuid patient_id FK
    uuid doctor_id FK
    rx_status status
    text notes
    uuid dispensed_by FK
    timestamp_with_time_zone dispensed_at
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
    timestamp_with_time_zone released_at
  }
  prescription_items {
    uuid id PK
    uuid prescription_id FK,UK
    uuid medicine_id FK,UK
    integer quantity
    text dosage
    numeric unit_price
    integer dispensed_quantity
    timestamp_with_time_zone created_at
  }
  stock_movements {
    uuid id PK
    uuid medicine_id FK
    stock_move_type movement_type
    integer quantity
    integer balance_after
    text reference_type
    uuid reference_id
    text note
    uuid created_by FK
    timestamp_with_time_zone created_at
  }
  prescriptions ||--o{ prescription_items : "prescription_id"
```

## Laboratorium

```mermaid
erDiagram
  lab_orders {
    uuid id PK
    text order_no UK
    uuid encounter_id FK
    uuid visit_id FK
    uuid patient_id FK
    uuid doctor_id FK
    lab_status status
    text clinical_note
    timestamp_with_time_zone completed_at
    uuid verified_by FK
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  lab_order_items {
    uuid id PK
    uuid lab_order_id FK,UK
    uuid lab_test_id FK,UK
    numeric unit_price
    text unit
    numeric ref_low
    numeric ref_high
    text ref_text
    text result_value
    numeric result_numeric
    lab_flag flag
    text note
    uuid resulted_by FK
    timestamp_with_time_zone resulted_at
  }
  lab_attachments {
    uuid id PK
    uuid lab_order_id FK
    text file_path UK
    text file_name
    text mime_type
    bigint size_bytes
    uuid uploaded_by FK
    timestamp_with_time_zone created_at
  }
  lab_orders ||--o{ lab_attachments : "lab_order_id"
  lab_orders ||--o{ lab_order_items : "lab_order_id"
```

## Billing

```mermaid
erDiagram
  invoices {
    uuid id PK
    text invoice_no UK
    uuid visit_id FK,UK
    uuid patient_id FK
    uuid payer_id FK
    numeric coverage_percent
    numeric subtotal
    numeric discount
    text discount_reason
    numeric covered_amount
    numeric total_due
    numeric paid_amount
    invoice_status status
    timestamp_with_time_zone created_at
    timestamp_with_time_zone updated_at
  }
  invoice_items {
    uuid id PK
    uuid invoice_id FK
    invoice_item_type item_type
    text description
    integer quantity
    numeric unit_price
    numeric amount
    text source_type UK
    uuid source_id UK
    timestamp_with_time_zone created_at
  }
  payments {
    uuid id PK
    text payment_no UK
    uuid invoice_id FK
    numeric amount
    payment_method method
    text reference_no
    text note
    uuid received_by FK
    timestamp_with_time_zone paid_at
  }
  invoices ||--o{ invoice_items : "invoice_id"
  invoices ||--o{ payments : "invoice_id"
```

## Sistem

```mermaid
erDiagram
  audit_logs {
    bigint id PK
    text table_name
    text record_id
    text action
    jsonb old_data
    jsonb new_data
    uuid actor_id
    timestamp_with_time_zone created_at
  }
  doc_counters {
    text doc_type PK
    date doc_date PK
    integer last_number
  }
```

## Kamus tabel

| Tabel | Jumlah kolom | Kebijakan RLS | Indeks tambahan |
|---|---|---|---|
| audit_logs | 8 | 1 | audit_logs_actor_idx, audit_logs_created_idx, audit_logs_table_idx |
| doc_counters | 3 | 0 | - |
| doctor_schedules | 7 | 2 | doctor_schedules_doctor_id_day_of_week_start_time_key |
| encounter_diagnoses | 6 | 2 | encounter_diagnoses_encounter_id_icd10_code_key, encounter_one_primary |
| encounter_procedures | 7 | 2 | encounter_procedures_enc_idx |
| encounters | 24 | 2 | encounters_patient_idx, encounters_visit_id_key |
| icd10_codes | 3 | 2 | - |
| invoice_items | 10 | 1 | invoice_items_invoice_idx, invoice_items_source_type_source_id_key |
| invoices | 15 | 1 | invoices_invoice_no_key, invoices_status_idx, invoices_visit_id_key |
| lab_attachments | 8 | 3 | lab_attachments_file_path_key |
| lab_order_items | 14 | 1 | lab_order_items_lab_order_id_lab_test_id_key |
| lab_orders | 12 | 1 | lab_orders_order_no_key, lab_orders_status_idx |
| lab_tests | 13 | 2 | lab_tests_code_key |
| medicines | 13 | 2 | medicines_code_key |
| patient_documents | 9 | 3 | patient_documents_file_path_key, patient_documents_patient_idx |
| patients | 23 | 3 | patients_birth_idx, patients_medical_record_no_key, patients_name_idx, patients_nik_key, patients_phone_idx |
| payers | 8 | 2 | payers_name_key |
| payments | 9 | 1 | payments_invoice_idx, payments_paid_idx, payments_payment_no_key |
| polis | 9 | 2 | polis_code_key, polis_queue_prefix_key |
| prescription_items | 8 | 2 | prescription_items_prescription_id_medicine_id_key |
| prescriptions | 13 | 2 | prescriptions_encounter_id_key, prescriptions_open_idx, prescriptions_rx_no_key, prescriptions_status_idx |
| profiles | 11 | 2 | - |
| queue_counters | 3 | 0 | - |
| services | 8 | 2 | services_code_key |
| stock_movements | 10 | 1 | stock_movements_med_idx |
| visits | 20 | 1 | visits_date_status_idx, visits_doctor_idx, visits_one_active_per_day, visits_patient_idx, visits_poli_id_visit_date_queue_number_key, visits_visit_no_key |

## Daftar relasi

| Dari | Kolom | Ke |
|---|---|---|
| doctor_schedules | doctor_id | profiles |
| encounter_diagnoses | encounter_id | encounters |
| encounter_diagnoses | icd10_code | icd10_codes |
| encounter_procedures | encounter_id | encounters |
| encounter_procedures | service_id | services |
| encounters | doctor_id | profiles |
| encounters | nurse_id | profiles |
| encounters | patient_id | patients |
| encounters | visit_id | visits |
| invoice_items | invoice_id | invoices |
| invoices | patient_id | patients |
| invoices | payer_id | payers |
| invoices | visit_id | visits |
| lab_attachments | lab_order_id | lab_orders |
| lab_attachments | uploaded_by | profiles |
| lab_order_items | lab_order_id | lab_orders |
| lab_order_items | lab_test_id | lab_tests |
| lab_order_items | resulted_by | profiles |
| lab_orders | doctor_id | profiles |
| lab_orders | encounter_id | encounters |
| lab_orders | patient_id | patients |
| lab_orders | verified_by | profiles |
| lab_orders | visit_id | visits |
| patient_documents | patient_id | patients |
| patient_documents | uploaded_by | profiles |
| patients | created_by | profiles |
| patients | payer_id | payers |
| payments | invoice_id | invoices |
| payments | received_by | profiles |
| prescription_items | medicine_id | medicines |
| prescription_items | prescription_id | prescriptions |
| prescriptions | dispensed_by | profiles |
| prescriptions | doctor_id | profiles |
| prescriptions | encounter_id | encounters |
| prescriptions | patient_id | patients |
| prescriptions | visit_id | visits |
| profiles | id | auth.users |
| profiles | poli_id | polis |
| queue_counters | poli_id | polis |
| stock_movements | created_by | profiles |
| stock_movements | medicine_id | medicines |
| visits | doctor_id | profiles |
| visits | patient_id | patients |
| visits | payer_id | payers |
| visits | poli_id | polis |
| visits | registered_by | profiles |
