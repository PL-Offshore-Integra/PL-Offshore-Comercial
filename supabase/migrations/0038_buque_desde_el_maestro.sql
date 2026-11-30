-- ============================================================
-- 0038 · El buque sale del maestro de centros de costo
--
-- POR QUE
--
--   Hoy `buque` es texto libre en cuatro tablas: oportunidades, proyectos,
--   operaciones y plantillas. Alguien tipea "Atlantic Dama", otro "ATLANTIC
--   DAMA", otro "AD", y todos tienen razon porque es un campo abierto.
--
--   Eso no molestaba mientras el buque era una etiqueta. Ahora si: Finanzas
--   necesita saber a que centro de costo imputar cada gasto, y arma la linea
--   de tiempo del buque (que dia navego, que dia estuvo en puerto) cruzando
--   ese texto contra el maestro. Un string que no coincide no rompe nada
--   visible: el dia figura como puerto, el costo no se imputa, y nadie se
--   entera.
--
--   La solucion no es comparar mejor los textos. Es que no haya texto.
--
-- ESTO YA ESTABA PREVISTO
--
--   0002 dejo escrito, al crear la columna:
--
--     "Texto libre por ahora. Pasa a FK cuando se unifique el maestro
--      contra public.mant_buques, que es la unica tabla real de buques."
--
--   Se apunta a public.centros_costo y no a mant_buques por tres razones:
--   es el maestro que espeja Xubio, que es de donde sale la plata; todo el
--   modelo de costos (el Excel de costos por buque incluido) ya tiene forma
--   de centro de costo; y Comercial nunca leyo mant_buques, asi que no se
--   esta rompiendo ningun vinculo existente. Si algun dia mant_buques
--   importa, el puente va entre los dos maestros —un solo lugar— y no
--   entre cuatro tablas de Comercial y un maestro.
--
-- QUE HACE Y QUE NO HACE
--
--   HACE:  agrega centro_costo_id al lado de buque, y lo rellena donde el
--          texto coincide con un centro de costo.
--
--   NO HACE:  no lo vuelve obligatorio y no borra la columna `buque`.
--
--   Las dos cosas que no hace son a proposito. Mientras el formulario siga
--   siendo un campo de texto, obligar el FK deja a la pantalla sin poder
--   guardar. Y si se borrara `buque` ahora, toda fila que no haya matcheado
--   perderia el dato sin forma de recuperarlo. Eso va en una migracion
--   posterior, despues de cambiar el formulario y de arreglar a mano los
--   que queden sueltos.
--
-- QUEDA AFUERA
--
--   comercial.track_record. Son trabajos historicos desde 2017 con buques
--   que ya no estan (Cruz del Sur, WP Halle): no tienen ni van a tener un
--   centro de costo, y forzarlos seria inventar uno.
--
-- ORDEN · LEER ANTES DE CORRER
--
--   sql/linea_tiempo_buque.sql (repo de Finanzas) TIENE QUE HABER CORRIDO
--   COMPLETO ANTES DEL PASO 3 de este archivo, con la lista de buques ya
--   decidida en su paso 2. No es solo el paso 6.
--
--   Por que. El paso 3 rellena centro_costo_id, y el paso 6 crea un trigger
--   que exige que ese centro de costo este marcado como buque. Si el paso 3
--   corre sin que exista `es_buque`, asigna contra cualquier centro cuyo
--   nombre coincida —"Astillero", "Administracion"— y esas filas quedan
--   pactadas con un trigger que todavia no existe. El dia que el paso 6 se
--   aplique, esas filas no se rompen solas: explotan en el proximo update
--   que toque centro_costo_id, semanas despues, en una pantalla que no tiene
--   nada que ver. Y el paso 5, como estaba, no las mostraba: contaba
--   `con_centro` sin preguntar si ese centro era un buque.
--
--   Arreglado de raiz: los cuatro updates del paso 3 ahora exigen
--   `c.es_buque`, asi que la fila inconsistente no se puede crear. El precio
--   es que el paso 3 falla con "column es_buque does not exist" si el archivo
--   de Finanzas no corrio, lo cual es exactamente lo que se quiere: que falle
--   antes de escribir, no despues.
--
--   El paso 1 queda a proposito sin tocar `es_buque`, para que se pueda
--   correr como diagnostico suelto, antes que nada y en cualquier orden.
--
--
-- AJUSTE DEL 30/11/2026 (version aplicada)
--
--   El script de Finanzas (sql/linea_tiempo_buque.sql) nunca corrio y
--   public.centros_costo no tiene `es_buque`. En su lugar se usa lo que el
--   maestro YA tiene: `segmento = 'buque'` y `visible_modulos` (los modulos que
--   ven ese centro). Un centro "es un buque de Comercial" si es segmento buque
--   Y 'comercial' esta en su visible_modulos. Asi Comercial solo ofrece los
--   buques que le competen y no todo el maestro (Administracion, Astillero,
--   camionetas...).
--
--   Paso 2b agrega 'comercial' a Golondrina de Mar, que ya tiene trabajos en
--   Comercial. Atlantic Dama ya lo tenia. Es un cambio en una fila de
--   public.centros_costo, autorizado por Silvestre.
--
-- Correr desde Supabase -> SQL Editor -> Run, un bloque por vez.
-- ============================================================


