-- Synthetic dataset for screenshots and demos. NOT clinical data.
-- Runs through the real business functions (register_visit, finalize_encounter,
-- dispense_prescription, record_payment, ...) as the matching staff member,
-- then moves timestamps so each day looks like a working day.
-- Requires superuser (it disables triggers briefly to move timestamps).

create schema if not exists preview;

-- time travel helper: only active while app.fake_today is set in the session
create or replace function private.app_today() returns date language sql stable as $$
  select coalesce(nullif(current_setting('app.fake_today', true), '')::date, (now() at time zone 'Asia/Jakarta')::date)
$$;

drop table if exists preview.staff;
create table preview.staff (key text primary key, id uuid not null default gen_random_uuid(), role public.user_role, email text, name text, poli_code text);

insert into preview.staff (key, role, email, name, poli_code) values
  ('admin1', 'admin', 'admin@simrs.test', 'Administrator Sistem', null),
  ('reg1', 'registrasi', 'registrasi@simrs.test', 'Rina Wulandari', null),
  ('reg2', 'registrasi', 'registrasi2@simrs.test', 'Dedi Kurniawan', null),
  ('nurse1', 'perawat', 'perawat@simrs.test', 'Budi Santoso', null),
  ('nurse2', 'perawat', 'perawat2@simrs.test', 'Wulan Sari', null),
  ('nurse3', 'perawat', 'perawat3@simrs.test', 'Eko Prasetyo', null),
  ('pharm1', 'apoteker', 'apoteker@simrs.test', 'Apt. Maya Kusuma', null),
  ('pharm2', 'apoteker', 'apoteker2@simrs.test', 'Apt. Rudi Hartono', null),
  ('lab1', 'analis_lab', 'lab@simrs.test', 'Dewi Lestari', null),
  ('lab2', 'analis_lab', 'lab2@simrs.test', 'Imam Fauzi', null),
  ('cash1', 'kasir', 'kasir@simrs.test', 'Fajar Nugroho', null),
  ('cash2', 'kasir', 'kasir2@simrs.test', 'Tuti Handayani', null),
  ('dok_umum1', 'dokter', 'dr.umum@simrs.test', 'dr. Arief Pratama', 'UMUM'),
  ('dok_umum2', 'dokter', 'dr.umum2@simrs.test', 'dr. Nadia Rahmawati', 'UMUM'),
  ('dok_anak1', 'dokter', 'dr.anak@simrs.test', 'dr. Sinta Maharani, Sp.A', 'ANAK'),
  ('dok_anak2', 'dokter', 'dr.anak2@simrs.test', 'dr. Yusuf Hakim, Sp.A', 'ANAK'),
  ('dok_dalam1', 'dokter', 'dr.dalam@simrs.test', 'dr. Hendra Wijaya, Sp.PD', 'PDAL'),
  ('dok_obgyn1', 'dokter', 'dr.obgyn@simrs.test', 'dr. Laras Ayu, Sp.OG', 'OBGYN'),
  ('dok_gigi1', 'dokter', 'dr.gigi@simrs.test', 'drg. Yoga Permana', 'GIGI');

insert into auth.users (id, email) select id, email from preview.staff;
insert into public.profiles (id, full_name, email, role, poli_id, str_number, specialization, phone)
select s.id, s.name, s.email, s.role, p.id,
       case when s.role = 'dokter' then 'STR-' || lpad((row_number() over (order by s.key) + 3100)::text, 6, '0') end,
       case s.poli_code when 'UMUM' then 'Dokter umum' when 'ANAK' then 'Spesialis anak' when 'PDAL' then 'Spesialis penyakit dalam'
            when 'OBGYN' then 'Spesialis kebidanan dan kandungan' when 'GIGI' then 'Dokter gigi' end,
       '08123' || lpad((row_number() over (order by s.key) * 7919 % 1000000)::text, 6, '0')
from preview.staff s left join public.polis p on p.code = s.poli_code;

insert into public.doctor_schedules (doctor_id, day_of_week, start_time, end_time, quota)
select s.id, d, '08:00', '20:00', 60 from preview.staff s, generate_series(0, 6) d where s.role = 'dokter';

