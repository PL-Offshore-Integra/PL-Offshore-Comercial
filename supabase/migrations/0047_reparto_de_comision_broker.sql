-- ------------------------------------------------------------
-- 0047 · Reparto de la comision de broker
--
-- PL le factura a FIT una comision por dia y la reparte: del Majestic
-- (1.500 por dia) 500 van a MMG, 500 a HF y 500 se queda PL; del Hulk
-- (2.000 por dia) 1.000 van a MMG y 1.000 se queda PL.
--
--   1) proyecto_participaciones: cuanto por dia se lleva cada socio.
--   2) facturas.comision se calcula sola con eso (lo que se traspasa).
--   3) broker_movimientos: lo que cada socio factura y lo que PL le paga,
--      para saber cuanto se le debe.
-- ------------------------------------------------------------

create table if not exists comercial.proyecto_participaciones (
  id          uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references comercial.proyectos(id) on delete cascade,
  socio       text not null check (socio in ('PL','MMG','HF')),
  usd_por_dia numeric not null check (usd_por_dia > 0),
  created_at  timestamptz not null default now(),
  unique (proyecto_id, socio)
);

create table if not exists comercial.broker_movimientos (
  id          uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references comercial.proyectos(id) on delete cascade,
  socio       text not null check (socio in ('MMG','HF')),
  -- pago: PL le transfirio al socio. pago_por_cuenta: PL pago un gasto que le
  -- correspondia al socio (Houston-A). factura: lo que el socio le facturo a PL
  -- (informativo: la deuda ya esta devengada, no cambia el saldo).
  tipo        text not null check (tipo in ('pago','pago_por_cuenta','factura')),
  fecha       date not null,
  importe     numeric not null check (importe > 0),
  moneda      text not null default 'USD',
  referencia  text,
  notas       text,
  created_at  timestamptz not null default now()
);
create index if not exists broker_movimientos_proyecto on comercial.broker_movimientos(proyecto_id);

-- La comision de cada factura = importe x (lo de los socios / total por dia).
create or replace function comercial.comision_de_broker()
returns trigger language plpgsql as $$
declare terceros numeric; total numeric;
begin
  select coalesce(sum(usd_por_dia) filter (where socio <> 'PL'), 0), coalesce(sum(usd_por_dia), 0)
    into terceros, total
    from comercial.proyecto_participaciones where proyecto_id = new.proyecto_id;
  if total > 0 then
    new.comision := round(new.importe * terceros / total, 2);
  end if;
  return new;
end $$;

drop trigger if exists facturas_comision_broker on comercial.facturas;
create trigger facturas_comision_broker
  before insert or update of importe, proyecto_id on comercial.facturas
  for each row execute function comercial.comision_de_broker();

-- Si cambia el reparto, se recalculan las facturas del proyecto.
create or replace function comercial.recalcular_comision_broker()
returns trigger language plpgsql as $$
declare pid uuid := coalesce(new.proyecto_id, old.proyecto_id);
begin
  update comercial.facturas set importe = importe where proyecto_id = pid;
  return null;
end $$;

drop trigger if exists participaciones_recalculan on comercial.proyecto_participaciones;
create trigger participaciones_recalculan
  after insert or update or delete on comercial.proyecto_participaciones
  for each row execute function comercial.recalcular_comision_broker();

-- RLS y grants · mismo criterio que el resto del esquema
alter table comercial.proyecto_participaciones enable row level security;
alter table comercial.broker_movimientos enable row level security;
drop policy if exists "authenticated_all_participaciones" on comercial.proyecto_participaciones;
create policy "authenticated_all_participaciones" on comercial.proyecto_participaciones
  for all to authenticated using (true) with check (true);
drop policy if exists "authenticated_all_broker_mov" on comercial.broker_movimientos;
create policy "authenticated_all_broker_mov" on comercial.broker_movimientos
  for all to authenticated using (true) with check (true);
grant select, insert, update, delete on comercial.proyecto_participaciones, comercial.broker_movimientos
  to authenticated, service_role;

-- ------------------------------------------------------------
-- Datos iniciales (planilla MMA Majestic+Hulk_broker.xlsx)
-- Majestic = PRY-5-2026 · Hulk II = PRY-7-2026
-- ------------------------------------------------------------
insert into comercial.proyecto_participaciones (proyecto_id, socio, usd_por_dia) values
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','MMG',500),
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','HF',500),
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','PL',500),
  ('c7babbc4-e260-4360-baef-6b89215cc99f','MMG',1000),
  ('c7babbc4-e260-4360-baef-6b89215cc99f','PL',1000)
on conflict (proyecto_id, socio) do nothing;

insert into comercial.broker_movimientos (proyecto_id, socio, tipo, fecha, importe, referencia) values
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','MMG','pago','2026-07-28',5750,null),
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','MMG','pago','2026-08-05',3500,null),
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','MMG','pago','2026-08-28',6000,null),
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','MMG','pago','2026-08-31',5600,null),
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','MMG','pago','2026-09-11',6750,null),
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','MMG','pago_por_cuenta','2026-09-16',30720.76,'Houston-A'),
  ('fe854cb1-b239-449d-98e5-2f9ef70b601a','MMG','pago','2026-10-02',5250,null),
  ('c7babbc4-e260-4360-baef-6b89215cc99f','MMG','pago','2026-11-11',8000,null),
  ('c7babbc4-e260-4360-baef-6b89215cc99f','MMG','pago','2026-11-25',15000,null);