-- ------------------------------------------------------------
-- 1) ANTES QUE NADA: que buques hay escritos y cuales matchean
--
-- No crea nada. Lista todos los valores de `buque` cargados en las cuatro
-- tablas y contra que centro de costo cruzan. Los que salgan con
-- centro_costo_que_matchea en null son los que van a quedar sin imputar.
--
-- Correr esto primero y mirar el resultado. Si hay pocos casos sueltos, se
-- arreglan despues a mano (paso 4). Si no matchea casi nada, quiere decir
-- que los nombres de Xubio son otros y conviene revisarlos antes de seguir.
-- ------------------------------------------------------------
with usados as (
  select 'oportunidades' as tabla, buque from comercial.oportunidades
  union all
  select 'proyectos',    buque from comercial.proyectos
  union all
  select 'operaciones',  buque from comercial.operaciones
  union all
  select 'plantillas',   buque from comercial.plantillas
),
cargados as (
  select tabla, btrim(buque) as buque
  from usados
  where nullif(btrim(buque), '') is not null
)
select u.tabla,
       u.buque,
       count(*) as filas,
       c.nombre as centro_costo_que_matchea
from cargados u
left join lateral (
  select c.nombre
  from public.centros_costo c
  where lower(btrim(c.nombre)) = lower(u.buque)
  limit 1
) c on true
group by 1, 2, 4
order by (c.nombre is null) desc, 1, 2;


-- ------------------------------------------------------------
-- 2) La columna nueva, al lado de la vieja
--
-- Nullable: hay filas historicas que no van a matchear, y hasta que el
-- formulario sea un desplegable tampoco se puede exigir.
--
-- Sin `on delete`, o sea `no action` (que es el default de Postgres, no
-- `restrict`): si alguien intenta borrar un centro de costo que tiene
-- proyectos colgando, que falle. La diferencia con `restrict` es que
-- `no action` admite diferir el chequeo al final de la transaccion; para lo
-- que nos importa aca las dos frenan el borrado igual. Lo que NO queremos es
-- `set null`: perder en silencio a que buque pertenecia un proyecto.
--
-- Un centro de costo no se borra en Integra, se desactiva en Xubio.
-- ------------------------------------------------------------
alter table comercial.oportunidades
  add column if not exists centro_costo_id uuid references public.centros_costo(id);

alter table comercial.proyectos
  add column if not exists centro_costo_id uuid references public.centros_costo(id);

alter table comercial.operaciones
  add column if not exists centro_costo_id uuid references public.centros_costo(id);

alter table comercial.plantillas
  add column if not exists centro_costo_id uuid references public.centros_costo(id);

create index if not exists ix_com_opp_centro_costo
  on comercial.oportunidades (centro_costo_id) where centro_costo_id is not null;

create index if not exists ix_com_proy_centro_costo
  on comercial.proyectos (centro_costo_id) where centro_costo_id is not null;

create index if not exists ix_com_oper_centro_costo
  on comercial.operaciones (centro_costo_id) where centro_costo_id is not null;

create index if not exists ix_com_plant_centro_costo
  on comercial.plantillas (centro_costo_id) where centro_costo_id is not null;

comment on column comercial.oportunidades.centro_costo_id is
  'El buque, tomado del maestro que espeja Xubio. Reemplaza a `buque` (texto libre), que queda hasta que el formulario sea un desplegable.';
comment on column comercial.proyectos.centro_costo_id is
  'El buque, tomado del maestro que espeja Xubio. Es lo que usa Finanzas para imputar el costo.';
comment on column comercial.operaciones.centro_costo_id is
  'El buque que salio de verdad. Es lo que arma la linea de tiempo (public.v_buque_dias).';
comment on column comercial.plantillas.centro_costo_id is
  'El buque que la plantilla propone. Se copia al proyecto al usarla.';


-- ------------------------------------------------------------
-- 2b) Golondrina de Mar tambien es un buque de Comercial
--
-- Idempotente: si ya lo tiene, no cambia nada.
-- ------------------------------------------------------------
update public.centros_costo
set visible_modulos = array_append(coalesce(visible_modulos, '{}'), 'comercial')
where empresa = 'Parana Logistica'
  and nombre = 'Golondrina de Mar'
  and segmento = 'buque'
  and not ('comercial' = any(coalesce(visible_modulos, '{}')));


