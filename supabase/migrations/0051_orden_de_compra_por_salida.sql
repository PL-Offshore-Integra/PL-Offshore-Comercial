-- Orden de compra por salida (hire statement).
--
-- HOC emite una OC por cada hire statement. El modulo guarda el numero y la
-- fecha en que llego; el PDF va como adjunto de la salida, con clase 'oc'.
-- Solo se agregan columnas: no se toca ningun dato existente.
alter table comercial.operaciones add column if not exists oc_numero text;
alter table comercial.operaciones add column if not exists oc_recibida_el date;
comment on column comercial.operaciones.oc_numero is 'Numero de la orden de compra del cliente para esta salida (hire statement).';
comment on column comercial.operaciones.oc_recibida_el is 'Fecha en que llego la orden de compra.';

alter table comercial.operacion_adjuntos drop constraint if exists operacion_adjuntos_clase_check;
alter table comercial.operacion_adjuntos
  add constraint operacion_adjuntos_clase_check
  check (clase in ('calculo','sof','oc','otro'));
