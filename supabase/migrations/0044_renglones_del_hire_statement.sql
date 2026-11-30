-- ---------------------------------------------------------------------------
-- Los renglones de un hire statement
-- ---------------------------------------------------------------------------
--
-- EL PROBLEMA
--
--   Una salida de time charter es hoy UN importe: `valor`. Un hire statement
--   es una cuenta con varios renglones —hire, movilizacion, accommodation,
--   lubricantes, bunkers— y cada uno se cobra distinto. Con un solo numero no
--   se puede mandar el documento al cliente, ni explicar de donde sale el
--   total, ni saber que el primer statement de HOC dice 452.000 porque son
--   327.000 de hire y 125.000 de movilizacion. Ese caso paso: la planilla lo
--   tenia fundido en un unico importe y hubo que ir a buscar el xlsx de
--   Arendal para encontrar los 125.000.
--
-- QUE SE GUARDA Y QUE SE CALCULA
--
--   Se guarda lo que se ingresa —la ventana, la cantidad, el precio— y el
--   importe lo calcula la base. Es el mismo criterio que el neto de una
--   factura: un dato derivado que se escribe a mano termina contradiciendo
--   al que lo origina, y en un statement esa contradiccion es plata.
--
--     hire            ventana (desde, hasta) x precio. Los dias salen de la
--                     diferencia de las dos fechas con hora, fraccion
--                     incluida: 1/5 00:00 a 25/5 06:20 son 24,2639 dias y a
--                     17.800 dan 431.897,22, que es lo que dice el PDF.
--     lo demas        cantidad x precio: 107 personas-dia x 90 = 9.630,
--                     103,2 m3 x -1.212,42 = -125.121,74.
--
--   Si hay cantidad, manda la cantidad. Si no, se usa la ventana. Un renglon
--   que no tiene ninguna de las dos no se puede guardar.
--
-- LISTA ABIERTA Y NO UNA COLUMNA POR CONCEPTO
--
--   Los diecisiete statements revisados —diez de Arendal y ocho de TGS— usan
--   subconjuntos distintos de los mismos renglones. Una columna por concepto
--   obliga a poner cero en lo que no va, y los ceros son justamente lo que
--   ensucia el documento. Con una fila por renglon, lo que no se tilda no
--   existe.
--
--   Bunkers y lubricantes no tienen modelo propio. En los dos contratos
--   terminan siendo un renglon de cantidad x precio, positivo o negativo:
--   lubricantes consumidos en el mes en TGS, bunkers a favor del cliente en
--   el redelivery. Las lecturas de ROB quedan como texto en `detalle`, igual
--   que en el xlsx. Modelar el inventario seria construir otro sistema.
--
--   HIRE y EXTENSION HIRE no se distinguen: TGS nunca uso el segundo aunque
--   paso el minimo de 90 dias. Es un titulo, no un calculo, y va en `detalle`.
--
-- EL IVA NO ESTA ACA
--
--   Es un dato de la salida (`operaciones.iva`, 21 o exento), heredado del
--   proyecto. El total de un statement es siempre neto y el IVA se suma al
--   facturar. El unico caso que lo lleva adentro —la desmovilizacion de TGS
--   de mayo, 138.000 x 1,21— se carga como un renglon de cantidad 1 y precio
--   166.980, con "plus VAT" en el detalle.
--
-- QUE NO CAMBIA
--
--   Ninguna salida existente se toca. Una salida sin renglones sigue
--   funcionando exactamente como hoy, con su `valor` escrito a mano. Los
--   renglones mandan solo donde los haya, igual que los periodos de la 0043.
--   El `valor` de una salida con renglones lo recalcula la aplicacion al
--   guardar, que es lo que ya hace con `comision_total`.
--
-- LO QUE VIENE DESPUES, EN OTRA MIGRACION
--
--   El estado del statement (armado, enviado, OC recibida, facturado), el
--   numero y el PDF de la OC. No se mezcla aca: esto es la base de la cuenta
--   y se valida sola, contra los diecisiete statements reales, antes de
--   apilarle el ciclo de vida encima.
--
-- Corrida en produccion el 27/11/2026. La formula del importe se probo en una
-- transaccion que se deshace sola, con cinco casos reales: TGS mayo
-- 431.897,22; TGS octubre 335.666,67; bunkers a favor de TGS -125.121,74;
-- accommodation de Arendal 9.630,00; Arendal 5to 124.593,06. Los cinco dieron
-- al centavo.
-- ---------------------------------------------------------------------------