-- ------------------------------------------------------------
-- 3) Rellenar donde el texto coincide
--
-- El `= 1` del final no es paranoia: centros_costo es unico por (empresa,
-- nombre), asi que puede haber dos filas con el mismo nombre en empresas
-- distintas. Si aparecen dos, no hay forma de saber cual corresponde, y es
-- mejor dejar la fila sin asignar —y que salga listada en el paso 4— que
-- elegir una al azar y que el costo se impute al buque equivocado.
-- ------------------------------------------------------------
update comercial.oportunidades t
set centro_costo_id = c.id
from public.centros_costo c
where t.centro_costo_id is null
  and nullif(btrim(t.buque), '') is not null
  and lower(btrim(c.nombre)) = lower(btrim(t.buque))
  -- Solo buques de Comercial. Sin esto el texto "Astillero" se asigna al
  -- centro de costo Astillero, que no flota, y la fila queda peleada con el
  -- trigger del paso 6.
  and c.segmento = 'buque'
  and 'comercial' = any(c.visible_modulos)
  and (select count(*) from public.centros_costo c2
       where lower(btrim(c2.nombre)) = lower(btrim(t.buque))) = 1;

update comercial.proyectos t
set centro_costo_id = c.id
from public.centros_costo c
where t.centro_costo_id is null
  and nullif(btrim(t.buque), '') is not null
  and lower(btrim(c.nombre)) = lower(btrim(t.buque))
  -- Solo buques de Comercial. Sin esto el texto "Astillero" se asigna al
  -- centro de costo Astillero, que no flota, y la fila queda peleada con el
  -- trigger del paso 6.
  and c.segmento = 'buque'
  and 'comercial' = any(c.visible_modulos)
  and (select count(*) from public.centros_costo c2
       where lower(btrim(c2.nombre)) = lower(btrim(t.buque))) = 1;

update comercial.operaciones t
set centro_costo_id = c.id
from public.centros_costo c
where t.centro_costo_id is null
  and nullif(btrim(t.buque), '') is not null
  and lower(btrim(c.nombre)) = lower(btrim(t.buque))
  -- Solo buques de Comercial. Sin esto el texto "Astillero" se asigna al
  -- centro de costo Astillero, que no flota, y la fila queda peleada con el
  -- trigger del paso 6.
  and c.segmento = 'buque'
  and 'comercial' = any(c.visible_modulos)
  and (select count(*) from public.centros_costo c2
       where lower(btrim(c2.nombre)) = lower(btrim(t.buque))) = 1;

update comercial.plantillas t
set centro_costo_id = c.id
from public.centros_costo c
where t.centro_costo_id is null
  and nullif(btrim(t.buque), '') is not null
  and lower(btrim(c.nombre)) = lower(btrim(t.buque))
  -- Solo buques de Comercial. Sin esto el texto "Astillero" se asigna al
  -- centro de costo Astillero, que no flota, y la fila queda peleada con el
  -- trigger del paso 6.
  and c.segmento = 'buque'
  and 'comercial' = any(c.visible_modulos)
  and (select count(*) from public.centros_costo c2
       where lower(btrim(c2.nombre)) = lower(btrim(t.buque))) = 1;


-- ------------------------------------------------------------
-- 4) Que quedo sin asignar
--
-- Estas son las filas que tienen buque escrito pero no se pudieron cruzar.
-- Se arreglan a mano, una por una, con un update como el del final del
-- archivo. Hasta que no esten resueltas, su costo no se imputa a ningun
-- buque y sus dias no entran a la linea de tiempo.
-- ------------------------------------------------------------
select 'oportunidades' as tabla, nro_oportunidad as nro, nombre_proyecto as nombre, buque
from comercial.oportunidades
where centro_costo_id is null and nullif(btrim(buque), '') is not null
union all
select 'proyectos', nro_proyecto, nombre, buque
from comercial.proyectos
where centro_costo_id is null and nullif(btrim(buque), '') is not null
union all
select 'operaciones', nro_operacion, nombre, buque
from comercial.operaciones
where centro_costo_id is null and nullif(btrim(buque), '') is not null
union all
select 'plantillas', null, nombre, buque
from comercial.plantillas
where centro_costo_id is null and nullif(btrim(buque), '') is not null
order by 1, 2;


-- ------------------------------------------------------------
-- 5) Como quedo la cosa
-- ------------------------------------------------------------
select 'oportunidades' as tabla,
       count(*) filter (where centro_costo_id is not null)                                   as con_centro,
       count(*) filter (where centro_costo_id is null and nullif(btrim(buque),'') is not null) as texto_sin_cruzar,
       count(*) filter (where nullif(btrim(buque),'') is null and centro_costo_id is null)     as sin_buque
