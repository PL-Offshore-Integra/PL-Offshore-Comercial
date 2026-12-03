-- El HF Hunter (Bahia Grande) se factura por periodos del 21 al 20, y cada
-- periodo se pide (OC) y se factura recien el dia 1 del mes siguiente a su fin:
-- el 21/10 → 20/11 el 01/12, el 21/11 → 20/12 el 01/01. Es el mismo ciclo
-- "mes vencido" que los buques de FIT (0052).
update comercial.proyectos
  set ciclo_facturacion = 'mes_vencido'
  where nro_proyecto = 'PRY-6-2026';