-- ------------------------------------------------------------
-- 1) La tabla
-- ------------------------------------------------------------
create table if not exists comercial.operacion_renglones (
  id             uuid primary key default gen_random_uuid(),
  operacion_id   uuid not null references comercial.operaciones(id) on delete cascade,

  -- El orden en que sale en el documento.
  orden          integer not null default 0,

  concepto       text not null
                 check (concepto in (
                   'hire', 'movilizacion', 'desmovilizacion', 'accommodation',
                   'standby', 'comunicacion', 'lubricantes', 'bunkers', 'otro'
                 )),

  -- Lo que dice el papel: "Second period of hire (15 days)", "From 26/9 to
  -- 30/9", "Bunkers a favor de TGS al redelivery". Es texto libre a
  -- proposito: ahi viven el titulo HIRE o EXTENSION HIRE, la ventana de las
  -- comidas, que va corrida de la del hire, y las lecturas de ROB.
  detalle        text,

  -- La ventana, para el hire. Con hora, por lo mismo que las salidas: de la
  -- hora sale la fraccion de dia que se cobra.
  desde          timestamptz,
  hasta          timestamptz,

  -- Para todo lo que no se cobra por ventana. Cuando hay cantidad, manda.
  cantidad       numeric(14,4),
  unidad         text
                 check (unidad is null or unidad in ('dia', 'persona_dia', 'litro', 'm3', 'global')),

  -- Puede ser negativo: un descuento, o los bunkers a favor del cliente.
  precio_unitario numeric(14,4) not null,

  -- Calculado, no escrito. Ver el encabezado.
  importe        numeric(14,2) generated always as (
                   round(
                     coalesce(cantidad, extract(epoch from (hasta - desde)) / 86400.0)
                       * precio_unitario,
                     2
                   )
                 ) stored,

  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  -- Una ventana al reves es un error de carga.
  constraint ck_renglon_ventana check (hasta is null or desde is null or hasta > desde),

  -- Sin cantidad ni ventana completa no hay con que calcular el importe.
  constraint ck_renglon_se_calcula check (
    cantidad is not null or (desde is not null and hasta is not null)
  )
);

comment on table comercial.operacion_renglones is
  'Los renglones de un hire statement. El importe se calcula: cantidad (o dias de la ventana) por precio unitario.';
comment on column comercial.operacion_renglones.importe is
  'Calculado por la base. Si hay cantidad manda la cantidad; si no, los dias entre desde y hasta, con fraccion.';
comment on column comercial.operacion_renglones.detalle is
  'Texto del documento: titulo HIRE o EXTENSION HIRE, ventana de las comidas, lecturas de ROB.';

create index if not exists ix_com_renglones_operacion
  on comercial.operacion_renglones (operacion_id, orden);

-- ------------------------------------------------------------
-- 2) updated_at, con el disparador que ya usa el resto del esquema
-- ------------------------------------------------------------
drop trigger if exists tg_renglones_updated on comercial.operacion_renglones;
create trigger tg_renglones_updated
  before update on comercial.operacion_renglones
  for each row execute function comercial.set_updated_at();

-- ------------------------------------------------------------
-- 3) RLS y grants · mismo criterio que el resto del esquema
-- ------------------------------------------------------------
alter table comercial.operacion_renglones enable row level security;

drop policy if exists "authenticated_all_oper_renglones" on comercial.operacion_renglones;
create policy "authenticated_all_oper_renglones" on comercial.operacion_renglones
  for all to authenticated using (true) with check (true);

grant select, insert, update, delete
  on comercial.operacion_renglones
  to authenticated, service_role;

-- ------------------------------------------------------------
-- 4) Ver como quedo
-- ------------------------------------------------------------
-- La tabla vacia, el importe como columna calculada y ninguna salida tocada.
select
  (select count(*) from comercial.operacion_renglones)   as renglones_cargados,
  (select count(*) from information_schema.columns
    where table_schema = 'comercial'
      and table_name = 'operacion_renglones'
      and column_name = 'importe'
      and is_generated = 'ALWAYS')                       as importe_calculado,
  (select count(*) from comercial.operaciones)           as salidas;
