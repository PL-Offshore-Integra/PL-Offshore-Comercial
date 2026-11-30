-- Datos de cabecera del hire statement, que se cargan una vez en el proyecto.
alter table comercial.proyectos
  add column if not exists cp_fecha date,
  add column if not exists charter_party text,
  add column if not exists consideraciones_especiales text,
  add column if not exists hire_condicion text;

comment on column comercial.proyectos.cp_fecha is 'CP Date: fecha del charter party.';
comment on column comercial.proyectos.charter_party is 'Charter Party: p. ej. BIMCO Supplytime 2017.';
comment on column comercial.proyectos.consideraciones_especiales is 'Special Considerations del hire statement. Texto libre.';
comment on column comercial.proyectos.hire_condicion is 'Linea HIRE de la cabecera, tal cual: p. ej. Minimum hire 30 days @ $21,800.';