-- diagnosis catalogue used by the generator
drop table if exists preview.dx;
create table preview.dx (code text primary key, complaint text, meds text[], labs text[], fever boolean default false, hyper boolean default false, lowspo2 boolean default false);
insert into preview.dx (code, complaint, meds, labs, fever, hyper, lowspo2) values
 ('J06.9','Batuk pilek dan nyeri tenggorokan sejak 3 hari','{OBT-001:10:3 x 1 sesudah makan,OBT-010:5:1 x 1 malam hari,OBT-014:10:3 x 1 sesudah makan,OBT-030:10:1 x 1}','{}',false,false,false),
 ('A09','Diare cair sejak 2 hari disertai mual','{OBT-020:10:Diminum setiap selesai BAB,OBT-021:10:1 x 1,OBT-009:15:3 x 1 sesudah makan}','{FES-LKP}',false,false,false),
 ('K30','Nyeri ulu hati dan perut kembung','{OBT-016:14:1 x 1 sebelum makan,OBT-017:30:3 x 1 sebelum makan,OBT-018:10:3 x 1 sebelum makan}','{}',false,false,false),
 ('R50.9','Demam sejak 2 hari','{OBT-001:15:3 x 1 sesudah makan,OBT-030:10:1 x 1}','{HEM-HB,HEM-LEU,HEM-TRO}',true,false,false),
 ('M54.5','Nyeri punggung bawah setelah mengangkat beban','{OBT-004:10:2 x 1 sesudah makan,OBT-001:10:3 x 1 bila nyeri}','{}',false,false,false),
 ('I10','Pusing dan tengkuk terasa berat, kontrol tekanan darah','{OBT-022:30:1 x 1 pagi,OBT-023:30:2 x 1}','{KIM-KOL,KIM-CR}',false,true,false),
 ('K29.7','Perih ulu hati dan mual','{OBT-016:14:1 x 1 sebelum makan,OBT-017:30:3 x 1 sebelum makan}','{}',false,false,false),
 ('J02.9','Nyeri menelan sejak 2 hari','{OBT-005:15:3 x 1 sesudah makan,OBT-001:10:3 x 1 bila demam}','{HEM-LEU}',true,false,false),
 ('L30.9','Gatal dan kemerahan pada kulit','{OBT-031:1:2 x oles tipis,OBT-010:7:1 x 1 malam hari}','{}',false,false,false),
 ('B34.9','Demam, nyeri otot, dan lemas','{OBT-001:15:3 x 1 sesudah makan,OBT-030:10:1 x 1,OBT-029:10:1 x 1}','{HEM-HB,HEM-LEU}',true,false,false),
 ('J20.9','Batuk berdahak lebih dari 5 hari','{OBT-014:15:3 x 1 sesudah makan,OBT-005:15:3 x 1 sesudah makan,OBT-001:10:3 x 1 bila demam}','{}',false,false,false),
 ('N39.0','Nyeri saat buang air kecil dan sering berkemih','{OBT-008:10:2 x 1 sesudah makan,OBT-001:6:3 x 1 bila nyeri}','{URI-LKP}',false,false,false),
 ('J03.9','Nyeri menelan disertai demam','{OBT-005:15:3 x 1 sesudah makan,OBT-033:1:3 x 1 sendok takar}','{HEM-LEU}',true,false,false),
 ('B01.9','Bintil berisi cairan di kulit disertai demam','{OBT-001:10:3 x 1 sesudah makan,OBT-031:1:2 x oles tipis}','{}',true,false,false),
 ('H66.9','Nyeri telinga dan demam','{OBT-005:15:3 x 1 sesudah makan,OBT-001:10:3 x 1 bila nyeri}','{}',true,false,false),
 ('J45.9','Sesak napas dan mengi kambuh','{OBT-013:15:3 x 1,OBT-015:6:2 x 1 sesudah makan}','{}',false,false,true),
 ('Z23','Imunisasi sesuai jadwal','{}','{}',false,false,false),
 ('L20.9','Ruam gatal berulang','{OBT-031:1:2 x oles tipis,OBT-010:7:1 x 1 malam hari}','{}',false,false,false),
 ('E11.9','Kontrol gula darah, sering haus dan lemas','{OBT-025:60:2 x 1 sesudah makan,OBT-026:30:1 x 1 pagi}','{KIM-GDS,KIM-A1C,KIM-KOL}',false,false,false),
 ('E78.5','Kontrol kolesterol, tengkuk terasa pegal','{OBT-027:30:1 x 1 malam}','{KIM-KOL,KIM-LDL,KIM-TG}',false,false,false),
 ('K21.9','Rasa terbakar di dada dan asam naik','{OBT-016:14:1 x 1 sebelum makan,OBT-017:30:3 x 1 sebelum makan}','{}',false,false,false),
 ('M10.9','Nyeri dan bengkak pada sendi jempol kaki','{OBT-004:10:2 x 1 sesudah makan,OBT-028:30:1 x 1}','{KIM-UA}',false,false,false),
 ('J44.9','Sesak napas dan batuk kronis','{OBT-013:30:3 x 1,OBT-014:20:3 x 1 sesudah makan}','{}',false,false,true),
 ('E66.9','Konsultasi berat badan berlebih','{}','{KIM-GDP,KIM-KOL,KIM-TG}',false,false,false),
 ('I50.9','Sesak saat beraktivitas dan kaki bengkak','{OBT-022:30:1 x 1 pagi}','{KIM-CR,KIM-UR}',false,true,true),
 ('Z34.9','Kontrol kehamilan rutin','{OBT-029:30:1 x 1,OBT-030:30:1 x 1}','{HEM-HB,URI-LKP}',false,false,false),
 ('N76.0','Keputihan berbau dan gatal','{OBT-009:14:2 x 1 sesudah makan}','{}',false,false,false),
 ('N30.0','Nyeri saat berkemih','{OBT-035:10:2 x 1 sesudah makan,OBT-001:6:3 x 1 bila nyeri}','{URI-LKP}',false,false,false),
 ('D64.9','Lemas, pusing, dan tampak pucat','{OBT-029:30:1 x 1,OBT-030:30:1 x 1}','{HEM-HB,HEM-HCT}',false,false,false),
 ('R10.4','Nyeri perut bagian bawah','{OBT-018:10:3 x 1 sebelum makan,OBT-001:6:3 x 1 bila nyeri}','{URI-LKP}',false,false,false),
 ('B37.9','Keputihan disertai gatal','{OBT-031:1:2 x oles tipis}','{}',false,false,false),
 ('K02.9','Gigi berlubang dan ngilu','{OBT-003:10:3 x 1 sesudah makan,OBT-005:15:3 x 1 sesudah makan}','{}',false,false,false),
 ('K04.0','Gigi berdenyut nyeri hebat','{OBT-005:15:3 x 1 sesudah makan,OBT-004:10:2 x 1 sesudah makan,OBT-001:10:3 x 1 bila nyeri}','{}',false,false,false),
 ('K05.1','Gusi bengkak dan mudah berdarah','{OBT-032:1:Kumur 2 x sehari,OBT-003:10:3 x 1 sesudah makan}','{}',false,false,false),
 ('Z00.0','Pemeriksaan kesehatan rutin','{}','{HEM-HB,KIM-GDS}',false,false,false);