from comercial.oportunidades
union all
select 'proyectos',
       count(*) filter (where centro_costo_id is not null),
       count(*) filter (where centro_costo_id is null and nullif(btrim(buque),'') is not null),
       count(*) filter (where nullif(btrim(buque),'') is null and centro_costo_id is null)
from comercial.proyectos
union all
select 'operaciones',
       count(*) filter (where centro_costo_id is not null),
       count(*) filter (where centro_costo_id is null and nullif(btrim(buque),'') is not null),
       count(*) filter (where nullif(btrim(buque),'') is null and centro_costo_id is null)
from comercial.operaciones
union all
select 'plantillas',
       count(*) filter (where centro_costo_id is not null),
       count(*) filter (where centro_costo_id is null and nullif(btrim(buque),'') is not null),
       count(*) filter (where nullif(btrim(buque),'') is null and centro_costo_id is null)
from comercial.plantillas
order by 1;


-- ------------------------------------------------------------
-- 6) Que no se pueda elegir "Administracion" como buque
--
-- (Version aplicada: usa segmento y visible_modulos, que ya existen; ver el
-- AJUSTE del encabezado.)
--
-- El maestro tiene el Atlantic Dama y el Golondrina, pero tambien
-- Administracion y Astillero: son centros de costo, no buques. Un FK sin
-- este chequeo deja apuntar a cualquiera de los cuatro.
-- ------------------------------------------------------------
create or replace function comercial.valida_centro_costo_es_buque()
returns trigger
language plpgsql
set search_path = ''
as $valida$
begin
  if new.centro_costo_id is not null
     and not exists (
       select 1
       from public.centros_costo
       where id = new.centro_costo_id
         and segmento = 'buque'
         and 'comercial' = any(visible_modulos)
     ) then
    raise exception
      'El centro de costo % no es un buque de Comercial. Elegir uno marcado como buque y visible para comercial.',
      new.centro_costo_id
      using errcode = 'check_violation';
  end if;
  return new;
end;
$valida$;

drop trigger if exists trg_opp_centro_costo_es_buque on comercial.oportunidades;
create trigger trg_opp_centro_costo_es_buque
  before insert or update of centro_costo_id on comercial.oportunidades
  for each row execute function comercial.valida_centro_costo_es_buque();

drop trigger if exists trg_proy_centro_costo_es_buque on comercial.proyectos;
create trigger trg_proy_centro_costo_es_buque
  before insert or update of centro_costo_id on comercial.proyectos
  for each row execute function comercial.valida_centro_costo_es_buque();

drop trigger if exists trg_oper_centro_costo_es_buque on comercial.operaciones;
create trigger trg_oper_centro_costo_es_buque
  before insert or update of centro_costo_id on comercial.operaciones
  for each row execute function comercial.valida_centro_costo_es_buque();

drop trigger if exists trg_plant_centro_costo_es_buque on comercial.plantillas;
create trigger trg_plant_centro_costo_es_buque
  before insert or update of centro_costo_id on comercial.plantillas
  for each row execute function comercial.valida_centro_costo_es_buque();


-- ------------------------------------------------------------
-- ARREGLAR UNO A MANO (los que salieron en el paso 4)
--
--   update comercial.proyectos
--   set centro_costo_id = (select id from public.centros_costo
--                          where lower(btrim(nombre)) = 'atlantic dama'
--                            and empresa = 'Parana Logistica')
--   where nro_proyecto = 'PRY-7-2025';
--
-- LO QUE FALTA DESPUES DE ESTA MIGRACION
--
--   1. Cambiar los formularios: el campo de texto pasa a desplegable, con
--      la lista de public.centros_costo where es_buque. Son cuatro:
--      OportunidadForm, ProyectoForm, OperacionForm y PlantillaForm.
--   2. Arreglar a mano lo que haya quedado listado en el paso 4.
--   3. Recien ahi, otra migracion que ponga not null donde corresponda y
--      que borre la columna `buque`.
--
-- MARCHA ATRAS
--
--   drop trigger if exists trg_opp_centro_costo_es_buque   on comercial.oportunidades;
--   drop trigger if exists trg_proy_centro_costo_es_buque  on comercial.proyectos;
--   drop trigger if exists trg_oper_centro_costo_es_buque  on comercial.operaciones;
--   drop trigger if exists trg_plant_centro_costo_es_buque on comercial.plantillas;
--   drop function if exists comercial.valida_centro_costo_es_buque();
--   alter table comercial.oportunidades drop column if exists centro_costo_id;
--   alter table comercial.proyectos     drop column if exists centro_costo_id;
--   alter table comercial.operaciones   drop column if exists centro_costo_id;
--   alter table comercial.plantillas    drop column if exists centro_costo_id;
--
-- Sin riesgo: la columna `buque` no se toco, asi que volver atras no pierde
-- ningun dato. Lo unico que se pierde es el trabajo de cruzar.
-- ------------------------------------------------------------
