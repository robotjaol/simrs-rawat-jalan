-- SIMRS Rawat Jalan: business logic

-- role helpers

create function private.my_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create function private.has_role(variadic p_roles public.user_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(private.my_role() = any (p_roles), false)
$$;

create function private.require_role(variadic p_roles public.user_role[]) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not private.has_role(variadic p_roles) then
    raise exception 'Akses ditolak untuk peran Anda' using errcode = '42501';
  end if;
end $$;

-- audit trigger

create function private.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_id text;
begin
  if tg_op in ('UPDATE', 'DELETE') then v_old := to_jsonb(old); end if;
  if tg_op in ('INSERT', 'UPDATE') then v_new := to_jsonb(new); end if;
  v_id := coalesce(v_new ->> 'id', v_old ->> 'id');
  insert into public.audit_logs (table_name, record_id, action, old_data, new_data, actor_id)
  values (tg_table_name, v_id, tg_op, v_old, v_new, auth.uid());
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','patients','visits','encounters','encounter_diagnoses','encounter_procedures',
    'prescriptions','prescription_items','medicines','lab_orders','lab_order_items',
    'invoices','payments','polis','payers','services','lab_tests','doctor_schedules'
  ] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function private.audit_row()',
      t || '_audit', t);
  end loop;
end $$;

-- invoice recalculation