-- patients
do $$
declare
  male text[] := array['Ahmad','Budi','Cahyo','Dimas','Eko','Fajar','Gilang','Hendra','Irfan','Joko','Kevin','Lukman','Mahendra','Nanda','Oky','Prasetyo','Rizky','Satria','Teguh','Wahyu','Yoga','Zainal','Agus','Bagus','Dedi','Firman','Hari','Imam','Rudi','Slamet','Bambang','Yusuf','Andi','Reza','Surya','Taufik','Arif','Galih'];
  female text[] := array['Siti','Dewi','Rina','Putri','Ayu','Wulan','Sari','Lestari','Nur','Fitri','Indah','Maya','Rani','Tuti','Yuni','Ratna','Endang','Lina','Mega','Novi','Citra','Dian','Eka','Anita','Bella','Aisyah','Nadia','Sinta','Laras','Mawar','Kartika','Larasati','Intan','Retno'];
  lastn text[] := array['Santoso','Wijaya','Pratama','Hidayat','Kusuma','Saputra','Nugroho','Rahayu','Setiawan','Permana','Utami','Hartono','Susanto','Maharani','Ramadhan','Firmansyah','Wibowo','Lestari','Purnomo','Handayani','Siregar','Nasution','Gunawan','Halim','Suryanto','Kurniawan','Pangestu','Syahputra','Anggraini','Budiman'];
  streets text[] := array['Jl. Keputih Tegal','Jl. Raya Gubeng','Jl. Manyar Kertoarjo','Jl. Dharmahusada','Jl. Kertajaya','Jl. Ngagel Jaya','Jl. Rungkut Madya','Jl. Mulyorejo','Jl. Sukolilo','Jl. Darmo Permai','Jl. Wonokromo','Jl. Tenggilis Mejoyo','Jl. Gayungsari','Jl. Kenjeran','Jl. Menur','Jl. Nginden Semolo'];
  birthp text[] := array['Surabaya','Sidoarjo','Malang','Gresik','Mojokerto','Jombang','Kediri','Lamongan','Madiun','Pasuruan'];
  alg text[] := array['penisilin','sulfa','NSAID','amoxicillin','aspirin','debu','seafood'];
  occ text[] := array['Karyawan swasta','Wiraswasta','Guru','Ibu rumah tangga','Pelajar','Mahasiswa','PNS','Pedagang','Buruh','Pensiunan','Perawat','Sopir'];
  n int := 480; i int; r float; sex_ public.sex_type; age_y int; fn text; bd date; payer public.payers; pr float; allergies text[];
  payers_umum uuid; payers_bpjs uuid; payers_asr uuid; payers_corp uuid; member text; pid uuid; reg uuid;
