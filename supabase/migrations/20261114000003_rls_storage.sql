-- SIMRS Rawat Jalan: row level security, grants, storage

do $$
declare t text;
begin
  foreach t in array array[
    'polis','payers','services','icd10_codes','lab_tests','medicines','profiles','doctor_schedules',
    'patients','patient_documents','queue_counters','visits','encounters','encounter_diagnoses',
    'encounter_procedures','prescriptions','prescription_items','stock_movements','lab_orders',
    'lab_order_items','lab_attachments','invoices','invoice_items','payments','audit_logs','doc_counters'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- staff directory and master data: readable by every active staff member

create policy master_read on public.polis for select to authenticated using (private.my_role() is not null);
create policy master_read on public.payers for select to authenticated using (private.my_role() is not null);
create policy master_read on public.services for select to authenticated using (private.my_role() is not null);
create policy master_read on public.icd10_codes for select to authenticated using (private.my_role() is not null);
create policy master_read on public.lab_tests for select to authenticated using (private.my_role() is not null);
create policy master_read on public.medicines for select to authenticated using (private.my_role() is not null);
create policy master_read on public.doctor_schedules for select to authenticated using (private.my_role() is not null);
create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or private.my_role() is not null);

create policy master_write on public.polis for all to authenticated
  using (private.has_role('admin')) with check (private.has_role('admin'));
create policy master_write on public.payers for all to authenticated
  using (private.has_role('admin')) with check (private.has_role('admin'));
create policy master_write on public.services for all to authenticated
  using (private.has_role('admin')) with check (private.has_role('admin'));
create policy master_write on public.icd10_codes for all to authenticated
  using (private.has_role('admin')) with check (private.has_role('admin'));
create policy master_write on public.lab_tests for all to authenticated
  using (private.has_role('admin')) with check (private.has_role('admin'));
create policy medicines_write on public.medicines for all to authenticated
  using (private.has_role('admin', 'apoteker')) with check (private.has_role('admin', 'apoteker'));
create policy schedules_write on public.doctor_schedules for all to authenticated
  using (private.has_role('admin')) with check (private.has_role('admin'));
create policy profiles_write on public.profiles for all to authenticated
  using (private.has_role('admin')) with check (private.has_role('admin'));

-- patients

create policy patients_read on public.patients for select to authenticated
  using (private.my_role() is not null);
create policy patients_insert on public.patients for insert to authenticated
  with check (private.has_role('registrasi', 'admin'));
create policy patients_update on public.patients for update to authenticated
  using (private.has_role('registrasi', 'admin')) with check (private.has_role('registrasi', 'admin'));

create policy patient_docs_read on public.patient_documents for select to authenticated
  using (private.has_role('registrasi', 'dokter', 'perawat', 'admin'));
create policy patient_docs_insert on public.patient_documents for insert to authenticated
  with check (private.has_role('registrasi', 'admin'));
create policy patient_docs_delete on public.patient_documents for delete to authenticated
  using (private.has_role('registrasi', 'admin'));

-- visits (writes go through functions)

create policy visits_read on public.visits for select to authenticated
  using (private.my_role() is not null);

-- EMR

create policy encounters_read on public.encounters for select to authenticated
  using (private.has_role('dokter', 'perawat', 'admin'));
create policy encounters_update on public.encounters for update to authenticated
  using (private.has_role('dokter', 'perawat', 'admin'))
  with check (private.has_role('dokter', 'perawat', 'admin'));

create policy diagnoses_read on public.encounter_diagnoses for select to authenticated
  using (private.has_role('dokter', 'perawat', 'admin'));
create policy diagnoses_write on public.encounter_diagnoses for all to authenticated
  using (private.has_role('dokter', 'admin')) with check (private.has_role('dokter', 'admin'));

create policy procedures_read on public.encounter_procedures for select to authenticated
  using (private.has_role('dokter', 'perawat', 'admin'));
create policy procedures_write on public.encounter_procedures for all to authenticated
  using (private.has_role('dokter', 'admin')) with check (private.has_role('dokter', 'admin'));

-- pharmacy

create policy rx_read on public.prescriptions for select to authenticated
  using (private.has_role('dokter', 'apoteker', 'perawat', 'admin'));
create policy rx_insert on public.prescriptions for insert to authenticated
  with check (private.has_role('dokter', 'admin'));
create policy rx_items_read on public.prescription_items for select to authenticated
  using (private.has_role('dokter', 'apoteker', 'perawat', 'admin'));
create policy rx_items_write on public.prescription_items for all to authenticated
  using (private.has_role('dokter', 'admin')) with check (private.has_role('dokter', 'admin'));
create policy stock_read on public.stock_movements for select to authenticated
  using (private.has_role('apoteker', 'admin'));

-- laboratory

create policy lab_orders_read on public.lab_orders for select to authenticated
  using (private.has_role('dokter', 'analis_lab', 'perawat', 'admin'));
create policy lab_items_read on public.lab_order_items for select to authenticated
  using (private.has_role('dokter', 'analis_lab', 'perawat', 'admin'));
create policy lab_files_read on public.lab_attachments for select to authenticated
  using (private.has_role('dokter', 'analis_lab', 'admin'));
create policy lab_files_insert on public.lab_attachments for insert to authenticated
  with check (private.has_role('analis_lab', 'admin'));
create policy lab_files_delete on public.lab_attachments for delete to authenticated
  using (private.has_role('analis_lab', 'admin'));

-- billing

create policy invoices_read on public.invoices for select to authenticated
  using (private.has_role('kasir', 'registrasi', 'admin'));
create policy invoice_items_read on public.invoice_items for select to authenticated
  using (private.has_role('kasir', 'registrasi', 'admin'));
create policy payments_read on public.payments for select to authenticated
  using (private.has_role('kasir', 'admin'));

-- audit

create policy audit_read on public.audit_logs for select to authenticated
  using (private.has_role('admin'));

-- storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('lab-attachments', 'lab-attachments', false, 5242880, array['application/pdf', 'image/png', 'image/jpeg']),
  ('patient-documents', 'patient-documents', false, 5242880, array['application/pdf', 'image/png', 'image/jpeg'])
on conflict (id) do nothing;

create policy lab_files_select on storage.objects for select to authenticated
  using (bucket_id = 'lab-attachments' and private.has_role('dokter', 'analis_lab', 'admin'));
create policy lab_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'lab-attachments' and private.has_role('analis_lab', 'admin'));
create policy lab_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'lab-attachments' and private.has_role('analis_lab', 'admin'));

create policy patient_files_select on storage.objects for select to authenticated
  using (bucket_id = 'patient-documents' and private.has_role('registrasi', 'dokter', 'perawat', 'admin'));
create policy patient_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'patient-documents' and private.has_role('registrasi', 'admin'));
create policy patient_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'patient-documents' and private.has_role('registrasi', 'admin'));