create function private.recalc_invoice(p_invoice_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_inv public.invoices;
  v_subtotal numeric;
  v_paid numeric;
  v_discount numeric;
  v_covered numeric;
  v_due numeric;
  v_status public.invoice_status;
  v_visit_status public.visit_status;
begin
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found or v_inv.status = 'batal' then return; end if;

  select coalesce(sum(amount), 0) into v_subtotal from public.invoice_items where invoice_id = p_invoice_id;
  select coalesce(sum(amount), 0) into v_paid from public.payments where invoice_id = p_invoice_id;
  select status into v_visit_status from public.visits where id = v_inv.visit_id;

  v_discount := least(v_inv.discount, v_subtotal);
  v_covered := round((v_subtotal - v_discount) * v_inv.coverage_percent / 100, 0);
  v_due := v_subtotal - v_discount - v_covered;

  if v_paid > 0 and v_paid >= v_due then
    v_status := 'lunas';
  elsif v_due = 0 and v_visit_status = 'selesai' then
    v_status := 'lunas';
  elsif v_paid > 0 then
    v_status := 'sebagian';
  else
    v_status := 'belum_bayar';
  end if;

  update public.invoices
     set subtotal = v_subtotal, covered_amount = v_covered, total_due = v_due,
         paid_amount = v_paid, status = v_status
   where id = p_invoice_id;
end $$;

create function private.invoice_for_visit(p_visit_id uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.invoices where visit_id = p_visit_id
$$;

-- guards on EMR child tables

create function private.guard_encounter_open() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_encounter_id uuid;
  v_status public.encounter_status;
begin
  if tg_op = 'DELETE' then v_encounter_id := old.encounter_id; else v_encounter_id := new.encounter_id; end if;
  select status into v_status from public.encounters where id = v_encounter_id;
  if v_status = 'final' then
    raise exception 'Rekam medis sudah difinalisasi dan tidak dapat diubah';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger encounter_diagnoses_guard before insert or update or delete
  on public.encounter_diagnoses for each row execute function private.guard_encounter_open();
create trigger encounter_procedures_guard before insert or update or delete
  on public.encounter_procedures for each row execute function private.guard_encounter_open();

create function private.guard_rx_item() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_rx public.prescriptions;
  v_enc_status public.encounter_status;
  v_rx_id uuid;
begin
  if tg_op = 'DELETE' then v_rx_id := old.prescription_id; else v_rx_id := new.prescription_id; end if;
  select * into v_rx from public.prescriptions where id = v_rx_id;
  select status into v_enc_status from public.encounters where id = v_rx.encounter_id;
  if v_enc_status = 'final' or v_rx.status <> 'menunggu' then
    raise exception 'Resep sudah dikunci dan tidak dapat diubah';
  end if;
  if tg_op = 'INSERT' then
    select price into new.unit_price from public.medicines where id = new.medicine_id;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger prescription_items_guard before insert or delete
  on public.prescription_items for each row execute function private.guard_rx_item();

create function private.guard_prescription_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_status public.encounter_status;
begin
  select status into v_status from public.encounters where id = new.encounter_id;
  if v_status = 'final' then
    raise exception 'Rekam medis sudah difinalisasi dan tidak dapat diubah';
  end if;
  return new;
end $$;

create trigger prescriptions_guard before insert
  on public.prescriptions for each row execute function private.guard_prescription_insert();

-- procedure pricing and billing sync

create function private.sync_procedure_billing() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_visit_id uuid;
  v_invoice_id uuid;
  v_service public.services;
begin
  if tg_op = 'DELETE' then
    select visit_id into v_visit_id from public.encounters where id = old.encounter_id;
    v_invoice_id := private.invoice_for_visit(v_visit_id);
    delete from public.invoice_items where source_type = 'encounter_procedure' and source_id = old.id;
    perform private.recalc_invoice(v_invoice_id);
    return old;
  end if;

  select visit_id into v_visit_id from public.encounters where id = new.encounter_id;
  v_invoice_id := private.invoice_for_visit(v_visit_id);
  select * into v_service from public.services where id = new.service_id;
  insert into public.invoice_items (invoice_id, item_type, description, quantity, unit_price, source_type, source_id)
  values (v_invoice_id, 'tindakan', v_service.name, new.quantity, new.unit_price, 'encounter_procedure', new.id)
  on conflict (source_type, source_id)
  do update set quantity = excluded.quantity, unit_price = excluded.unit_price;
  perform private.recalc_invoice(v_invoice_id);
  return new;
end $$;

create function private.price_procedure() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    select price into new.unit_price from public.services where id = new.service_id and is_active;
    if new.unit_price is null then raise exception 'Layanan tidak ditemukan atau nonaktif'; end if;
  end if;
  return new;
end $$;

create trigger encounter_procedures_price before insert
  on public.encounter_procedures for each row execute function private.price_procedure();
create trigger encounter_procedures_billing after insert or update or delete
  on public.encounter_procedures for each row execute function private.sync_procedure_billing();

-- encounter update guard

create function private.guard_encounter_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role public.user_role := private.my_role();
  v_vitals_changed boolean;
begin
  if old.status = 'final' then
    raise exception 'Rekam medis sudah difinalisasi dan tidak dapat diubah';
  end if;
  if new.status = 'final' and coalesce(current_setting('app.finalizing', true), '') <> 'on' then
    raise exception 'Gunakan fungsi finalisasi untuk mengunci rekam medis';
  end if;
  if v_role = 'perawat' and (
    new.subjective is distinct from old.subjective or new.objective is distinct from old.objective
    or new.assessment is distinct from old.assessment or new.plan is distinct from old.plan) then
    raise exception 'Perawat hanya dapat mengisi tanda vital';
  end if;
  if v_role = 'dokter' and old.doctor_id <> auth.uid() then
    raise exception 'Hanya dokter penanggung jawab yang dapat mengubah pemeriksaan ini';
  end if;
  v_vitals_changed :=
    (new.systolic, new.diastolic, new.heart_rate, new.resp_rate, new.temperature,
     new.spo2, new.weight_kg, new.height_cm, new.pain_scale)
    is distinct from
    (old.systolic, old.diastolic, old.heart_rate, old.resp_rate, old.temperature,
     old.spo2, old.weight_kg, old.height_cm, old.pain_scale);
  if v_vitals_changed then
    new.vitals_recorded_at := now();
    if v_role = 'perawat' then new.nurse_id := auth.uid(); end if;
  end if;
  return new;
end $$;

create trigger encounters_guard before update
  on public.encounters for each row execute function private.guard_encounter_update();

-- registration and queue

create function public.register_visit(
  p_patient_id uuid, p_poli_id uuid, p_doctor_id uuid, p_payer_id uuid,
  p_complaint text default null, p_member_no text default null
) returns public.visits
language plpgsql security definer set search_path = public as $$
declare
  v_today date := private.app_today();
  v_poli public.polis;
  v_payer public.payers;
  v_patient public.patients;
  v_quota int;
  v_shift_count int;
  v_used int;
  v_number int;
  v_visit public.visits;
  v_invoice_id uuid;
  v_member text;
begin
  perform private.require_role('registrasi', 'admin');

  select * into v_patient from public.patients where id = p_patient_id and is_active;
  if not found then raise exception 'Pasien tidak ditemukan atau nonaktif'; end if;
  select * into v_poli from public.polis where id = p_poli_id and is_active;
  if not found then raise exception 'Poli tidak ditemukan atau nonaktif'; end if;
  perform 1 from public.profiles
    where id = p_doctor_id and role = 'dokter' and is_active and poli_id = p_poli_id;
  if not found then raise exception 'Dokter tidak bertugas di poli ini'; end if;
  select * into v_payer from public.payers where id = p_payer_id and is_active;
  if not found then raise exception 'Penjamin tidak ditemukan atau nonaktif'; end if;

  v_member := nullif(trim(coalesce(p_member_no, '')), '');
  if v_payer.requires_member_no and v_member is null then
    raise exception 'Nomor kartu penjamin wajib diisi untuk %', v_payer.name;
  end if;

  if exists (select 1 from public.doctor_schedules where doctor_id = p_doctor_id) then
    select coalesce(sum(quota), 0), count(*) into v_quota, v_shift_count
      from public.doctor_schedules
     where doctor_id = p_doctor_id and day_of_week = extract(dow from v_today)::int;
    if v_shift_count = 0 then
      raise exception 'Dokter tidak memiliki jadwal praktik hari ini';
    end if;
    select count(*) into v_used from public.visits
     where doctor_id = p_doctor_id and visit_date = v_today and status not in ('batal', 'tidak_hadir');
    if v_used >= v_quota then
      raise exception 'Kuota dokter hari ini sudah penuh (%)', v_quota;
    end if;
  end if;

  begin
    insert into public.queue_counters (poli_id, visit_date, last_number)
    values (p_poli_id, v_today, 1)
    on conflict (poli_id, visit_date)
    do update set last_number = public.queue_counters.last_number + 1
    returning last_number into v_number;

    insert into public.visits (
      patient_id, poli_id, doctor_id, payer_id, payer_member_no, visit_date,
      queue_number, queue_code, visit_type, complaint, registered_by
    ) values (
      p_patient_id, p_poli_id, p_doctor_id, p_payer_id, v_member, v_today,
      v_number, v_poli.queue_prefix || '-' || lpad(v_number::text, 3, '0'),
      case when exists (
        select 1 from public.visits where patient_id = p_patient_id and status = 'selesai'
      ) then 'lama' else 'baru' end,
      nullif(trim(coalesce(p_complaint, '')), ''), auth.uid()
    ) returning * into v_visit;
  exception when unique_violation then
    raise exception 'Pasien sudah terdaftar di poli ini hari ini';
  end;

  insert into public.invoices (visit_id, patient_id, payer_id, coverage_percent)
  values (v_visit.id, p_patient_id, p_payer_id, v_payer.coverage_percent)
  returning id into v_invoice_id;

  insert into public.invoice_items (invoice_id, item_type, description, quantity, unit_price, source_type, source_id)
  values (v_invoice_id, 'konsultasi', 'Konsultasi ' || v_poli.name, 1, v_poli.consultation_fee,
          'visit_consultation', v_visit.id);
  perform private.recalc_invoice(v_invoice_id);
  return v_visit;
end $$;

create function public.update_visit_status(
  p_visit_id uuid, p_status public.visit_status, p_reason text default null
) returns public.visits
language plpgsql security definer set search_path = public as $$
declare
  v_visit public.visits;
  v_role public.user_role := private.my_role();
  v_invoice_id uuid;
begin
  if v_role is null then raise exception 'Akses ditolak untuk peran Anda' using errcode = '42501'; end if;
  select * into v_visit from public.visits where id = p_visit_id for update;
  if not found then raise exception 'Kunjungan tidak ditemukan'; end if;

  if p_status = 'dipanggil' then
    if v_role not in ('registrasi', 'perawat', 'dokter', 'admin') then
      raise exception 'Akses ditolak untuk peran Anda' using errcode = '42501';
    end if;
    if v_visit.status not in ('menunggu', 'dipanggil') then
      raise exception 'Pasien dengan status % tidak dapat dipanggil', v_visit.status;
    end if;
    update public.visits set status = 'dipanggil', called_at = now() where id = p_visit_id returning * into v_visit;

  elsif p_status = 'diperiksa' then
    if v_role not in ('dokter', 'admin') then
      raise exception 'Hanya dokter yang dapat memulai pemeriksaan' using errcode = '42501';
    end if;
    if v_role = 'dokter' and v_visit.doctor_id <> auth.uid() then
      raise exception 'Pasien ini terdaftar pada dokter lain';
    end if;
    if v_visit.status <> 'dipanggil' then
      raise exception 'Pasien harus dipanggil terlebih dahulu';
    end if;
    perform 1 from public.encounters where visit_id = p_visit_id and vitals_recorded_at is not null;
    if not found then raise exception 'Tanda vital belum dicatat'; end if;
    update public.visits set status = 'diperiksa', started_at = now() where id = p_visit_id returning * into v_visit;

  elsif p_status in ('batal', 'tidak_hadir') then
    if v_role not in ('registrasi', 'perawat', 'admin') or (p_status = 'batal' and v_role = 'perawat') then
      raise exception 'Akses ditolak untuk peran Anda' using errcode = '42501';
    end if;
    if v_visit.status not in ('menunggu', 'dipanggil') then
      raise exception 'Kunjungan dengan status % tidak dapat diubah menjadi %', v_visit.status, p_status;
    end if;
    if p_status = 'batal' and nullif(trim(coalesce(p_reason, '')), '') is null then
      raise exception 'Alasan pembatalan wajib diisi';
    end if;
    update public.visits set status = p_status, cancel_reason = nullif(trim(coalesce(p_reason, '')), '')
     where id = p_visit_id returning * into v_visit;
    v_invoice_id := private.invoice_for_visit(p_visit_id);
    update public.invoices set status = 'batal' where id = v_invoice_id;

  else
    raise exception 'Perubahan status ke % tidak diizinkan secara langsung', p_status;
  end if;
  return v_visit;
end $$;

create function public.ensure_encounter(p_visit_id uuid) returns public.encounters
language plpgsql security definer set search_path = public as $$
declare
  v_visit public.visits;
  v_enc public.encounters;
begin
  perform private.require_role('perawat', 'dokter', 'admin');
  select * into v_visit from public.visits where id = p_visit_id;
  if not found then raise exception 'Kunjungan tidak ditemukan'; end if;
  select * into v_enc from public.encounters where visit_id = p_visit_id;
  if found then return v_enc; end if;
  if v_visit.status not in ('dipanggil', 'diperiksa') then
    raise exception 'Pasien belum dipanggil';
  end if;
  insert into public.encounters (visit_id, patient_id, doctor_id)
  values (v_visit.id, v_visit.patient_id, v_visit.doctor_id)
  returning * into v_enc;
  return v_enc;
end $$;

create function public.finalize_encounter(p_encounter_id uuid) returns public.encounters
language plpgsql security definer set search_path = public as $$
declare
  v_enc public.encounters;
  v_visit public.visits;
begin
  perform private.require_role('dokter', 'admin');
  select * into v_enc from public.encounters where id = p_encounter_id for update;
  if not found then raise exception 'Rekam medis tidak ditemukan'; end if;
  if private.my_role() = 'dokter' and v_enc.doctor_id <> auth.uid() then
    raise exception 'Hanya dokter penanggung jawab yang dapat memfinalisasi';
  end if;
  if v_enc.status = 'final' then raise exception 'Rekam medis sudah difinalisasi'; end if;
  select * into v_visit from public.visits where id = v_enc.visit_id for update;
  if v_visit.status <> 'diperiksa' then raise exception 'Pemeriksaan belum dimulai'; end if;
  if v_enc.vitals_recorded_at is null then raise exception 'Tanda vital belum dicatat'; end if;
  if nullif(trim(coalesce(v_enc.assessment, '')), '') is null then
    raise exception 'Asesmen (A pada SOAP) wajib diisi';
  end if;
  perform 1 from public.encounter_diagnoses where encounter_id = p_encounter_id and is_primary;
  if not found then raise exception 'Diagnosis utama wajib dipilih'; end if;

  perform set_config('app.finalizing', 'on', true);
  update public.encounters set status = 'final', finalized_at = now()
   where id = p_encounter_id returning * into v_enc;
  perform set_config('app.finalizing', 'off', true);

  update public.visits set status = 'selesai', finished_at = now() where id = v_visit.id;
  perform private.recalc_invoice(private.invoice_for_visit(v_visit.id));
  return v_enc;
end $$;

-- pharmacy

create function public.set_prescription_status(p_rx_id uuid, p_status public.rx_status)
returns public.prescriptions
language plpgsql security definer set search_path = public as $$
declare v_rx public.prescriptions;
begin
  perform private.require_role('apoteker', 'dokter', 'admin');
  select * into v_rx from public.prescriptions where id = p_rx_id for update;
  if not found then raise exception 'Resep tidak ditemukan'; end if;
  if p_status = 'diproses' then
    if private.my_role() = 'dokter' then raise exception 'Akses ditolak untuk peran Anda' using errcode = '42501'; end if;
    if v_rx.status <> 'menunggu' then raise exception 'Resep sudah diproses'; end if;
    perform 1 from public.encounters where id = v_rx.encounter_id and status = 'final';
    if not found then raise exception 'Resep belum dapat diproses sebelum pemeriksaan selesai'; end if;
  elsif p_status = 'batal' then
    if private.my_role() = 'dokter' and v_rx.doctor_id <> auth.uid() then
      raise exception 'Akses ditolak untuk peran Anda' using errcode = '42501';
    end if;
    if v_rx.status not in ('menunggu', 'diproses') then raise exception 'Resep yang sudah diserahkan tidak dapat dibatalkan'; end if;
  else
    raise exception 'Gunakan fungsi penyerahan obat untuk status %', p_status;
  end if;
  update public.prescriptions set status = p_status where id = p_rx_id returning * into v_rx;
  if p_status = 'batal' then
    perform private.recalc_invoice(private.invoice_for_visit(v_rx.visit_id));
  end if;
  return v_rx;
end $$;

create function public.dispense_prescription(p_rx_id uuid) returns public.prescriptions
language plpgsql security definer set search_path = public as $$
declare
  v_rx public.prescriptions;
  v_item record;
  v_med public.medicines;
  v_invoice_id uuid;
begin
  perform private.require_role('apoteker', 'admin');
  select * into v_rx from public.prescriptions where id = p_rx_id for update;
  if not found then raise exception 'Resep tidak ditemukan'; end if;
  if v_rx.status not in ('menunggu', 'diproses') then
    raise exception 'Resep dengan status % tidak dapat diserahkan', v_rx.status;
  end if;
  perform 1 from public.encounters where id = v_rx.encounter_id and status = 'final';
  if not found then raise exception 'Resep belum dapat diproses sebelum pemeriksaan selesai'; end if;
  perform 1 from public.prescription_items where prescription_id = p_rx_id;
  if not found then raise exception 'Resep tidak memiliki item obat'; end if;

  v_invoice_id := private.invoice_for_visit(v_rx.visit_id);

  for v_item in
    select * from public.prescription_items where prescription_id = p_rx_id order by medicine_id
  loop
    select * into v_med from public.medicines where id = v_item.medicine_id for update;
    if v_med.stock < v_item.quantity then
      raise exception 'Stok % tidak cukup (tersedia %, diminta %)', v_med.name, v_med.stock, v_item.quantity;
    end if;
    update public.medicines set stock = stock - v_item.quantity where id = v_med.id;
    insert into public.stock_movements (medicine_id, movement_type, quantity, balance_after,
                                        reference_type, reference_id, note, created_by)
    values (v_med.id, 'keluar', -v_item.quantity, v_med.stock - v_item.quantity,
            'prescription', p_rx_id, 'Resep ' || v_rx.rx_no, auth.uid());
    update public.prescription_items set dispensed_quantity = v_item.quantity where id = v_item.id;
    insert into public.invoice_items (invoice_id, item_type, description, quantity, unit_price, source_type, source_id)
    values (v_invoice_id, 'obat', v_med.name || coalesce(' ' || v_med.strength, ''),
            v_item.quantity, v_item.unit_price, 'prescription_item', v_item.id);
  end loop;

  update public.prescriptions
     set status = 'diserahkan', dispensed_by = auth.uid(), dispensed_at = now()
   where id = p_rx_id returning * into v_rx;
  perform private.recalc_invoice(v_invoice_id);
  return v_rx;
end $$;

create function public.adjust_stock(
  p_medicine_id uuid, p_type public.stock_move_type, p_quantity int, p_note text default null
) returns public.medicines
language plpgsql security definer set search_path = public as $$
declare
  v_med public.medicines;
  v_new_stock int;
begin
  perform private.require_role('apoteker', 'admin');
  if p_type = 'keluar' then raise exception 'Pengeluaran stok hanya melalui penyerahan resep'; end if;
  if p_quantity is null or p_quantity = 0 then raise exception 'Jumlah tidak boleh nol'; end if;
  if p_type = 'masuk' and p_quantity < 0 then raise exception 'Jumlah stok masuk harus positif'; end if;
  select * into v_med from public.medicines where id = p_medicine_id for update;
  if not found then raise exception 'Obat tidak ditemukan'; end if;
  v_new_stock := v_med.stock + p_quantity;
  if v_new_stock < 0 then
    raise exception 'Stok tidak boleh negatif (tersedia %)', v_med.stock;
  end if;
  update public.medicines set stock = v_new_stock where id = p_medicine_id returning * into v_med;
  insert into public.stock_movements (medicine_id, movement_type, quantity, balance_after, note, created_by)
  values (p_medicine_id, p_type, p_quantity, v_new_stock, nullif(trim(coalesce(p_note, '')), ''), auth.uid());
  return v_med;
end $$;

-- laboratory

create function public.create_lab_order(p_encounter_id uuid, p_test_ids uuid[], p_note text default null)
returns public.lab_orders
language plpgsql security definer set search_path = public as $$
declare
  v_enc public.encounters;
  v_order public.lab_orders;
  v_test public.lab_tests;
  v_item_id uuid;
  v_invoice_id uuid;
  v_test_id uuid;
begin
  perform private.require_role('dokter', 'admin');
  select * into v_enc from public.encounters where id = p_encounter_id;
  if not found then raise exception 'Rekam medis tidak ditemukan'; end if;
  if private.my_role() = 'dokter' and v_enc.doctor_id <> auth.uid() then
    raise exception 'Hanya dokter penanggung jawab yang dapat memesan pemeriksaan';
  end if;
  if v_enc.status = 'final' then raise exception 'Rekam medis sudah difinalisasi dan tidak dapat diubah'; end if;
  if p_test_ids is null or cardinality(p_test_ids) = 0 then
    raise exception 'Pilih minimal satu jenis pemeriksaan';
  end if;

  insert into public.lab_orders (encounter_id, visit_id, patient_id, doctor_id, clinical_note)
  values (v_enc.id, v_enc.visit_id, v_enc.patient_id, v_enc.doctor_id, nullif(trim(coalesce(p_note, '')), ''))
  returning * into v_order;
  v_invoice_id := private.invoice_for_visit(v_enc.visit_id);

  foreach v_test_id in array (select array(select distinct unnest(p_test_ids))) loop
    select * into v_test from public.lab_tests where id = v_test_id and is_active;
    if not found then raise exception 'Jenis pemeriksaan tidak ditemukan atau nonaktif'; end if;
    insert into public.lab_order_items (lab_order_id, lab_test_id, unit_price, unit, ref_low, ref_high, ref_text)
    values (v_order.id, v_test.id, v_test.price, v_test.unit, v_test.ref_low, v_test.ref_high, v_test.ref_text)
    returning id into v_item_id;
    insert into public.invoice_items (invoice_id, item_type, description, quantity, unit_price, source_type, source_id)
    values (v_invoice_id, 'laboratorium', v_test.name, 1, v_test.price, 'lab_order_item', v_item_id);
  end loop;
  perform private.recalc_invoice(v_invoice_id);
  return v_order;
end $$;

create function public.cancel_lab_order(p_order_id uuid) returns public.lab_orders
language plpgsql security definer set search_path = public as $$
declare
  v_order public.lab_orders;
  v_invoice_id uuid;
begin
  perform private.require_role('dokter', 'admin');
  select * into v_order from public.lab_orders where id = p_order_id for update;
  if not found then raise exception 'Order laboratorium tidak ditemukan'; end if;
  if private.my_role() = 'dokter' and v_order.doctor_id <> auth.uid() then
    raise exception 'Hanya dokter pemesan yang dapat membatalkan order';
  end if;
  if v_order.status <> 'dipesan' then raise exception 'Order yang sudah diproses tidak dapat dibatalkan'; end if;
  v_invoice_id := private.invoice_for_visit(v_order.visit_id);
  delete from public.invoice_items
   where source_type = 'lab_order_item'
     and source_id in (select id from public.lab_order_items where lab_order_id = p_order_id);
  update public.lab_orders set status = 'batal' where id = p_order_id returning * into v_order;
  perform private.recalc_invoice(v_invoice_id);
  return v_order;
end $$;

create function public.save_lab_result(
  p_item_id uuid, p_value text, p_numeric numeric default null, p_note text default null
) returns public.lab_order_items
language plpgsql security definer set search_path = public as $$
declare
  v_item public.lab_order_items;
  v_order public.lab_orders;
  v_flag public.lab_flag;
begin
  perform private.require_role('analis_lab', 'admin');
  select * into v_item from public.lab_order_items where id = p_item_id for update;
  if not found then raise exception 'Item pemeriksaan tidak ditemukan'; end if;
  select * into v_order from public.lab_orders where id = v_item.lab_order_id for update;
  if v_order.status not in ('dipesan', 'diproses') then
    raise exception 'Order laboratorium berstatus % tidak dapat diubah', v_order.status;
  end if;
  if nullif(trim(coalesce(p_value, '')), '') is null then raise exception 'Hasil pemeriksaan wajib diisi'; end if;

  if p_numeric is not null then
    v_flag := case
      when v_item.ref_low is not null and p_numeric < v_item.ref_low then 'rendah'
      when v_item.ref_high is not null and p_numeric > v_item.ref_high then 'tinggi'
      else 'normal' end;
  end if;
  update public.lab_order_items
     set result_value = trim(p_value), result_numeric = p_numeric, flag = v_flag,
         note = nullif(trim(coalesce(p_note, '')), ''), resulted_by = auth.uid(), resulted_at = now()
   where id = p_item_id returning * into v_item;
  update public.lab_orders set status = 'diproses' where id = v_order.id and status = 'dipesan';
  return v_item;
end $$;

create function public.complete_lab_order(p_order_id uuid) returns public.lab_orders
language plpgsql security definer set search_path = public as $$
declare
  v_order public.lab_orders;
  v_invoice_id uuid;
begin
  perform private.require_role('analis_lab', 'admin');
  select * into v_order from public.lab_orders where id = p_order_id for update;
  if not found then raise exception 'Order laboratorium tidak ditemukan'; end if;
  if v_order.status not in ('dipesan', 'diproses') then
    raise exception 'Order laboratorium berstatus % tidak dapat diselesaikan', v_order.status;
  end if;
  perform 1 from public.lab_order_items where lab_order_id = p_order_id and result_value is null;
  if found then raise exception 'Seluruh hasil pemeriksaan harus diisi sebelum verifikasi'; end if;
  update public.lab_orders
     set status = 'selesai', completed_at = now(), verified_by = auth.uid()
   where id = p_order_id returning * into v_order;
  v_invoice_id := private.invoice_for_visit(v_order.visit_id);
  perform private.recalc_invoice(v_invoice_id);
  return v_order;
end $$;

-- billing

create function public.set_invoice_discount(p_invoice_id uuid, p_discount numeric, p_reason text default null)
returns public.invoices
language plpgsql security definer set search_path = public as $$
declare v_inv public.invoices;
begin
  perform private.require_role('kasir', 'admin');
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'Tagihan tidak ditemukan'; end if;
  if v_inv.status = 'batal' then raise exception 'Tagihan sudah dibatalkan'; end if;
  if p_discount is null or p_discount < 0 then raise exception 'Diskon tidak boleh negatif'; end if;
  if p_discount > v_inv.subtotal then raise exception 'Diskon melebihi total tagihan'; end if;
  if p_discount > 0 and nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'Alasan diskon wajib diisi';
  end if;
  update public.invoices set discount = p_discount, discount_reason = nullif(trim(coalesce(p_reason, '')), '')
   where id = p_invoice_id;
  perform private.recalc_invoice(p_invoice_id);
  select * into v_inv from public.invoices where id = p_invoice_id;
  if v_inv.paid_amount > v_inv.total_due then
    raise exception 'Diskon membuat pembayaran melebihi tagihan';
  end if;
  return v_inv;
end $$;

create function public.record_payment(
  p_invoice_id uuid, p_amount numeric, p_method public.payment_method,
  p_reference text default null, p_note text default null
) returns public.payments
language plpgsql security definer set search_path = public as $$
declare
  v_inv public.invoices;
  v_visit public.visits;
  v_pay public.payments;
  v_remaining numeric;
begin
  perform private.require_role('kasir', 'admin');
  select * into v_inv from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'Tagihan tidak ditemukan'; end if;
  if v_inv.status = 'batal' then raise exception 'Tagihan sudah dibatalkan'; end if;
  if v_inv.status = 'lunas' then raise exception 'Tagihan sudah lunas'; end if;
  select * into v_visit from public.visits where id = v_inv.visit_id;
  if v_visit.status <> 'selesai' then raise exception 'Pemeriksaan belum selesai, tagihan belum dapat dibayar'; end if;
  perform 1 from public.prescriptions where visit_id = v_inv.visit_id and status in ('menunggu', 'diproses');
  if found then raise exception 'Resep belum diserahkan, tagihan belum final'; end if;
  perform 1 from public.lab_orders where visit_id = v_inv.visit_id and status in ('dipesan', 'diproses');
  if found then raise exception 'Hasil laboratorium belum selesai, tagihan belum final'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Jumlah pembayaran harus lebih dari nol'; end if;
  if p_method <> 'tunai' and nullif(trim(coalesce(p_reference, '')), '') is null then
    raise exception 'Nomor referensi wajib diisi untuk metode non tunai';
  end if;
  v_remaining := v_inv.total_due - v_inv.paid_amount;
  if p_amount > v_remaining then
    raise exception 'Jumlah melebihi sisa tagihan (sisa %)', v_remaining;
  end if;
  insert into public.payments (invoice_id, amount, method, reference_no, note, received_by)
  values (p_invoice_id, p_amount, p_method, nullif(trim(coalesce(p_reference, '')), ''),
          nullif(trim(coalesce(p_note, '')), ''), auth.uid())
  returning * into v_pay;
  perform private.recalc_invoice(p_invoice_id);
  return v_pay;
end $$;

-- public queue board (no personal data)

create function public.queue_display()
returns table (
  poli_name text, queue_prefix text, room text, current_code text,
  current_status public.visit_status, waiting_count int, next_code text
)
language sql stable security definer set search_path = public as $$
  select p.name, p.queue_prefix::text, p.room,
    (select v.queue_code from public.visits v
      where v.poli_id = p.id and v.visit_date = private.app_today() and v.status in ('dipanggil', 'diperiksa')
      order by v.called_at desc nulls last limit 1),
    (select v.status from public.visits v
      where v.poli_id = p.id and v.visit_date = private.app_today() and v.status in ('dipanggil', 'diperiksa')
      order by v.called_at desc nulls last limit 1),
    (select count(*)::int from public.visits v
      where v.poli_id = p.id and v.visit_date = private.app_today() and v.status = 'menunggu'),
    (select v.queue_code from public.visits v
      where v.poli_id = p.id and v.visit_date = private.app_today() and v.status = 'menunggu'
      order by v.queue_number limit 1)
  from public.polis p
  where p.is_active
  order by p.queue_prefix
$$;

-- dashboard and reports

create function public.dashboard_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_today date := private.app_today();
  v_role public.user_role := private.my_role();
  v_result jsonb;
begin
  if v_role is null then raise exception 'Akses ditolak untuk peran Anda' using errcode = '42501'; end if;
  v_result := jsonb_build_object(
    'visits_today', (select count(*) from public.visits where visit_date = v_today and status <> 'batal'),
    'waiting', (select count(*) from public.visits where visit_date = v_today and status = 'menunggu'),
    'in_progress', (select count(*) from public.visits where visit_date = v_today and status in ('dipanggil', 'diperiksa')),
    'done', (select count(*) from public.visits where visit_date = v_today and status = 'selesai'),
    'rx_pending', (select count(*) from public.prescriptions where status in ('menunggu', 'diproses')),
    'lab_pending', (select count(*) from public.lab_orders where status in ('dipesan', 'diproses')),
    'low_stock', (select count(*) from public.medicines where is_active and stock <= min_stock),
    'unpaid', (select count(*) from public.invoices where status in ('belum_bayar', 'sebagian')
                 and visit_id in (select id from public.visits where status = 'selesai'))
  );
  if v_role in ('admin', 'kasir') then
    v_result := v_result || jsonb_build_object(
      'revenue_today',
      (select coalesce(sum(amount), 0) from public.payments where (paid_at at time zone 'Asia/Jakarta')::date = v_today));
  end if;
  return v_result;
end $$;

create function public.report_summary(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.require_role('admin', 'kasir');
  if p_from is null or p_to is null or p_from > p_to then raise exception 'Rentang tanggal tidak valid'; end if;
  if p_to - p_from > 366 then raise exception 'Rentang laporan maksimal 366 hari'; end if;
  return jsonb_build_object(
    'visits_total', (select count(*) from public.visits where visit_date between p_from and p_to and status <> 'batal'),
    'visits_by_status', coalesce((select jsonb_object_agg(status, c) from (
        select status, count(*) c from public.visits where visit_date between p_from and p_to group by status) s), '{}'),
    'visits_by_poli', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'count', c) order by c desc) from (
        select p.name, count(*) c from public.visits v join public.polis p on p.id = v.poli_id
         where v.visit_date between p_from and p_to and v.status <> 'batal' group by p.name) s), '[]'),
    'visits_by_day', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'count', c) order by d) from (
        select visit_date d, count(*) c from public.visits
         where visit_date between p_from and p_to and status <> 'batal' group by visit_date) s), '[]'),
    'revenue_total', (select coalesce(sum(amount), 0) from public.payments
        where (paid_at at time zone 'Asia/Jakarta')::date between p_from and p_to),
    'revenue_by_method', coalesce((select jsonb_agg(jsonb_build_object('method', method, 'amount', a) order by a desc) from (
        select method, sum(amount) a from public.payments
         where (paid_at at time zone 'Asia/Jakarta')::date between p_from and p_to group by method) s), '[]'),
    'top_diagnoses', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'name', name, 'count', c) order by c desc) from (
        select d.icd10_code code, i.name, count(*) c
          from public.encounter_diagnoses d
          join public.icd10_codes i on i.code = d.icd10_code
          join public.encounters e on e.id = d.encounter_id
          join public.visits v on v.id = e.visit_id
         where v.visit_date between p_from and p_to and e.status = 'final'
         group by d.icd10_code, i.name order by count(*) desc limit 10) s), '[]'),
    'avg_wait_minutes', (select round(avg(extract(epoch from (started_at - created_at)) / 60)::numeric, 1)
        from public.visits where visit_date between p_from and p_to and started_at is not null)
  );
end $$;

-- execute privileges

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant usage on schema private to authenticated;
grant execute on function private.my_role(), private.has_role(public.user_role[]),
  private.app_today(), private.next_doc_no(text) to authenticated;

grant execute on function
  public.register_visit(uuid, uuid, uuid, uuid, text, text),
  public.update_visit_status(uuid, public.visit_status, text),
  public.ensure_encounter(uuid),
  public.finalize_encounter(uuid),
  public.set_prescription_status(uuid, public.rx_status),
  public.dispense_prescription(uuid),
  public.adjust_stock(uuid, public.stock_move_type, int, text),
  public.create_lab_order(uuid, uuid[], text),
  public.cancel_lab_order(uuid),
  public.save_lab_result(uuid, text, numeric, text),
  public.complete_lab_order(uuid),
  public.set_invoice_discount(uuid, numeric, text),
  public.record_payment(uuid, numeric, public.payment_method, text, text),
  public.dashboard_stats(),
  public.report_summary(date, date)
to authenticated;

grant execute on function public.queue_display() to anon, authenticated;
