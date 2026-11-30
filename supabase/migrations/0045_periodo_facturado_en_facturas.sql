-- Período que cubre cada factura (broker y todo lo que se factura por período).
-- Opcionales: las facturas anteriores no lo tienen.
alter table comercial.facturas
  add column if not exists periodo_desde date,
  add column if not exists periodo_hasta date;

comment on column comercial.facturas.periodo_desde is 'Inicio del período que cubre la factura';
comment on column comercial.facturas.periodo_hasta is 'Fin del período que cubre la factura';
