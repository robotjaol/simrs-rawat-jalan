-- opening stock before the first day
update public.medicines set stock = min_stock * 8 + floor(random() * 120)::int;
insert into public.stock_movements (medicine_id, movement_type, quantity, balance_after, note, created_by, created_at)
select id, 'masuk', stock, stock, 'Stok awal', (select id from preview.staff where key = 'pharm1'), (current_date - 31)::timestamptz + interval '8 hours'
  from public.medicines;
