import Link from "next/link";
import { notFound } from "next/navigation";
import ImprimirCalculo from "@/components/ImprimirCalculo";
import { diasLegibles, fechaHoraSiLaTiene, fechaLegible } from "@/lib/fechas";
import { EXTRAS } from "@/lib/renglones";
import { createClient } from "@/lib/supabase/server";
import type { Operacion, Proyecto } from "@/lib/types";

// El hire statement como documento, listo para sacar en PDF: es lo que se
// abre al crearlo y desde el boton Exportar de las salidas del proyecto. Usa la
// misma hoja que el calculo de una salida.
export default async function HireStatementDocumentoPage({
  params,
}: {
  params: Promise<{ id: string; opId: string }>;
}) {
  const { id, opId } = await params;
  const supabase = await createClient();

  const [{ data: p }, { data: o }, { data: rens }] = await Promise.all([
    supabase.from("proyectos").select("*").eq("id", id).single(),
    supabase.from("operaciones").select("*").eq("id", opId).single(),
    supabase
      .from("operacion_renglones")
      .select("*")
      .eq("operacion_id", opId)
      .order("orden", { ascending: true }),
  ]);
  if (!p || !o) notFound();
  const proyecto = p as Proyecto;
  const operacion = o as Operacion;
  if (operacion.proyecto_id !== proyecto.id) notFound();

  const renglones = (rens ?? []) as {
    id: string;
    concepto: string;
    detalle: string | null;
    desde: string | null;
    hasta: string | null;
    cantidad: number | null;
    precio_unitario: number;
    importe: number | null;
  }[];
  if (renglones.length === 0) notFound();

  const { data: zona } = proyecto.zona_id
    ? await supabase.from("zonas").select("nombre").eq("id", proyecto.zona_id).maybeSingle()
    : { data: null };

  const total = renglones.reduce((a, r) => a + Number(r.importe ?? 0), 0);
  const plata = (v: number) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: operacion.moneda === "ARS" ? "ARS" : "USD",
      minimumFractionDigits: 2,
    }).format(v);
  const nombreDe = (c: string) =>
    c === "hire" ? "Hire" : (EXTRAS.find((e) => e.concepto === c)?.label ?? c);

  return (
    <div className="documento">
      <div className="flex-between mb16 no-imprimir">
        <Link href={`/proyectos/${proyecto.id}`} className="btn btn-ghost btn-sm">
          Volver al proyecto
        </Link>
        <div className="fila-acciones">
          <Link
            href={`/proyectos/${proyecto.id}/operaciones/${operacion.id}/hire-statement/editar`}
            className="btn btn-ghost btn-sm"
          >
            Editar
          </Link>
          <ImprimirCalculo />
        </div>
      </div>

      <div className="hoja-marco">
        <div className="hoja">
          <div className="card">
            <div
              style={{
                border: "1px solid var(--text)",
                textAlign: "center",
                fontWeight: 700,
                fontSize: 22,
                padding: "8px 0",
                letterSpacing: ".02em",
              }}
            >
              HIRE STATEMENT
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontWeight: 700,
                padding: "6px 0",
                borderBottom: "1px solid var(--text)",
              }}
            >
              <span>
                VESSEL: <span style={{ marginLeft: 40 }}>{(operacion.buque ?? proyecto.buque ?? "—").toUpperCase()}</span>
              </span>
              <span>
                CP Date: <span style={{ marginLeft: 24 }}>{fechaLegible(proyecto.cp_fecha)}</span>
              </span>
            </div>
            <div style={{ display: "flex", gap: 24, padding: "10px 0" }}>
              <div style={{ flex: 1, display: "grid", gridTemplateColumns: "130px 1fr", rowGap: 14 }}>
                <span className="text-muted">Scope:</span>
                <span>{proyecto.scope_en ?? ""}</span>
                <span className="text-muted">Area of ops:</span>
                <span>{zona?.nombre ?? ""}</span>
                <span className="text-muted">Charterer:</span>
                <span>{proyecto.compania ?? ""}</span>
                <span className="text-muted">Charter Party:</span>
                <span>{proyecto.charter_party ?? ""}</span>
              </div>
              <div style={{ flex: 1, display: "flex", gap: 8 }}>
                <span className="text-muted" style={{ whiteSpace: "nowrap" }}>
                  Special Considerations:
                </span>
                <div
                  style={{
                    flex: 1,
                    border: "1px solid var(--text)",
                    minHeight: 110,
                    padding: 8,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {proyecto.consideraciones_especiales ?? ""}
                </div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 0, fontWeight: 700, paddingTop: 6 }}>
              <span style={{ width: 130 }}>HIRE</span>
              <span>{proyecto.hire_condicion ?? ""}</span>
            </div>
            <div className="text-muted" style={{ marginTop: 8 }}>
              {operacion.nombre} · {proyecto.nro_proyecto}
            </div>
          </div>

          <div className="card">
            <div className="table-wrap">
              <table className="tabla-doc">
                <thead>
                  <tr>
                    <th>Concepto</th>
                    <th>Desde</th>
                    <th>Hasta</th>
                    <th style={{ textAlign: "right" }}>Cantidad</th>
                    <th style={{ textAlign: "right" }}>Precio</th>
                    <th style={{ textAlign: "right" }}>Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {renglones.map((r) => {
                    const dias =
                      r.cantidad !== null
                        ? Number(r.cantidad)
                        : r.desde && r.hasta
                          ? (new Date(r.hasta).getTime() - new Date(r.desde).getTime()) /
                            86_400_000
                          : null;
                    return (
                      <tr key={r.id}>
                        <td>
                          {nombreDe(r.concepto)}
                          {r.detalle && <div className="text-muted">{r.detalle}</div>}
                        </td>
                        <td className="text-mono">
                          {r.desde ? fechaHoraSiLaTiene(r.desde) : "—"}
                        </td>
                        <td className="text-mono">
                          {r.hasta ? fechaHoraSiLaTiene(r.hasta) : "—"}
                        </td>
                        <td className="text-mono" style={{ textAlign: "right" }}>
                          {dias === null ? "—" : diasLegibles(dias)}
                        </td>
                        <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                          {plata(Number(r.precio_unitario))}
                        </td>
                        <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                          {plata(Number(r.importe ?? 0))}
                        </td>
                      </tr>
                    );
                  })}
                  <tr className="fila-total">
                    <td colSpan={5}>Total (neto)</td>
                    <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                      {plata(total)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="doc-pie">
              {proyecto.iva === "exento"
                ? "Exento de IVA."
                : "Los importes no incluyen IVA: se suma al facturar."}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
