-- Broker: cuando arranco el servicio, en hora argentina y con hora. Antes estaba
-- fijado en el codigo para PRY-5.
alter table comercial.proyectos add column if not exists inicio_servicio timestamp;
comment on column comercial.proyectos.inicio_servicio is 'Broker: cuando arranco el servicio, en hora argentina, con hora. De aca salen los dias devengados mes a mes.';
update comercial.proyectos set inicio_servicio = '2026-06-10 20:00' where nro_proyecto = 'PRY-5-2026';
update comercial.proyectos set inicio_servicio = '2026-08-04 00:00' where nro_proyecto = 'PRY-7-2026';
