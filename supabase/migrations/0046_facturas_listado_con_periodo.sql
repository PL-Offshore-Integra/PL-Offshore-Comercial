-- La vista se armo con f.* antes de que existiera el periodo (0045), asi que
-- no lo trae. Se recrea igual que en 0028, con security_invoker como en 0041.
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
