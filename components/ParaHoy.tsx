"use client";

import Link from "next/link";
import AlertasBroker from "@/components/AlertasBroker";
import { alertasDeBroker, type ProyectoBroker } from "@/lib/alertaBroker";
import { fechaLegible } from "@/lib/fechas";
import type { EstadoDeCobranza } from "@/lib/facturas";
import {
  DIAS_FRIA,
  sumarPorMoneda,
  type OportunidadFria,
  type ParaHoy as Datos,
} from "@/lib/paraHoy";
import { netoDeFactura, type Moneda } from "@/lib/types";

const plata = (moneda: Moneda | string, valor: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: moneda === "ARS" ? "ARS" : "USD",
    maximumFractionDigits: 2,
  }).format(valor);

const montos = (t: [Moneda, number][]) => t.map(([m, v]) => plata(m, v)).join(" + ") || "—";

const dias = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

// Lo primero del tablero: que esta vencido y que falta facturar, de toda
// Parana Logistica. Dos listas cortas y accionables. Si no hay nada, lo dice.
export default function ParaHoy({
  datos,
  proyectosBroker,
  hoy,
  alElegir,
  frias = [],
  otrosAnios = [],
  alElegirAnio,
}: {
  datos: Datos;
  proyectosBroker: ProyectoBroker[];
  hoy: string;
  // Tocar el titulo de una lista filtra el tablero por ese estado.
  alElegir: (estado: EstadoDeCobranza) => void;
  // Oportunidades en curso sin contacto hace mas de DIAS_FRIA dias.
  frias?: OportunidadFria[];
  // Facturas vencidas de años que el filtro deja afuera, por año de emision.
  otrosAnios?: { anio: string; cantidad: number; montos: [Moneda, number][] }[];
  // Cambia el filtro de año del tablero para ir a verlas.
  alElegirAnio?: (anio: string) => void;
}) {
  const { vencidas, paraFacturar, enCurso, esperando, esperandoOC } = datos;
  const sinOC = new Set(esperandoOC);
  const alertasBroker = alertasDeBroker(proyectosBroker, hoy);
  const todoAlDia =
    vencidas.length === 0 &&
    paraFacturar.length === 0 &&
    alertasBroker.length === 0 &&
    frias.length === 0 &&
    otrosAnios.length === 0;

  return (
    <div className="card mb16">
      <div className="card-title">
        <span>Para hoy</span>
        {todoAlDia && <span className="text-muted">Todo al dia</span>}
      </div>

      {vencidas.length > 0 && (
        <>
          <button type="button" className="form-section titulo-tocable" onClick={() => alElegir("vencido")}>
            Vencidas · {vencidas.length}{" "}
            <span className="text-muted">
              · {montos(sumarPorMoneda(vencidas, (v) => netoDeFactura(v.factura), (v) => v.factura.moneda))}
            </span>
            <span className="ver-detalle">Ver en el tablero</span>
          </button>
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Factura</th>
                  <th>Cliente</th>
                  <th>Buque</th>
                  <th>Vencio</th>
                  <th>Atraso</th>
                  <th>Importe</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {vencidas.map(({ factura: f, atraso }) => (
                  <tr key={f.id}>
                    <td className="text-mono cel-nro">{f.nro_factura}</td>
                    <td className="cel-compania">{f.compania ?? "—"}</td>
                    <td className="text-muted">{f.buque ?? "—"}</td>
                    <td className="text-mono">{fechaLegible(f.vencimiento)}</td>
                    <td className="text-mono">
                      <strong style={{ color: "var(--danger)" }}>{dias(atraso)}</strong>
                    </td>
                    <td className="text-mono cel-valor">{plata(f.moneda, netoDeFactura(f))}</td>
                    <td style={{ textAlign: "right" }}>
                      <Link href={`/facturacion/${f.id}`} className="btn btn-ghost btn-sm">
                        Abrir
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {paraFacturar.length > 0 && (
        <>
          <button type="button" className="form-section titulo-tocable" onClick={() => alElegir("sin_facturar")}>
            Falta facturar · {paraFacturar.length}{" "}
            <span className="text-muted">
              ·{" "}
              {montos(
                sumarPorMoneda(paraFacturar, (p) => p.pendiente.pendiente, (p) => p.pendiente.salida.moneda)
              )}
            </span>
            <span className="ver-detalle">Ver en el tablero</span>
          </button>
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Nro</th>
                  <th>Salida</th>
                  <th>Buque</th>
                  <th>Termino</th>
                  <th>Falta facturar</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {paraFacturar.map(({ pendiente: p, desdeFin, consultar }) => (
                  <tr key={p.salida.id}>
                    <td className="text-mono cel-nro">{p.salida.nro_operacion ?? "-"}</td>
                    <td className="cel-compania">
                      {p.salida.nombre}
                      {sinOC.has(p.salida.id) && (
                        <span className="badge b-amber" style={{ marginLeft: 6 }}>
                          Esperando OC
                        </span>
                      )}
                    </td>
                    <td className="text-muted">{p.salida.buque ?? "—"}</td>
                    <td className="text-mono">
                      {fechaLegible(p.salida.fecha_fin)}
                      {desdeFin !== null && desdeFin > 0 && (
                        <span className="text-muted"> · hace {dias(desdeFin)}</span>
                      )}
                    </td>
                    <td className="text-mono cel-valor">
                      <strong>{plata(p.salida.moneda, p.pendiente)}</strong>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <Link
                        href={`/facturacion/nueva?proyecto=${p.salida.proyecto_id}&operacion=${p.salida.id}`}
                        className="btn btn-amarillo btn-sm"
                        title={
                          consultar
                            ? "Cumplidos los dias de espera: consultale al cliente si se puede facturar"
                            : undefined
                        }
                      >
                        {consultar ? "Consultar al cliente" : "Facturar"}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {alertasBroker.length > 0 && (
        <>
          <Link href="/broker" className="form-section titulo-tocable">
            Broker · falta facturar el proximo periodo · {alertasBroker.length}
            <span className="ver-detalle">Ir a Broker</span>
          </Link>
          <AlertasBroker proyectos={proyectosBroker} hoy={hoy} conBoton />
        </>
      )}

      {frias.length > 0 && (
        <>
          <Link href="/oportunidades" className="form-section titulo-tocable">
            Oportunidades sin contacto hace mas de {DIAS_FRIA} dias · {frias.length}
            <span className="ver-detalle">Ir a Oportunidades</span>
          </Link>
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Nro</th>
                  <th>Cliente</th>
                  <th>Ultimo contacto</th>
                  <th>Sin contacto</th>
                </tr>
              </thead>
              <tbody>
                {frias.map((o) => (
                  <tr key={o.id}>
                    <td className="text-mono cel-nro">{o.nro ?? "-"}</td>
                    <td className="cel-compania">{o.compania ?? "—"}</td>
                    <td className="text-mono">{fechaLegible(o.ultimoContacto)}</td>
                    <td className="text-mono">
                      <strong style={{ color: "var(--danger)" }}>{dias(o.dias)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {otrosAnios.length > 0 && (
        <p className="text-muted" style={{ fontSize: 13, margin: "12px 0 0" }}>
          Hay facturas vencidas de otros años que este filtro no muestra:{" "}
          {otrosAnios.map((o, i) => (
            <span key={o.anio}>
              {i > 0 && " · "}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => alElegirAnio?.(o.anio)}
                title={`Ver ${o.anio} en el tablero`}
              >
                {o.anio}
              </button>{" "}
              {o.cantidad} {o.cantidad === 1 ? "factura" : "facturas"} · {montos(o.montos)}
            </span>
          ))}
          .
        </p>
      )}

      {(enCurso.length > 0 || esperando > 0) && (
        <p className="text-muted" style={{ fontSize: 13, margin: "12px 0 0" }}>
          {enCurso.length > 0 && (
            <>
              En curso con plata sin facturar:{" "}
              {enCurso.map((p, i) => (
                <span key={p.salida.id}>
                  {i > 0 && " · "}
                  <Link href={`/proyectos/${p.salida.proyecto_id}/operaciones/${p.salida.id}`}>
                    {p.salida.nro_operacion ?? p.salida.nombre}
                  </Link>{" "}
                  {plata(p.salida.moneda, p.pendiente)}
                  {sinOC.has(p.salida.id) && " (esperando OC)"}
                </span>
              ))}
              .{" "}
            </>
          )}
          {esperando > 0 && (
            <>
              {esperando} {esperando === 1 ? "salida espera" : "salidas esperan"} los dias del cliente para
              poder facturarse.
            </>
          )}
        </p>
      )}
    </div>
  );
}
