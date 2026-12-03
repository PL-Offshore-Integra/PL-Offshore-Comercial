-- El IVA de cada factura, en su moneda. El importe de la factura es neto; lo que
-- se le reclama al cliente es importe + IVA (HOC, Bahia Grande: 21%). Null = no
-- se cargo, 0 = exenta. Se carga desde la factura de Xubio, no se calcula.
alter table comercial.facturas
  add column if not exists iva_importe numeric(14,2);

-- La vista se armo con f.*, que no toma columnas nuevas: se recrea igual que en
-- 0046, con security_invoker como en 0041.
drop view if exists comercial.facturas_listado;

create view comercial.facturas_listado
  with (security_invoker = on) as
select
  f.*,
  p.nro_proyecto,
  p.nombre                as proyecto,
  p.compania,
  p.cliente_final,
  coalesce(o.buque, p.buque) as buque,
  o.nro_operacion,
  o.nombre                as salida,
  o.fecha_inicio          as salida_desde,
  o.fecha_fin             as salida_hasta,
  f.importe - f.comision  as neto
from comercial.facturas f
join comercial.proyectos p on p.id = f.proyecto_id
left join comercial.operaciones o on o.id = f.operacion_id;

grant select on comercial.facturas_listado to authenticated, service_role;

-- Carga inicial del 03/12/2026, leida de Xubio (perfil default) y cruzada por
-- numero de factura: 68 facturas, 26 con IVA 21% (US$ 647.872,69) y 42 exentas
-- en 0. Dos filas del modulo parten una factura de Xubio (437/438): el IVA se
-- reparte 50.429,40 y 1.470,00. Las de FIT (serie E) son exportacion, exentas.
-- Las facturas nuevas llevan su IVA en el formulario.
