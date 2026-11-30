import Link from "next/link";
import FacturacionPorMes from "@/components/FacturacionPorMes";
import { pendienteDeFacturar, type SalidaSinFacturar } from "@/lib/facturas";
import { hoyEnArgentina } from "@/lib/fechas";
import { createClient } from "@/lib/supabase/server";
import type { FacturaListada, Operacion } from "@/lib/types";

// La facturacion por buque y por mes: la vista que tiene el Excel
// "REMOLCADORES - RESUMEN 2026", una hoja por buque con el mes de cada
// trabajo.
//
// Vive aparte del tablero de /facturacion y no lo reemplaza: ahi se mira
// factura por factura y que hay que ir a cobrar, aca se mira cuanto produjo
// cada buque mes a mes. Son dos preguntas distintas y meterlas en la misma
// pantalla alargaba una que ya tiene cuatro tablas.
//
// LO QUE HOY SE VE MAL Y POR QUE
//
//   Las nueve facturas de Fugro cuelgan todas de OP-13 y las dos de HOC de
//   OP-17, una sola salida que cubre el trabajo entero. Por mes de operacion,
//   entonces, la Atlantic Dama cae casi toda en un mes. Se arregla cargando
//   los hire statements como salidas, no tocando esta pantalla: el mes sale
//   de la salida y la salida es la que todavia no esta partida.
export default async function FacturacionPorMesPage() {
  const supabase = await createClient();
  const hoy = hoyEnArgentina();

  const [{ data, error }, { data: sal }] = await Promise.all([
    supabase.from("facturas_listado").select("*"),
    supabase
      .from("operaciones")
      .select("*")
      .neq("estado", "cancelada"),
  ]);

  const facturas = (data ?? []) as FacturaListada[];
  const operaciones = (sal ?? []) as Operacion[];

  // Lo que falta facturar es valor menos facturado, salida por salida: un
  // charter largo se factura por mes, asi que una salida con facturas puede
  // tener plata pendiente igual.
  const sinFacturar: SalidaSinFacturar[] = pendienteDeFacturar(operaciones, facturas).map(
    (p) => ({
      buque: p.salida.buque,
      moneda: p.salida.moneda,
      pendiente: p.pendiente,
      fecha_inicio: p.salida.fecha_inicio?.slice(0, 10) ?? null,
    })
  );

  return (
    <div>
      {error && (
        <div className="info-box danger mb16">
          No se pudieron leer las facturas: {error.message}
        </div>
      )}

      <FacturacionPorMes facturas={facturas} sinFacturar={sinFacturar} hoy={hoy} />

      <div className="fila-acciones mt16">
        <Link href="/facturacion" className="btn btn-ghost btn-sm">
          Volver al tablero de facturacion
        </Link>
      </div>
    </div>
  );
}
