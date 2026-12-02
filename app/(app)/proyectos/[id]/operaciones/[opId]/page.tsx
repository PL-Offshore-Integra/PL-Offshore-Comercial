import Link from "next/link";
import { notFound } from "next/navigation";
import OperacionForm, { PieDeLaOperacion } from "@/components/OperacionForm";
import {
  actualizarOperacion,
  borrarAdjuntoOperacion,
  borrarOperacion,
} from "@/app/(app)/operaciones/actions";
import ImprimirCalculo from "@/components/ImprimirCalculo";
import OrdenDeCompra from "@/components/OrdenDeCompra";
import SubirAdjuntos from "@/components/SubirAdjuntos";
import { pesoLegible } from "@/lib/adjuntos";
import { diasLegibles, fechaHoraLegible, fechaHoraSiLaTiene, fechaLegible } from "@/lib/fechas";
import { estadoDeOC } from "@/lib/oc";
import { EXTRAS } from "@/lib/renglones";
import { createClient } from "@/lib/supabase/server";
import { leerZonasPara } from "@/lib/zonas";
import type { Operacion, OperacionAdjunto, OperacionTarifa, Proyecto } from "@/lib/types";

// Los dos documentos que se arman por salida y se le mandan al cliente para
// que de el OK. Hoy los hace Maximo en Excel y los pasa a PDF; al menos van a
// tener donde vivir, junto a la salida que describen.
const CLASES: { id: "calculo" | "sof"; titulo: string; label: string }[] = [
  { id: "calculo", titulo: "Calculo de la tarifa", label: "Subir calculo" },
  { id: "sof", titulo: "Statement of facts", label: "Subir SOF" },
];

