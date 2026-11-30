import BrokerTablero, { type DatosProyecto } from "@/components/BrokerTablero";
import TabsBroker from "@/components/TabsBroker";
import { hoyEnArgentina } from "@/lib/fechas";
import { resultadoPorMes } from "@/lib/resultadoBroker";
import { createClient } from "@/lib/supabase/server";
import { estadoDeFactura } from "@/lib/types";

// El tablero del brokeraje: lo que se le factura a FIT, lo que se cobra, lo que
// se reparte con los socios, lo que se les pago y lo que se les debe. Aca solo
// se leen y se calculan los datos; lo interactivo vive en BrokerTablero.
export default async function BrokerDashboardPage() {
  const supabase = await createClient();
  const hoy = hoyEnArgentina();

  const { data: parts } = await supabase.from("proyecto_participaciones").select("*");
  const ids = [...new Set((parts ?? []).map((p) => p.proyecto_id as string))];

  const { data: proys } = ids.length
    ? await supabase.from("proyectos").select("id, nro_proyecto, nombre, inicio_servicio").in("id", ids).order("nro_proyecto")
    : { data: [] };
  const { data: facts } = ids.length
    ? await supabase
        .from("facturas")
        .select("id, proyecto_id, nro_factura, fecha_emision, importe, vencimiento, cobro_moneda, cobro_fecha, periodo_desde, periodo_hasta")
        .in("proyecto_id", ids)
    : { data: [] };
  const { data: movs } = ids.length
    ? await supabase
        .from("broker_movimientos")
        .select("id, proyecto_id, socio, tipo, fecha, importe, referencia")
        .in("proyecto_id", ids)
    : { data: [] };

  const proyectos: DatosProyecto[] = (proys ?? []).map((p) => {
    const fs = (facts ?? []).filter((f) => f.proyecto_id === p.id);
    const reparto = (parts ?? [])
      .filter((x) => x.proyecto_id === p.id)
      .map((x) => ({ socio: x.socio as string, usd_por_dia: Number(x.usd_por_dia) }));
    const total = reparto.reduce((a, r) => a + r.usd_por_dia, 0);
    const facturado = fs.reduce((a, f) => a + Number(f.importe), 0);
    const parte = (so: string) =>
      total > 0 ? (facturado * (reparto.find((r) => r.socio === so)?.usd_por_dia ?? 0)) / total : 0;

    const vencida = (f: { cobro_moneda: string | null; vencimiento: string | null }) =>
      estadoDeFactura(
        { cobro_moneda: f.cobro_moneda as "USD" | "ARS" | null, vencimiento: f.vencimiento },
        hoy
      ) === "vencida";

    const mios = (movs ?? []).filter((m) => m.proyecto_id === p.id);
    const pagado = (so: string) =>
      mios.filter((m) => m.socio === so && m.tipo !== "factura").reduce((a, m) => a + Number(m.importe), 0);

    const primera = fs.map((f) => f.periodo_desde as string | null).filter((x): x is string => !!x).sort()[0];
    const inicio = (p.inicio_servicio as string | null)?.slice(0, 16) ?? primera ?? null;

    return {
      id: p.id,
      nro: p.nro_proyecto,
      nombre: p.nombre,
      hasta: fs.map((f) => f.periodo_hasta as string | null).filter((x): x is string => !!x).sort().at(-1) ?? null,
      facturado,
      tarifa: total,
      cobrado: fs.filter((f) => f.cobro_moneda).reduce((a, f) => a + Number(f.importe), 0),
      vencido: fs.filter(vencida).reduce((a, f) => a + Number(f.importe), 0),
      devengado: { PL: parte("PL"), MMG: parte("MMG"), HF: parte("HF") },
      participacion: {
        MMG: total > 0 ? (reparto.find((r) => r.socio === "MMG")?.usd_por_dia ?? 0) / total : 0,
        HF: total > 0 ? (reparto.find((r) => r.socio === "HF")?.usd_por_dia ?? 0) / total : 0,
      },
      facturas: fs.map((x) => ({
        id: x.id,
        nro: x.nro_factura,
        fecha: x.fecha_emision as string,
        importe: Number(x.importe),
        cobro: (x.cobro_fecha as string | null) ?? null,
        desde: (x.periodo_desde as string | null) ?? null,
        hasta: (x.periodo_hasta as string | null) ?? null,
      })),
      pagado: { MMG: pagado("MMG"), HF: pagado("HF") },
      meses: (inicio ? resultadoPorMes(inicio, facturado, reparto) : []).map((m) => ({
        mes: m.mes,
        PL: m.porSocio["PL"] ?? 0,
        MMG: m.porSocio["MMG"] ?? 0,
        HF: m.porSocio["HF"] ?? 0,
      })),
      movimientos: mios.map((m) => ({
        id: m.id,
        socio: m.socio,
        tipo: m.tipo,
        fecha: m.fecha,
        importe: Number(m.importe),
        referencia: m.referencia,
      })),
      abiertas: fs
        .filter((f) => !f.cobro_moneda)
        .map((f) => ({
          id: f.id,
          nro: f.nro_factura,
          fecha: f.fecha_emision as string,
          vencimiento: f.vencimiento,
          importe: Number(f.importe),
          vencida: vencida(f),
        })),
    };
  });

  return (
    <div>
      <TabsBroker />
      {proyectos.length === 0 ? (
        <div className="empty-state">Todavia no hay proyectos de broker con reparto cargado.</div>
      ) : (
        <BrokerTablero proyectos={proyectos} hoy={hoy} />
      )}
    </div>
  );
}
