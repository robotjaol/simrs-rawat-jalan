-- SIMRS Rawat Jalan: kinerja RLS
--
-- private.has_role() dan private.my_role() adalah fungsi SECURITY DEFINER yang tidak dapat
-- di-inline, sehingga dievaluasi sekali per baris. Pada audit_logs berisi 39 ribu baris, membaca
-- 2000 baris memakan 1,7 detik. Membungkusnya dengan (select ...) membuat PostgreSQL
-- mengevaluasinya sekali per kueri (InitPlan). Semantik akses tidak berubah.

do $$
declare
  r record;
  v_pattern constant text := '(private\.has_role\(VARIADIC ARRAY\[[^\]]*\]\)|private\.my_role\(\))';
  v_sql text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
      from pg_policies
     where schemaname in ('public', 'storage')
       and coalesce(qual, '') || ' ' || coalesce(with_check, '') ~ 'private\.(has_role|my_role)'
       and coalesce(qual, '') || ' ' || coalesce(with_check, '') !~ '\(\s*SELECT private\.'
  loop
    v_sql := format('alter policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    if r.qual is not null then
      v_sql := v_sql || ' using (' || regexp_replace(r.qual, v_pattern, '(select \1)', 'g') || ')';
    end if;
    if r.with_check is not null then
      v_sql := v_sql || ' with check (' || regexp_replace(r.with_check, v_pattern, '(select \1)', 'g') || ')';
    end if;
    execute v_sql;
  end loop;
end $$;

create index audit_logs_created_idx on public.audit_logs (created_at desc);
