-- finishing touches after all days are generated
set session_replication_role = replica;

-- patients registered shortly before their first visit
update public.patients p set created_at = f.first_visit - (3 + random() * 25) * interval '1 minute', updated_at = f.first_visit
  from (select patient_id, min(created_at) as first_visit from public.visits group by patient_id) f where f.patient_id = p.id;
update public.patients set created_at = now() - (random() * 60 + 1) * interval '1 day', updated_at = created_at
 where id not in (select patient_id from public.visits);
update public.profiles set created_at = now() - interval '45 days', updated_at = now() - interval '45 days';

-- a few medicines low or empty, so stock alerts show real states
with pick as (select id, min_stock, row_number() over (order by random()) rn from public.medicines where code not in ('OBT-001','OBT-005','OBT-010'))
update public.medicines m set stock = case when pick.rn <= 3 then 0 else floor(pick.min_stock * (0.3 + random() * 0.6))::int end
  from pick where pick.id = m.id and pick.rn <= 8;
insert into public.stock_movements (medicine_id, movement_type, quantity, balance_after, note, created_by, created_at)
select m.id, 'penyesuaian', -1, m.stock, 'Penyesuaian stok opname', (select id from preview.staff where key = 'pharm1'), now() - interval '90 minutes'
  from public.medicines m where m.stock < m.min_stock and not exists (select 1 from public.stock_movements s where s.medicine_id = m.id and s.created_at > now() - interval '3 hours');

set session_replication_role = origin;

-- restore the production definition (no time travel)
create or replace function private.app_today() returns date language sql stable as $$
  select (now() at time zone 'Asia/Jakarta')::date
$$;
drop schema preview cascade;
analyze;
