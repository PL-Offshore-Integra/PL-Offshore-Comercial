import type { createClient } from "@/lib/supabase/server";
import { esPeriodoMensual, type ProyectoBroker } from "@/lib/alertaBroker";

type Cliente = Awaited<ReturnType<typeof createClient>>;

// Los datos de la alerta de facturacion del broker, para las pantallas que no
// los traen ya: los proyectos de brokeraje, hasta donde se facturo cada uno
// (fin del periodo de su ultima factura) y lo que se le factura a FIT por dia.
export async function leerProyectosBroker(supabase: Cliente): Promise<ProyectoBroker[]> {
  const { data: proys } = await supabase
    .from("proyectos")
    .select("id, nro_proyecto, nombre, compania, ciclo_facturacion")
    .eq("estructura_tarifaria", "broker")
    .order("nro_proyecto");
  const ids = (proys ?? []).map((p) => p.id as string);
  if (ids.length === 0) return [];

  const [{ data: facts }, { data: parts }] = await Promise.all([
    supabase.from("facturas").select("proyecto_id, periodo_desde, periodo_hasta").in("proyecto_id", ids),
    supabase.from("proyecto_participaciones").select("proyecto_id, usd_por_dia").in("proyecto_id", ids),
  ]);

  return (proys ?? []).map((p) => {
    // La ultima factura con periodo: de ahi sale hasta donde se facturo y si
    // el proyecto se factura por mes.
    const ultima = (facts ?? [])
      .filter((f) => f.proyecto_id === p.id && f.periodo_hasta)
      .sort((a, b) => (a.periodo_hasta as string).localeCompare(b.periodo_hasta as string))
      .at(-1);
    return {
      id: p.id as string,
      nro: (p.nro_proyecto as string | null) ?? "",
      nombre: p.nombre as string,
      hasta: (ultima?.periodo_hasta as string | undefined) ?? null,
      mensual: !!(
        ultima?.periodo_desde && esPeriodoMensual(ultima.periodo_desde as string, ultima.periodo_hasta as string)
      ),
      mesVencido: p.ciclo_facturacion === "mes_vencido",
      pideOC: /bah[ií]a grande/i.test((p.compania as string | null) ?? ""),
      tarifa: (parts ?? [])
        .filter((x) => x.proyecto_id === p.id)
        .reduce((a, x) => a + Number(x.usd_por_dia), 0),
    };
  });
}
