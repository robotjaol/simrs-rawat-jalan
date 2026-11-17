-- SIMRS Rawat Jalan: pelepasan resep ke farmasi
--
-- Apoteker tidak boleh membaca tabel encounters (berisi SOAP dan tanda vital),
-- tetapi perlu tahu apakah rekam medis sebuah resep sudah dikunci dokter.
-- Status itu disalin ke kolom prescriptions.released_at oleh trigger,
-- sehingga antrean farmasi tidak perlu membaca data klinis.

alter table public.prescriptions add column released_at timestamptz;

comment on column public.prescriptions.released_at is
  'Waktu rekam medis dikunci dokter. Resep baru dapat diproses farmasi setelah kolom ini terisi.';

update public.prescriptions p
   set released_at = coalesce(e.finalized_at, p.created_at)
  from public.encounters e
 where e.id = p.encounter_id and e.status = 'final';

create function private.release_prescriptions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.prescriptions
     set released_at = coalesce(new.finalized_at, now())
   where encounter_id = new.id and released_at is null;
  return new;
end;
$$;

create trigger encounters_release_prescriptions after update of status on public.encounters
  for each row when (old.status = 'draft' and new.status = 'final')
  execute function private.release_prescriptions();

create index prescriptions_open_idx on public.prescriptions (created_at)
  where status in ('menunggu', 'diproses') and released_at is not null;

-- kartu dashboard "Resep menunggu" hanya menghitung resep yang sudah dilepas ke farmasi

create or replace function public.dashboard_stats() returns jsonb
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
    'rx_pending', (select count(*) from public.prescriptions where status in ('menunggu', 'diproses') and released_at is not null),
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