export default async function OperacionPage({
  params,
}: {
  params: Promise<{ id: string; opId: string }>;
}) {
  const { id, opId } = await params;
  const supabase = await createClient();

  const { data: proy } = await supabase.from("proyectos").select("*").eq("id", id).single();
  if (!proy) notFound();
  const proyecto = proy as Proyecto;

  const { data } = await supabase.from("operaciones").select("*").eq("id", opId).single();
  if (!data) notFound();
  const operacion = data as Operacion;

  // La operacion tiene que ser de este proyecto: si no, la URL esta armada a
  // mano y mostrarla mezclaria dos trabajos.
  if (operacion.proyecto_id !== proyecto.id) notFound();

  const { data: filas } = await supabase
    .from("operacion_tarifas")
    .select("*")
    .eq("operacion_id", opId)
    .order("orden", { ascending: true });
  const tarifas = (filas ?? []) as OperacionTarifa[];

  // Una salida con renglones es un hire statement (0044): se muestra como
  // tal y no con la hoja de una salida de servicios (buque madre, ventanas).
  const { data: rens } = await supabase
    .from("operacion_renglones")
    .select("*")
    .eq("operacion_id", opId)
    .order("orden", { ascending: true });
  const renglones = (rens ?? []) as {
    id: string;
    concepto: string;
    detalle: string | null;
    desde: string | null;
    hasta: string | null;
    cantidad: number | null;
    unidad: string | null;
    precio_unitario: number;
    importe: number | null;
  }[];
  const esHire = renglones.length > 0;
  const totalHire = renglones.reduce((a, r) => a + Number(r.importe ?? 0), 0);
  const usd = (v: number) =>
    new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: operacion.moneda === "ARS" ? "ARS" : "USD",
      minimumFractionDigits: 2,
    }).format(v);
  const nombreDeConcepto = (c: string) =>
    c === "hire" ? "Hire" : (EXTRAS.find((e) => e.concepto === c)?.label ?? c);

  const { data: docs } = await supabase
    .from("operacion_adjuntos")
    .select("*")
    .eq("operacion_id", opId)
    .order("created_at", { ascending: false });
  const adjuntos = (docs ?? []) as OperacionAdjunto[];

  // El bucket es privado: URL firmada de corta duracion, no link permanente.
  const firmadas = new Map<string, string>();
  if (adjuntos.length) {
    const { data: urls } = await supabase.storage
      .from("comercial")
      .createSignedUrls(adjuntos.map((a) => a.path), 60 * 30);
    for (const u of urls ?? []) {
      if (u.signedUrl && u.path) firmadas.set(u.path, u.signedUrl);
    }
  }

  // Orden de compra del cliente (0051): solo aplica a los hire statements.
  const { data: factOp } = await supabase
    .from("facturas_listado")
    .select("operacion_id")
    .eq("operacion_id", opId);
  const estadoOC = esHire ? estadoDeOC(operacion, factOp ?? []) : null;
  const pdfsOC = adjuntos
    .filter((a) => a.clase === "oc")
    .map((a) => ({
      id: a.id,
      nombre: a.nombre,
      url: firmadas.get(a.path) ?? null,
      tamano: a.tamano_bytes,
      quitar: borrarAdjuntoOperacion.bind(null, a.id, a.path),
    }));
  const mailOC = {
    asunto: `OC ${operacion.oc_numero ?? ""} · ${proyecto.compania ?? ""} · ${operacion.nombre}`.trim(),
    cuerpo: [
      "Hola,",
      "",
      `Recibimos la orden de compra ${operacion.oc_numero ?? ""} de ${proyecto.compania ?? "el cliente"}${operacion.oc_recibida_el ? ` el ${fechaLegible(operacion.oc_recibida_el)}` : ""}.`,
      "",
      `Hire statement: ${operacion.nombre}`,
      `Buque: ${operacion.buque ?? proyecto.buque ?? "—"}`,
      `Periodo: ${fechaHoraLegible(operacion.fecha_inicio)} al ${fechaHoraLegible(operacion.fecha_fin)}`,
      `Importe (neto): ${usd(totalHire)}`,
      "",
      "Adjunto la OC para que se emita la factura.",
      "",
      "Gracias.",
    ].join("\n"),
  };

  const guardar = actualizarOperacion.bind(null, operacion.id);
  const eliminar = borrarOperacion.bind(null, operacion.id);
  // El cupo de 20 MB es por salida: el calculo, el statement of facts y el
  // resto suman contra el mismo tope, asi que los tres cuadros reciben el
  // total de lo cargado.
  const pesaCargado = adjuntos.reduce((suma, a) => suma + (a.tamano_bytes ?? 0), 0);

  // Con la zona de esta salida incluida aunque se haya retirado del maestro.
  const zonas = await leerZonasPara(operacion.zona_id);

  return (
    <div>
      <div className="flex-between mb16">
        <span className="tag">
          {operacion.nro_operacion ?? "sin nro"} &middot; {operacion.nombre}
        </span>
        <div className="fila-acciones">
          {!esHire && (
            <Link
              href={`/proyectos/${proyecto.id}/operaciones/${operacion.id}/calculo`}
              className="btn btn-amarillo btn-sm"
            >
              Calculo para el cliente
            </Link>
          )}
          {esHire && (
            <Link
              href={`/proyectos/${proyecto.id}/operaciones/${operacion.id}/hire-statement/editar`}
              className="btn btn-amarillo btn-sm"
            >
              Editar
            </Link>
          )}
          <form action={eliminar}>
            <button type="submit" className="btn btn-danger btn-sm">
              Eliminar
            </button>
          </form>
        </div>
      </div>

      {esHire ? (
        <div className="card">
          <div className="card-title">
            <span>
              Hire statement
              <span className="text-muted">
                {" "}
                · {operacion.buque ?? proyecto.buque} · {proyecto.nombre}
              </span>
            </span>
            <ImprimirCalculo />
          </div>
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
                        ? (new Date(r.hasta).getTime() - new Date(r.desde).getTime()) / 86_400_000
                        : null;
                  return (
                    <tr key={r.id}>
                      <td>
                        {nombreDeConcepto(r.concepto)}
                        {r.detalle && <div className="text-muted">{r.detalle}</div>}
                      </td>
                      <td className="text-mono">{r.desde ? fechaHoraSiLaTiene(r.desde) : "—"}</td>
                      <td className="text-mono">{r.hasta ? fechaHoraSiLaTiene(r.hasta) : "—"}</td>
                      <td className="text-mono" style={{ textAlign: "right" }}>
                        {dias === null ? "—" : diasLegibles(dias)}
                      </td>
                      <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                        {usd(Number(r.precio_unitario))}
                      </td>
                      <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                        {usd(Number(r.importe ?? 0))}
                      </td>
                    </tr>
                  );
                })}
                <tr className="fila-total">
                  <td colSpan={5}>Total (neto)</td>
                  <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                    {usd(totalHire)}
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
      ) : (
        <OperacionForm
          action={guardar}
          proyecto={proyecto}
          operacion={operacion}
          tarifas={tarifas}
          zonas={zonas}
        />
      )}

      {esHire && (
        <OrdenDeCompra
          operacionId={operacion.id}
          proyectoId={proyecto.id}
          estado={estadoOC}
          numero={operacion.oc_numero ?? null}
          recibidaEl={operacion.oc_recibida_el ?? null}
          pdfs={pdfsOC}
          usado={pesaCargado}
          mail={mailOC}
        />
      )}

      {CLASES.map((clase) => {
        const suyos = adjuntos.filter((a) => a.clase === clase.id);
        return (
          <div className="card" key={clase.id}>
            <div className="form-section">{clase.titulo}</div>

            {suyos.length === 0 ? (
              <div className="empty-state mb16">Todavia no se cargo.</div>
            ) : (
              <div className="table-wrap mb16">
                <table>
                  <tbody>
                    {suyos.map((a) => {
                      const url = firmadas.get(a.path);
                      const quitar = borrarAdjuntoOperacion.bind(null, a.id, a.path);
                      return (
                        <tr key={a.id}>
                          <td>
                            {url ? (
                              <a href={url} target="_blank" rel="noreferrer">
                                {a.nombre}
                              </a>
                            ) : (
                              a.nombre
                            )}
                          </td>
                          <td className="text-mono">{pesoLegible(a.tamano_bytes)}</td>
                          <td style={{ textAlign: "right" }}>
                            <form action={quitar}>
                              <button type="submit" className="btn btn-danger btn-sm">
                                Borrar
                              </button>
                            </form>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <SubirAdjuntos
              entidad="operacion"
              id={operacion.id}
              clase={clase.id}
              usado={pesaCargado}
              etiqueta={clase.label}
            />
          </div>
        );
      })}

      <div className="card">
        <div className="form-section">Otra documentacion</div>
        {adjuntos.filter((a) => a.clase === "otro").length === 0 ? (
          <div className="empty-state mb16">Sin otra documentacion.</div>
        ) : (
          <div className="table-wrap mb16">
            <table>
              <tbody>
                {adjuntos
                  .filter((a) => a.clase === "otro")
                  .map((a) => {
                    const url = firmadas.get(a.path);
                    const quitar = borrarAdjuntoOperacion.bind(null, a.id, a.path);
                    return (
                      <tr key={a.id}>
                        <td>
                          {url ? (
                            <a href={url} target="_blank" rel="noreferrer">
                              {a.nombre}
                            </a>
                          ) : (
                            a.nombre
                          )}
                        </td>
                        <td className="text-mono">{pesoLegible(a.tamano_bytes)}</td>
                        <td style={{ textAlign: "right" }}>
                          <form action={quitar}>
                            <button type="submit" className="btn btn-danger btn-sm">
                              Borrar
                            </button>
                          </form>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
        <SubirAdjuntos
          entidad="operacion"
          id={operacion.id}
          clase="otro"
          usado={pesaCargado}
        />
      </div>

      <div className="info-box accent mb16">
        Esta salida es del proyecto{" "}
        <Link href={`/proyectos/${proyecto.id}`}>
          <strong>
            {proyecto.nro_proyecto} · {proyecto.nombre}
          </strong>
        </Link>
        .
      </div>

      {/* El pie al final de todo, igual que en oportunidades y proyectos. */}
      <PieDeLaOperacion proyectoId={proyecto.id} />
    </div>
  );
}