begin
  select id into payers_umum from public.payers where payer_type = 'umum';
  select id into payers_bpjs from public.payers where payer_type = 'bpjs';
  select id into payers_asr from public.payers where payer_type = 'asuransi';
  select id into payers_corp from public.payers where payer_type = 'perusahaan';
  select id into reg from preview.staff where key = 'reg1';
  perform set_config('request.jwt.claim.sub', reg::text, true);
  for i in 1..n loop
    r := random();
    if r < 0.19 then age_y := 1 + floor(random() * 14); sex_ := case when random() < 0.5 then 'L' else 'P' end;
    elsif r < 0.55 then age_y := 17 + floor(random() * 48); sex_ := 'P';
    elsif r < 0.85 then age_y := 17 + floor(random() * 50); sex_ := 'L';
    else age_y := 55 + floor(random() * 28); sex_ := case when random() < 0.5 then 'L' else 'P' end;
    end if;
    bd := (date '2026-11-17' - (age_y * 365 + floor(random() * 360))::int);
    fn := case when sex_ = 'L' then male[1 + floor(random() * array_length(male, 1))] else female[1 + floor(random() * array_length(female, 1))] end
          || ' ' || lastn[1 + floor(random() * array_length(lastn, 1))];
    if age_y < 15 and random() < 0.5 then fn := fn; end if;
    pr := random();
    allergies := '{}';
    if random() < 0.14 then allergies := array[alg[1 + floor(random() * array_length(alg, 1))]]; end if;
    if pr < 0.46 then pid := payers_umum; member := null;
    elsif pr < 0.80 then pid := payers_bpjs; member := '000' || lpad((floor(random() * 9999999999))::bigint::text, 10, '0');
    elsif pr < 0.95 then pid := payers_asr; member := 'ASR-' || lpad((floor(random() * 999999))::int::text, 6, '0');
    else pid := payers_corp; member := null;
    end if;
    insert into public.patients (nik, full_name, birth_place, birth_date, sex, blood_type, marital_status, occupation, address, phone, emergency_name, emergency_phone, emergency_relation, allergies, payer_id, payer_member_no, created_by)
    values (
      '3578' || lpad((100000 + i * 37)::text, 6, '0') || lpad((1000 + i)::text, 6, '0'),
      fn, birthp[1 + floor(random() * array_length(birthp, 1))], bd, sex_,
      (array['A','B','AB','O'])[1 + floor(random() * 4)],
      case when age_y < 17 then 'belum_menikah' else (array['belum_menikah','menikah','menikah','menikah','cerai','janda_duda'])[1 + floor(random() * 6)] end,
      case when age_y < 6 then null when age_y < 17 then 'Pelajar' else occ[1 + floor(random() * array_length(occ, 1))] end,
      streets[1 + floor(random() * array_length(streets, 1))] || ' No. ' || (1 + floor(random() * 120))::int || ', RT 0' || (1 + floor(random() * 8))::int || '/RW 0' || (1 + floor(random() * 6))::int || ', Surabaya',
      '0812' || lpad((floor(random() * 99999999))::bigint::text, 8, '0'),
      split_part(fn, ' ', 1) || ' ' || lastn[1 + floor(random() * array_length(lastn, 1))],
      '0813' || lpad((floor(random() * 99999999))::bigint::text, 8, '0'),
      (array['Suami','Istri','Orang tua','Anak','Saudara'])[1 + floor(random() * 5)],
      allergies, pid, member, reg);
  end loop;
end $$;

-- helpers
create or replace function preview.act(p_key text) returns uuid language plpgsql as $$
declare v uuid;
begin
  select id into v from preview.staff where key = p_key;
  perform set_config('request.jwt.claim.sub', v::text, true);
  return v;
end $$;

create or replace function preview.act_role(p_role text) returns uuid language plpgsql as $$
declare v uuid;
begin
  select id into v from preview.staff where role = p_role::public.user_role order by random() limit 1;
  perform set_config('request.jwt.claim.sub', v::text, true);
  return v;
end $$;

create or replace function preview.lab_value(p_code text, lo numeric, hi numeric, p_abn boolean, out v_text text, out v_num numeric)
language plpgsql as $$
declare x numeric; digits int;
begin
  if lo is null and hi is null then
    v_num := null;
    v_text := case
      when p_code in ('IMU-NS1','IMU-HBS','IMU-WID','URI-HCG') then case when p_abn then 'Positif' else 'Negatif' end
      else case when p_abn then 'Ditemukan kelainan, lihat catatan' else 'Dalam batas normal' end end;
    return;
  end if;
  if lo is not null and hi is not null then
    if p_abn then x := case when random() < 0.5 then hi * (1.06 + random() * 0.35) else lo * (0.55 + random() * 0.4) end;
    else x := lo + random() * (hi - lo); end if;
  elsif hi is not null then
    x := case when p_abn then hi * (1.06 + random() * 0.5) else hi * (0.45 + random() * 0.5) end;
  else
    x := case when p_abn then lo * (0.5 + random() * 0.45) else lo * (1.06 + random() * 0.5) end;
  end if;
  digits := case when coalesce(hi, lo) >= 1000 then -2 when coalesce(hi, lo) >= 100 then 0 else 1 end;
  v_num := round(x, digits);
  v_text := replace(v_num::text, '.', ',');
end $$;

create or replace function preview.restock(p_med uuid, p_need int, p_ts timestamptz) returns void language plpgsql as $$
declare m public.medicines; add_q int;
begin
  select * into m from public.medicines where id = p_med for update;
  if m.stock >= p_need then return; end if;
  add_q := p_need - m.stock + m.min_stock * 4 + floor(random() * 40)::int;
  update public.medicines set stock = stock + add_q where id = p_med;
  insert into public.stock_movements (medicine_id, movement_type, quantity, balance_after, note, created_by, created_at)
  values (p_med, 'masuk', add_q, m.stock + add_q, 'Penerimaan dari pemasok', (select id from preview.staff where key = 'pharm1'), p_ts);
end $$;

