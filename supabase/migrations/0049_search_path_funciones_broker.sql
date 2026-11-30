-- Las dos funciones de la comision de broker (0047) quedaban sin search_path
-- fijo: Supabase lo marca como aviso de seguridad. Todo lo que usan esta
-- calificado con comercial. o es de pg_catalog.
alter function comercial.comision_de_broker() set search_path = pg_catalog, comercial;
alter function comercial.recalcular_comision_broker() set search_path = pg_catalog, comercial;
