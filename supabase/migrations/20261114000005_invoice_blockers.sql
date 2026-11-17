-- Cashier needs to know why an invoice cannot be paid yet,
-- without reading clinical tables

create function public.invoice_blockers(p_invoice_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_inv public.invoices;
  v_visit_status public.visit_status;
begin
  perform private.require_role('kasir', 'registrasi', 'admin');
  select * into v_inv from public.invoices where id = p_invoice_id;
  if not found then raise exception 'Tagihan tidak ditemukan'; end if;
  select status into v_visit_status from public.visits where id = v_inv.visit_id;
  return jsonb_build_object(
    'visit_status', v_visit_status,
    'pending_prescriptions',
      (select count(*) from public.prescriptions
        where visit_id = v_inv.visit_id and status in ('menunggu', 'diproses')),
    'pending_lab_orders',
      (select count(*) from public.lab_orders
        where visit_id = v_inv.visit_id and status in ('dipesan', 'diproses'))
  );
end $$;

revoke execute on function public.invoice_blockers(uuid) from public, anon, authenticated;
grant execute on function public.invoice_blockers(uuid) to authenticated;