-- one complete visit; p_target decides how far the visit has progressed
create or replace function preview.run_visit(p_day date, p_slot timestamptz, p_target text, p_pay text default 'lunas')
returns void language plpgsql as $$
declare
  v_code text; v_poli public.polis; v_doc uuid; v_reg uuid; v_nurse uuid; v_pharm uuid; v_lab uuid; v_cash uuid;
  v_pat public.patients; v_age int; r float;
  v_visit public.visits; v_enc public.encounters; v_inv public.invoices; v_rx public.prescriptions; v_lo public.lab_orders;
  v_dxcodes text[]; v_primary text; v_second text; v_dx preview.dx; v_dxn text; v_sec_dx preview.dx;
  v_mc text; v_med public.medicines; v_qty int; v_dose text;
  v_sys int; v_dia int; v_temp numeric; v_spo2 int; v_hr int; v_w numeric; v_h numeric;
  v_rxitems int := 0; v_labtests text[]; v_testids uuid[]; v_item record; v_val record;
  v_has_rx boolean := false; v_has_lab boolean := false; v_method text; v_amt numeric; v_due numeric;
  v_service uuid; v_procs text[]; v_abn boolean;
  t_reg timestamptz; t_called timestamptz; t_vit timestamptz; t_start timestamptz; t_fin timestamptz; t_rx timestamptz; t_lab timestamptz; t_pay timestamptz;
  v_cap timestamptz := now() - interval '2 minutes';
  v_alg text[]; v_complaint text; k int; bmi numeric;
