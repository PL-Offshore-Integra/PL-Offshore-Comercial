-- Ciclo de facturacion del broker. Desde diciembre de 2026 FIT factura los dos
-- buques (Majestic y Hulk II) a mes vencido, el primer dia de cada mes, y ya no
-- por periodos de 15 dias por adelantado. Null = el ciclo de siempre.
alter table comercial.proyectos
  add column if not exists ciclo_facturacion text
  check (ciclo_facturacion in ('mes_vencido'));

update comercial.proyectos
  set ciclo_facturacion = 'mes_vencido'
  where nro_proyecto in ('PRY-5-2026', 'PRY-7-2026');