begin
  -- poli and patient
  r := random();
  v_code := case when r < 0.34 then 'UMUM' when r < 0.52 then 'ANAK' when r < 0.72 then 'PDAL' when r < 0.84 then 'OBGYN' else 'GIGI' end;
  select * into v_poli from public.polis where code = v_code;
  select id into v_doc from public.profiles where role = 'dokter' and poli_id = v_poli.id order by random() limit 1;
  select * into v_pat from public.patients p
   where case v_code
           when 'ANAK' then extract(year from age(p_day, p.birth_date)) < 15
           when 'OBGYN' then p.sex = 'P' and extract(year from age(p_day, p.birth_date)) between 17 and 48
           when 'PDAL' then extract(year from age(p_day, p.birth_date)) >= 30
           when 'GIGI' then extract(year from age(p_day, p.birth_date)) >= 6
           else extract(year from age(p_day, p.birth_date)) >= 8 end
     and not exists (select 1 from public.visits v where v.patient_id = p.id and v.poli_id = v_poli.id and v.visit_date = p_day and v.status not in ('batal','tidak_hadir'))
   order by random() limit 1;
  if v_pat.id is null then raise exception 'tidak ada pasien yang cocok'; end if;
  v_age := extract(year from age(p_day, v_pat.birth_date));

  -- diagnosis
  v_dxcodes := case v_code
    when 'UMUM' then array['J06.9','J06.9','A09','K30','R50.9','M54.5','K29.7','J02.9','L30.9','B34.9','J20.9','N39.0','I10']
    when 'ANAK' then array['J06.9','J06.9','A09','J03.9','J20.9','B01.9','R50.9','H66.9','J45.9','Z23','Z23','L20.9']
    when 'PDAL' then array['I10','I10','E11.9','E11.9','E78.5','K21.9','M10.9','J44.9','K29.7','N39.0','E66.9','I50.9']
    when 'OBGYN' then array['Z34.9','Z34.9','Z34.9','Z34.9','N76.0','N30.0','D64.9','R10.4','B37.9']
    else array['K02.9','K02.9','K04.0','K05.1','Z00.0'] end;
  v_primary := v_dxcodes[1 + floor(random() * array_length(v_dxcodes, 1))];
  select * into v_dx from preview.dx where code = v_primary;
  v_complaint := v_dx.complaint;

  -- registration
  v_reg := preview.act_role('registrasi');
  select * into v_visit from public.register_visit(v_pat.id, v_poli.id, v_doc, v_pat.payer_id, v_complaint, v_pat.payer_member_no);

  -- timeline
  t_reg := least(p_slot, v_cap);
  t_called := least(t_reg + (6 + random() * 30) * interval '1 minute', v_cap);
  t_vit := least(t_called + (2 + random() * 4) * interval '1 minute', v_cap);
  t_start := least(t_vit + (3 + random() * 6) * interval '1 minute', v_cap);
  t_fin := least(t_start + (9 + random() * 18) * interval '1 minute', v_cap);
  t_rx := least(t_fin + (4 + random() * 12) * interval '1 minute', v_cap);
  t_lab := least(t_fin + (25 + random() * 50) * interval '1 minute', v_cap);

  if p_target = 'batal' then
    perform public.update_visit_status(v_visit.id, 'batal', (array['Pasien membatalkan karena ada keperluan mendadak','Pasien memilih berobat di tempat lain','Pendaftaran ganda dibatalkan petugas'])[1 + floor(random() * 3)]);
  elsif p_target = 'tidak_hadir' then
    perform public.update_visit_status(v_visit.id, 'tidak_hadir');
  elsif p_target <> 'menunggu' then
    -- nurse calls and records vitals
    v_nurse := preview.act_role('perawat');
    perform public.update_visit_status(v_visit.id, 'dipanggil');
    if p_target = 'dipanggil_tanpa_vital' then
      null;
    else
      select * into v_enc from public.ensure_encounter(v_visit.id);
      v_sys := case when v_dx.hyper then 140 + floor(random() * 40) else 100 + floor(random() * 30) end;
      v_dia := case when v_dx.hyper then 88 + floor(random() * 20) else 62 + floor(random() * 22) end;
      if v_age < 15 then v_sys := 90 + floor(random() * 20); v_dia := 55 + floor(random() * 15); end if;
      v_temp := case when v_dx.fever then 37.8 + round((random() * 1.7)::numeric, 1) else 36.2 + round((random() * 1.1)::numeric, 1) end;
      v_spo2 := case when v_dx.lowspo2 then 91 + floor(random() * 5) else 96 + floor(random() * 4) end;
      v_hr := case when v_age < 12 then 85 + floor(random() * 30) else 62 + floor(random() * 38) end;
      if v_age < 15 then v_w := round((8 + v_age * 3 + random() * 6)::numeric, 1); v_h := round((70 + v_age * 6.5 + random() * 8)::numeric, 1);
      else v_h := round((148 + random() * 32)::numeric, 1); bmi := 18.8 + random() * 10 + case when random() < 0.08 then 4 else 0 end;
           v_w := round((bmi * ((v_h / 100.0) ^ 2))::numeric, 1); end if;
      update public.encounters set systolic = v_sys, diastolic = v_dia, heart_rate = v_hr, resp_rate = case when v_age < 12 then 22 + floor(random() * 8) else 16 + floor(random() * 6) end,
             temperature = v_temp, spo2 = v_spo2, weight_kg = v_w, height_cm = v_h, pain_scale = floor(random() * 6)
       where id = v_enc.id;
      if p_target <> 'dipanggil' then
        -- doctor starts exam
        perform set_config('request.jwt.claim.sub', v_doc::text, true);
        perform public.update_visit_status(v_visit.id, 'diperiksa');
        update public.encounters set subjective = v_complaint || '. Riwayat penyakit sebelumnya disangkal.' where id = v_enc.id;
        if p_target <> 'diperiksa_awal' then
          update public.encounters set
            objective = 'Keadaan umum baik, kesadaran compos mentis. Pemeriksaan fisik sesuai keluhan, tidak ditemukan tanda bahaya.',
            assessment = (select name from public.icd10_codes where code = v_primary),
            plan = 'Terapi sesuai resep, edukasi pola hidup dan istirahat, kontrol bila keluhan menetap lebih dari 3 hari.'
           where id = v_enc.id;
          insert into public.encounter_diagnoses (encounter_id, icd10_code, is_primary) values (v_enc.id, v_primary, true);
          if random() < 0.25 then
            v_second := (array['E66.9','K29.7','J30.4','M79.1','R51'])[1 + floor(random() * 5)];
            if v_second <> v_primary then insert into public.encounter_diagnoses (encounter_id, icd10_code, is_primary) values (v_enc.id, v_second, false); end if;
          end if;
          -- procedures
          v_procs := case v_code
            when 'UMUM' then array['TDK-003','TDK-006','TDK-008','TDK-009']
            when 'ANAK' then array['TDK-005','TDK-011','TDK-006']
            when 'PDAL' then array['TDK-008','TDK-007']
            when 'OBGYN' then array['TDK-010']
            else array['TDK-012','TDK-013','TDK-014','TDK-015'] end;
          r := case v_code when 'GIGI' then 0.75 when 'OBGYN' then 0.55 else 0.28 end;
          if random() < r then
            v_second := v_procs[1 + floor(random() * array_length(v_procs, 1))];
            select id into v_service from public.services where code = v_second;
            insert into public.encounter_procedures (encounter_id, service_id, quantity) values (v_enc.id, v_service, 1);
          end if;
          -- prescription
          v_alg := v_pat.allergies;
          if array_length(v_dx.meds, 1) > 0 and (random() < 0.88 or p_target in ('selesai_rx_tunggu')) then
            insert into public.prescriptions (encounter_id, visit_id, patient_id, doctor_id) values (v_enc.id, v_visit.id, v_pat.id, v_doc) returning * into v_rx;
            foreach v_mc in array v_dx.meds loop
              select * into v_med from public.medicines where code = split_part(v_mc, ':', 1);
              continue when (v_alg && array['penisilin','amoxicillin']) and v_med.code in ('OBT-005','OBT-034');
              continue when (v_alg && array['NSAID','aspirin']) and v_med.code in ('OBT-002','OBT-003','OBT-004');
              continue when (v_alg && array['sulfa']) and v_med.code = 'OBT-035';
              continue when random() < 0.12 and v_rxitems > 0;
              v_qty := nullif(split_part(v_mc, ':', 2), '')::int;
              v_dose := coalesce(nullif(split_part(v_mc, ':', 3), ''), '3 x 1 sesudah makan');
              insert into public.prescription_items (prescription_id, medicine_id, quantity, dosage) values (v_rx.id, v_med.id, coalesce(v_qty, 10), v_dose);
              v_rxitems := v_rxitems + 1;
            end loop;
            if v_rxitems = 0 then delete from public.prescriptions where id = v_rx.id; v_rx := null; else v_has_rx := true; end if;
          end if;
          -- lab order
          v_labtests := v_dx.labs;
          if (array_length(v_labtests, 1) is null) and random() < 0.12 then
            v_labtests := case floor(random() * 4)::int when 0 then array['HEM-HB','HEM-LEU'] when 1 then array['KIM-GDS'] when 2 then array['URI-LKP'] else array['HEM-HB','HEM-TRO','HEM-LEU'] end;
          end if;
          if p_target = 'selesai_lab_tunggu' and array_length(v_labtests, 1) is null then v_labtests := array['HEM-HB','HEM-LEU','HEM-TRO']; end if;
          if array_length(v_labtests, 1) > 0 and (random() < 0.8 or p_target = 'selesai_lab_tunggu') then
            select array_agg(id) into v_testids from public.lab_tests where code = any(v_labtests);
            select * into v_lo from public.create_lab_order(v_enc.id, v_testids, 'Evaluasi ' || lower((select name from public.icd10_codes where code = v_primary)));
            v_has_lab := true;
          end if;
          if p_target <> 'diperiksa' then
            select * into v_enc from public.finalize_encounter(v_enc.id);
          end if;
        end if;
      end if;
    end if;
  end if;

  -- pharmacy
  if v_has_rx and p_target not in ('diperiksa','diperiksa_awal','dipanggil','dipanggil_tanpa_vital') then
    v_pharm := preview.act_role('apoteker');
    if p_target = 'selesai_rx_tunggu' then
      if random() < 0.5 then perform public.set_prescription_status(v_rx.id, 'diproses'); end if;
    else
      perform public.set_prescription_status(v_rx.id, 'diproses');
      for v_item in select medicine_id, quantity from public.prescription_items where prescription_id = v_rx.id loop
        perform preview.restock(v_item.medicine_id, v_item.quantity, t_reg - interval '1 minute');
      end loop;
      perform public.dispense_prescription(v_rx.id);
    end if;
  end if;

  -- laboratory
  if v_has_lab and p_target not in ('diperiksa','diperiksa_awal','dipanggil','dipanggil_tanpa_vital') then
    v_lab := preview.act_role('analis_lab');
    v_abn := false;
    k := 0;
    for v_item in select i.id, t.code, t.ref_low, t.ref_high from public.lab_order_items i join public.lab_tests t on t.id = i.lab_test_id where i.lab_order_id = v_lo.id order by t.code loop
      k := k + 1;
      exit when p_target = 'selesai_lab_tunggu' and k > 1;
      v_abn := random() < 0.28;
      select * into v_val from preview.lab_value(v_item.code, v_item.ref_low, v_item.ref_high, v_abn);
      perform public.save_lab_result(v_item.id, v_val.v_text, v_val.v_num);
    end loop;
    if p_target <> 'selesai_lab_tunggu' then perform public.complete_lab_order(v_lo.id); end if;
  end if;

  -- billing
  if p_target = 'selesai' then
    v_cash := preview.act_role('kasir');
    select * into v_inv from public.invoices where visit_id = v_visit.id;
    if random() < 0.06 and v_inv.total_due > 20000 then
      perform public.set_invoice_discount(v_inv.id, (array[5000, 10000, 15000, 20000])[1 + floor(random() * 4)], (array['Pegawai rumah sakit','Pasien lansia','Program promosi kesehatan'])[1 + floor(random() * 3)]);
      select * into v_inv from public.invoices where id = v_inv.id;
    end if;
    v_due := v_inv.total_due - v_inv.paid_amount;
    if v_due > 0 and p_pay <> 'belum' then
      r := random();
      v_method := case when r < 0.40 then 'tunai' when r < 0.65 then 'qris' when r < 0.80 then 'transfer' when r < 0.92 then 'kartu_debit' else 'kartu_kredit' end;
      if p_pay = 'sebagian' then
        v_amt := greatest(1000, round((v_due * (0.4 + random() * 0.3))::numeric, -3));
        if v_amt >= v_due then v_amt := v_due - 1000; end if;
      else v_amt := v_due; end if;
      perform public.record_payment(v_inv.id, v_amt, v_method::public.payment_method,
        case v_method when 'tunai' then null when 'qris' then 'QR-' || lpad(floor(random() * 99999999)::int::text, 8, '0')
                      when 'transfer' then 'TRX-' || lpad(floor(random() * 99999999)::int::text, 8, '0') else 'EDC-' || lpad(floor(random() * 99999999)::int::text, 8, '0') end);
    end if;
  end if;

  -- move timestamps
  t_pay := least(greatest(t_fin, case when v_has_rx then t_rx end, case when v_has_lab then t_lab end) + (2 + random() * 8) * interval '1 minute', v_cap);
  perform set_config('session_replication_role', 'replica', true);
  update public.visits set created_at = t_reg,
         called_at = case when called_at is not null then t_called end,
         started_at = case when started_at is not null then t_start end,
         finished_at = case when finished_at is not null then t_fin end,
         updated_at = coalesce(case when finished_at is not null then t_fin end, case when started_at is not null then t_start end, case when called_at is not null then t_called end, t_reg + interval '8 minutes')
   where id = v_visit.id;
  update public.encounters set created_at = t_called + interval '1 minute',
         vitals_recorded_at = case when vitals_recorded_at is not null then t_vit end,
         finalized_at = case when finalized_at is not null then t_fin end,
         updated_at = coalesce(case when finalized_at is not null then t_fin end, t_start) where visit_id = v_visit.id;
  update public.prescriptions set created_at = least(t_fin, t_start + interval '10 minutes') - interval '1 minute',
         dispensed_at = case when dispensed_at is not null then t_rx end,
         updated_at = coalesce(case when dispensed_at is not null then t_rx end, t_fin) where visit_id = v_visit.id;
  update public.stock_movements set created_at = t_rx where reference_id in (select id from public.prescriptions where visit_id = v_visit.id);
  update public.lab_orders set created_at = least(t_fin, t_start + interval '10 minutes'),
         completed_at = case when completed_at is not null then t_lab end,
         updated_at = coalesce(case when completed_at is not null then t_lab end, t_fin) where visit_id = v_visit.id;
  update public.lab_order_items set resulted_at = t_lab - interval '4 minutes'
   where lab_order_id in (select id from public.lab_orders where visit_id = v_visit.id) and resulted_at is not null;
  update public.invoices set created_at = t_reg, updated_at = greatest(t_reg, case when paid_amount > 0 then t_pay else t_fin end) where visit_id = v_visit.id;
  update public.invoice_items set created_at = t_fin where invoice_id in (select id from public.invoices where visit_id = v_visit.id) and source_type <> 'konsultasi';
  update public.payments set paid_at = t_pay where invoice_id in (select id from public.invoices where visit_id = v_visit.id);
  perform set_config('session_replication_role', 'origin', true);
end $$;

create or replace function preview.seed_day(p_day date, p_n int, p_today boolean default false) returns text
language plpgsql as $$
declare
  i int; t_start timestamptz; t_end timestamptz; slot timestamptz; target text; pay text; r float; ok int := 0; bad int := 0;
  v_audit_from bigint; v_audit_min bigint; v_audit_max bigint; k int;
  fin_end int := floor(p_n * 0.60);
begin
  perform set_config('app.fake_today', p_day::text, true);
  select coalesce(max(id), 0) into v_audit_from from public.audit_logs;
  t_start := (p_day::text || ' 08:00+07')::timestamptz;
  t_end := (p_day::text || ' 18:00+07')::timestamptz;
  if p_today then t_end := least(t_end, now() - interval '50 minutes'); end if;
  for i in 1..p_n loop
    slot := t_start + (t_end - t_start) * ((i - 1)::float / greatest(p_n - 1, 1)) + (random() * 4 - 2) * interval '1 minute';
    r := random();
    pay := case when r < 0.93 then 'lunas' when r < 0.97 then 'sebagian' else 'belum' end;
    if p_today then
      k := i;
      if k <= fin_end then
        target := case when random() < 0.04 then 'batal' when random() < 0.03 then 'tidak_hadir' else 'selesai' end;
        pay := case when random() < 0.72 then 'lunas' when random() < 0.35 then 'sebagian' else 'belum' end;
      elsif k <= fin_end + 4 then target := 'selesai_rx_tunggu';
      elsif k <= fin_end + 7 then target := 'selesai_lab_tunggu';
      elsif k <= fin_end + 10 then target := 'diperiksa';
      elsif k <= fin_end + 11 then target := 'diperiksa_awal';
      elsif k <= fin_end + 14 then target := 'dipanggil';
      elsif k <= fin_end + 16 then target := 'dipanggil_tanpa_vital';
      else target := 'menunggu'; end if;
    else
      target := case when r < 0.03 then 'batal' when r < 0.055 then 'tidak_hadir' else 'selesai' end;
      if p_day < current_date - 3 then pay := case when random() < 0.96 then 'lunas' else 'sebagian' end; end if;
      if p_day < current_date - 8 then pay := 'lunas'; end if;
    end if;
    begin
      perform preview.run_visit(p_day, slot, target, pay);
      ok := ok + 1;
    exception when others then
      bad := bad + 1;
      raise notice 'visit % (%) gagal: %', i, target, sqlerrm;
    end;
  end loop;
  select min(id), max(id) into v_audit_min, v_audit_max from public.audit_logs where id > v_audit_from;
  if v_audit_max is not null and v_audit_max > v_audit_min then
    update public.audit_logs set created_at = least(t_start + (t_end - t_start) * ((id - v_audit_min)::float / (v_audit_max - v_audit_min)), now() - interval '1 minute')
     where id > v_audit_from;
  end if;
  return p_day::text || ': ok=' || ok || ' gagal=' || bad;
end $$;
