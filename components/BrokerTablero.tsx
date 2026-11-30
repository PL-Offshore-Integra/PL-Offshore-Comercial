"use client";

import Link from "next/link";
import { useState } from "react";
import { BotonGuardar } from "@/components/BotonGuardar";
import { borrarMovimientoBroker, registrarPagoBroker } from "@/app/(app)/proyectos/broker-actions";
import { fechaLegible } from "@/lib/fechas";
import { periodosPorMes } from "@/lib/periodosBroker";

// El tablero del brokeraje. Todo en USD. Se filtra por proyecto y cada socio se
// abre para ver sus pagos: lo importante —lo facturado, lo cobrado, lo que se
// reparte, lo que se pago y lo que se debe— se lee sin entrar a ninguna parte.
export type DatosProyecto = {
  id: string;
  nro: string;
  nombre: string;
  hasta: string | null;
  facturado: number;
  cobrado: number;
  vencido: number;
  devengado: { PL: number; MMG: number; HF: number };
  // Que parte de cada factura es de cada socio.
  participacion: { MMG: number; HF: number };
  facturas: {
    id: string;
    nro: string | null;
    fecha: string;
    importe: number;
    desde: string | null;
    hasta: string | null;
  }[];
  pagado: { MMG: number; HF: number };
  meses: { mes: string; PL: number; MMG: number; HF: number }[];
  movimientos: {
    id: string;
    socio: "MMG" | "HF";
    tipo: string;
    fecha: string;
    importe: number;
    referencia: string | null;
  }[];
  abiertas: {
    id: string;
    nro: string | null;
    vencimiento: string | null;
    importe: number;
    vencida: boolean;
  }[];
};

const usd = (v: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD" }).format(v);
const usd0 = (v: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);

const MES = ["", "Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const COLOR = { PL: "#002247", MMG: "#FBBC05", HF: "#8A939C" } as const;
const TIPO: Record<string, string> = {
  pago: "Pago",
  pago_por_cuenta: "Pago por cuenta",
  factura: "Factura del socio",
};

// dd/mm de una fecha aaaa-mm-dd.
const corta = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`;

// Dias corridos de una fecha aaaa-mm-dd a otra, sin pasar por husos.
function diasEntre(desde: string, hasta: string): number {
  const [a, b] = [desde, hasta].map((f) => {
    const [y, m, d] = f.slice(0, 10).split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  });
  return Math.round((b - a) / 86_400_000);
}

export default function BrokerTablero({
  proyectos,
  hoy,
}: {
  proyectos: DatosProyecto[];
  hoy: string;
}) {
  const [elegido, setElegido] = useState<string>("todos");
  const [socioAbierto, setSocioAbierto] = useState<"MMG" | "HF" | null>(null);
  const [mesElegido, setMesElegido] = useState<string | null>(null);

  const ps = elegido === "todos" ? proyectos : proyectos.filter((p) => p.id === elegido);
  const suma = (f: (p: DatosProyecto) => number) => ps.reduce((a, p) => a + f(p), 0);

  const facturado = suma((p) => p.facturado);
  const cobrado = suma((p) => p.cobrado);
  const vencido = suma((p) => p.vencido);
  const dev = {
    PL: suma((p) => p.devengado.PL),
    MMG: suma((p) => p.devengado.MMG),
    HF: suma((p) => p.devengado.HF),
  };
  const pag = { MMG: suma((p) => p.pagado.MMG), HF: suma((p) => p.pagado.HF) };

  // Meses de los proyectos elegidos, juntos.
  const porMes = new Map<string, { PL: number; MMG: number; HF: number }>();
  for (const p of ps)
    for (const m of p.meses) {
      const x = porMes.get(m.mes) ?? { PL: 0, MMG: 0, HF: 0 };
      x.PL += m.PL;
      x.MMG += m.MMG;
      x.HF += m.HF;
      porMes.set(m.mes, x);
    }
  const meses = [...porMes.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  const maximo = Math.max(...meses.map(([, x]) => x.PL + x.MMG + x.HF), 1);

  const abiertas = ps
    .flatMap((p) => p.abiertas.map((f) => ({ ...f, proyecto: p.nro })))
    .sort((a, b) => String(a.vencimiento).localeCompare(String(b.vencimiento)));

  const totalReparto = dev.PL + dev.MMG + dev.HF || 1;

  return (
    <div>
      {/* El filtro: tocar un proyecto cambia todo lo de abajo. */}
      <div className="mb16" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button
          type="button"
          className={`btn btn-sm ${elegido === "todos" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setElegido("todos")}
        >
          Todos
        </button>
        {proyectos.map((p) => (
          <button
            key={p.id}
            type="button"
            className={`btn btn-sm ${elegido === p.id ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setElegido(p.id)}
          >
            {p.nro} · {p.nombre.replace("Broker FIT · ", "")}
          </button>
        ))}
      </div>

      {/* Lo que se facturo y se cobro. */}
      <div className="stats" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
        <div className="stat">
          <div className="stat-label">Facturado hasta</div>
          {ps.filter((p) => p.hasta).length === 0 ? (
            <div className="stat-value">—</div>
          ) : (
            ps
              .filter((p) => p.hasta)
              .map((p) => {
                const dias = diasEntre(p.hasta as string, hoy);
                return (
                  <div key={p.id} style={{ marginTop: ps.length > 1 ? 6 : 0 }}>
                    <div className={ps.length > 1 ? "cifra" : "stat-value"} style={ps.length > 1 ? { fontSize: 20, fontWeight: 600 } : undefined}>
                      {fechaLegible(p.hasta)}
                    </div>
                    <span className="hint">
                      {ps.length > 1 ? `${p.nro} · ` : ""}
                      {dias > 0 ? `${dias} ${dias === 1 ? "dia" : "dias"} sin facturar` : dias === 0 ? "al dia, hasta hoy" : `adelantado ${-dias} ${dias === -1 ? "dia" : "dias"}`}
                    </span>
                  </div>
                );
              })
          )}
        </div>
        <div className="stat">
          <div className="stat-label">Facturado a FIT</div>
          <div className="stat-value">{usd0(facturado)}</div>
          <span className="hint">
            {ps.length === 1 ? ps[0].nro : `${ps.length} proyectos`}
          </span>
        </div>
        <div className="stat">
          <div className="stat-label">Cobrado</div>
          <div className="stat-value">{usd0(cobrado)}</div>
          <span className="hint">{facturado > 0 ? Math.round((cobrado / facturado) * 100) : 0}% de lo facturado</span>
        </div>
        <div className="stat">
          <div className="stat-label">Por cobrar</div>
          <div className="stat-value">{usd0(facturado - cobrado)}</div>
          <span className="hint">{vencido > 0 ? `${usd0(vencido)} vencidos` : "nada vencido"}</span>
        </div>
      </div>

      {/* Como se reparte lo facturado. */}
      <div className="card">
        <div className="card-title">
          <span>Como se reparte lo facturado</span>
        </div>
        <div className="barra-pista" style={{ height: 34 }}>
          {(["PL", "MMG", "HF"] as const).map((k) =>
            dev[k] > 0 ? (
              <div
                key={k}
                className="barra-seg"
                style={{ width: `${(dev[k] / totalReparto) * 100}%`, background: COLOR[k] }}
                title={`${k}: ${usd(dev[k])}`}
              >
                <span
                  className="barra-etiqueta cifra"
                  style={{ color: k === "MMG" ? "#0B0B0B" : "#FFFFFF" }}
                >
                  {usd0(dev[k])}
                </span>
              </div>
            ) : null
          )}
        </div>
        <div className="hint" style={{ display: "flex", gap: 16, marginTop: 8 }}>
          {(["PL", "MMG", "HF"] as const).map((k) =>
            dev[k] > 0 ? (
              <span key={k}>
                <span
                  style={{ display: "inline-block", width: 10, height: 10, background: COLOR[k], marginRight: 4 }}
                />
                {k === "PL" ? "Se queda PL" : k}
              </span>
            ) : null
          )}
        </div>
      </div>

      {/* Los socios: cuanto les corresponde, cuanto se les pago, cuanto se les debe. */}
      <div className="stats">
        {(["MMG", "HF"] as const).map((so) => {
          if (dev[so] === 0 && pag[so] === 0) return null;
          const saldo = dev[so] - pag[so];
          const pct = dev[so] > 0 ? Math.min(100, (pag[so] / dev[so]) * 100) : 0;
          const abierto = socioAbierto === so;
          return (
            <button
              key={so}
              type="button"
              className="stat"
              style={{ textAlign: "left", cursor: "pointer", borderColor: abierto ? "var(--navy)" : undefined }}
              onClick={() => setSocioAbierto(abierto ? null : so)}
              aria-pressed={abierto}
            >
              <div className="stat-label">
                {so === "MMG" ? "MMG · Mauricio Garrido" : "HF"} · se le debe
              </div>
              <div className="stat-value">{usd0(saldo)}</div>
              <div className="barra-pista" style={{ height: 10, margin: "10px 0 6px" }}>
                <div className="barra-seg" style={{ width: `${pct}%`, minWidth: 0, background: "#0CA30C" }} />
              </div>
              <span className="hint">
                Corresponde {usd0(dev[so])} · pagado {usd0(pag[so])} ({Math.round(pct)}%)
              </span>
              <span className="hint">{abierto ? "Ocultar pagos" : "Ver pagos"}</span>
            </button>
          );
        })}
      </div>

      {socioAbierto && (
        <EstadoDeCuenta socio={socioAbierto} proyectos={ps} proyectoInicial={elegido} />
      )}

      {/* Mes a mes: tocar una barra la destaca. */}
      <div className="card">
        <div className="card-title">
          <span>Devengado por mes · dias de servicio</span>
          {mesElegido && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMesElegido(null)}>
              Quitar seleccion
            </button>
          )}
        </div>
        {meses.map(([mes, x]) => {
          const total = x.PL + x.MMG + x.HF;
          const atenuado = mesElegido !== null && mesElegido !== mes;
          return (
            <button
              key={mes}
              type="button"
              className="barra-fila"
              style={{
                display: "block",
                width: "100%",
                textAlign: "left",
                background: "none",
                border: 0,
                padding: 0,
                cursor: "pointer",
                opacity: atenuado ? 0.35 : 1,
              }}
              onClick={() => setMesElegido(mesElegido === mes ? null : mes)}
            >
              <div className="barra-cabeza">
                <span className="barra-nombre">
                  {MES[Number(mes.slice(5))]} {mes.slice(0, 4)}
                </span>
                <span className="barra-total">{usd0(total)}</span>
              </div>
              <div className="barra-pista" style={{ width: `${(total / maximo) * 100}%` }}>
                {(["PL", "MMG", "HF"] as const).map((k) =>
                  x[k] > 0 ? (
                    <div
                      key={k}
                      className="barra-seg"
                      style={{ width: `${(x[k] / total) * 100}%`, background: COLOR[k] }}
                      title={`${k}: ${usd(x[k])}`}
                    />
                  ) : null
                )}
              </div>
              {mesElegido === mes && (
                <div className="hint" style={{ marginTop: 6 }}>
                  PL {usd(x.PL)} · MMG {usd(x.MMG)} · HF {usd(x.HF)}
                </div>
              )}
            </button>
          );
        })}
        <span className="hint">
          Todas las barras estan en la misma escala. Toca un mes para ver su detalle. Los meses
          se reparten por dias de servicio, no por la fecha de emision de cada factura: por eso
          pueden no coincidir con el estado de cuenta de cada socio, aunque el total es el mismo.
        </span>
      </div>

      {/* Que periodos estan facturados, mes a mes, y si quedo algun dia sin facturar. */}
      <div className="card">
        <div className="card-title">
          <span>Periodos facturados por mes</span>
        </div>
        {ps.map((p) => {
          const filas = periodosPorMes(
            p.facturas.map((f) => ({ nro: f.nro, desde: f.desde ?? "", hasta: f.hasta ?? "" }))
          );
          const sinPeriodo = p.facturas.filter((f) => !f.desde || !f.hasta).length;
          const faltaHoy = p.hasta ? diasEntre(p.hasta, hoy) : 0;
          const hayFaltantes = filas.some((x) => x.faltan.length > 0);
          return (
            <div key={p.id} style={{ marginBottom: 16 }}>
              {ps.length > 1 && (
                <div className="cifra" style={{ fontWeight: 600, margin: "4px 0 8px" }}>
                  {p.nro} · {p.nombre.replace("Broker FIT · ", "")}
                </div>
              )}
              <div className="table-wrap">
                <table className="tabla-lista">
                  <thead>
                    <tr>
                      <th>Mes</th>
                      <th>Periodos facturados</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filas.map((x) => (
                      <tr key={x.mes}>
                        <td className="text-mono">
                          {MES[Number(x.mes.slice(5))]} {x.mes.slice(0, 4)}
                        </td>
                        <td className="text-mono">
                          {x.tramos.map((t, i) => (
                            <div key={i}>
                              {corta(t.desde)} → {corta(t.hasta)}{" "}
                              <span className="text-muted">{t.nro ? `E-${Number(t.nro.split("-").pop())}` : "sin nro"}</span>
                            </div>
                          ))}
                        </td>
                        <td>
                          {x.faltan.length === 0 ? (
                            <span className="badge b-gray">Completo</span>
                          ) : (
                            <span className="badge b-red">
                              Falta {x.faltan.map((g) => `${corta(g.desde)} al ${corta(g.hasta)}`).join(" y ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="hint" style={{ marginTop: 6 }}>
                {filas.length === 0
                  ? "Ninguna factura tiene periodo cargado."
                  : hayFaltantes
                    ? "Hay dias sin facturar entre el primer y el ultimo periodo."
                    : "Sin huecos: no quedo ningun dia sin facturar entre el primer y el ultimo periodo."}
                {faltaHoy > 0 && ` Desde el ${fechaLegible(p.hasta)} hasta hoy van ${faltaHoy} ${faltaHoy === 1 ? "dia" : "dias"} sin facturar.`}
                {sinPeriodo > 0 && ` ${sinPeriodo} ${sinPeriodo === 1 ? "factura no tiene" : "facturas no tienen"} periodo cargado.`}
              </div>
            </div>
          );
        })}
      </div>

      {abiertas.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>Facturas sin cobrar ({abiertas.length})</span>
          </div>
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Factura</th>
                  <th>Proyecto</th>
                  <th>Vencimiento</th>
                  <th style={{ textAlign: "right" }}>Importe</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {abiertas.map((f) => (
                  <tr key={f.id}>
                    <td className="text-mono cel-nro">
                      <Link href={`/facturacion/${f.id}`}>{f.nro ?? "sin nro"}</Link>
                    </td>
                    <td className="text-mono">{f.proyecto}</td>
                    <td className="text-mono">{fechaLegible(f.vencimiento)}</td>
                    <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(f.importe)}</td>
                    <td>
                      <span className={`badge ${f.vencida ? "b-red" : "b-gray"}`}>
                        {f.vencida ? "Vencida" : "En plazo"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

type Linea = {
  clave: string;
  fecha: string;
  concepto: string;
  devengado: number;
  pagado: number;
  // Solo en los pagos: de donde se borran.
  pago?: { proyectoId: string; id: string };
};

// El estado de cuenta de un socio: lo que se le fue devengando con cada factura
// a FIT contra lo que se le pago, en orden de fecha y con el saldo corrido. La
// factura del socio no entra: es informativa y no mueve el saldo.
function EstadoDeCuenta({
  socio,
  proyectos,
  proyectoInicial,
}: {
  socio: "MMG" | "HF";
  proyectos: DatosProyecto[];
  proyectoInicial: string;
}) {
  const [formAbierto, setFormAbierto] = useState(false);
  const [proyectoSel, setProyectoSel] = useState(proyectoInicial);
  const [fechaPago, setFechaPago] = useState("");
  const [importePago, setImportePago] = useState("");

  const lineas: Linea[] = [];
  for (const p of proyectos) {
    for (const f of p.facturas) {
      const d = f.importe * p.participacion[socio];
      if (d <= 0) continue;
      lineas.push({
        clave: "f" + f.id,
        fecha: f.fecha,
        concepto: "Factura " + (f.nro ?? "sin nro") + " · " + p.nro,
        devengado: d,
        pagado: 0,
      });
    }
    for (const m of p.movimientos) {
      if (m.socio !== socio || m.tipo === "factura") continue;
      lineas.push({
        clave: "m" + m.id,
        fecha: m.fecha,
        concepto: (TIPO[m.tipo] ?? m.tipo) + (m.referencia ? " · " + m.referencia : "") + " · " + p.nro,
        devengado: 0,
        pagado: m.importe,
        pago: { proyectoId: p.id, id: m.id },
      });
    }
  }
  // Por fecha; el mismo dia, primero lo devengado.
  lineas.sort((a, b) => (a.fecha === b.fecha ? b.devengado - a.devengado : a.fecha < b.fecha ? -1 : 1));
  let saldo = 0;
  const conSaldo = lineas.map((l) => {
    saldo += l.devengado - l.pagado;
    return { ...l, saldo };
  });
  const totalDev = lineas.reduce((a, l) => a + l.devengado, 0);
  const totalPag = lineas.reduce((a, l) => a + l.pagado, 0);

  const aplicables = proyectos.filter((p) => p.participacion[socio] > 0);

  // Avisos antes de guardar: no bloquean el importe (un adelanto es legitimo),
  // pero se ven. La fecha futura si la rechaza tambien el servidor.
  const elegidoId = aplicables.find((p) => p.id === proyectoSel)?.id ?? aplicables[0]?.id;
  const delProyecto = aplicables.find((p) => p.id === elegidoId);
  const saldoProyecto = delProyecto
    ? delProyecto.facturas.reduce((a, x) => a + x.importe, 0) * delProyecto.participacion[socio] -
      delProyecto.movimientos
        .filter((m) => m.socio === socio && m.tipo !== "factura")
        .reduce((a, m) => a + m.importe, 0)
    : 0;
  const importeNum = Number(importePago.replace(/\./g, "").replace(",", ".")) || Number(importePago) || 0;
  const hoyISO = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
  const esFutura = fechaPago !== "" && fechaPago > hoyISO;
  const superaSaldo = importeNum > 0 && importeNum > saldoProyecto + 0.005;

  return (
    <div className="card">
      <div className="card-title">
        <span>Estado de cuenta · {socio}</span>
        <button type="button" className="btn btn-amarillo btn-sm" onClick={() => setFormAbierto(!formAbierto)}>
          {formAbierto ? "Cancelar" : "Registrar pago"}
        </button>
      </div>

      {formAbierto && (
        <form action={registrarPagoBroker} className="form-grid mb16">
          <input type="hidden" name="socio" value={socio} />
          <label>
            Proyecto
            <select
              name="proyecto_id"
              value={elegidoId}
              onChange={(e) => setProyectoSel(e.target.value)}
            >
              {aplicables.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nro} · {p.nombre.replace("Broker FIT · ", "")}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tipo
            <select name="tipo" defaultValue="pago">
              <option value="pago">Pago</option>
              <option value="pago_por_cuenta">Pago por cuenta</option>
            </select>
          </label>
          <label>
            Fecha
            <input type="date" name="fecha" required value={fechaPago} max={hoyISO} onChange={(e) => setFechaPago(e.target.value)} />
          </label>
          <label>
            Importe USD
            <input name="importe" inputMode="decimal" required value={importePago} onChange={(e) => setImportePago(e.target.value)} />
          </label>
          <label>
            Referencia
            <input name="referencia" placeholder="Houston-A, transferencia..." />
          </label>
          <div className="hint" style={{ gridColumn: "1 / -1" }}>
            Saldo de {delProyecto?.nro ?? ""} antes de este pago: <strong>{usd(saldoProyecto)}</strong>
            {superaSaldo && (
              <span style={{ color: "var(--warn)" }}>
                {" "}
                · Ojo: este pago supera lo que se le debe en este proyecto
              </span>
            )}
            {esFutura && (
              <span style={{ color: "var(--danger)" }}> · La fecha es posterior a hoy</span>
            )}
          </div>
          <BotonGuardar className="btn btn-amarillo btn-sm">Guardar pago</BotonGuardar>
        </form>
      )}

      <div className="table-wrap">
        <table className="tabla-lista">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Concepto</th>
              <th style={{ textAlign: "right" }}>Devengado</th>
              <th style={{ textAlign: "right" }}>Pagado</th>
              <th style={{ textAlign: "right" }}>Saldo</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {conSaldo.map((l) => (
              <tr key={l.clave}>
                <td className="text-mono">{fechaLegible(l.fecha)}</td>
                <td>{l.concepto}</td>
                <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{l.devengado > 0 ? usd(l.devengado) : ""}</td>
                <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{l.pagado > 0 ? usd(l.pagado) : ""}</td>
                <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(l.saldo)}</td>
                <td style={{ textAlign: "right" }}>
                  {l.pago && (
                    <form
                      action={borrarMovimientoBroker.bind(null, l.pago.proyectoId, l.pago.id)}
                      onSubmit={(e) => {
                        if (!window.confirm("Quitar este pago de " + usd(l.pagado) + "? El saldo del socio vuelve a subir.")) {
                          e.preventDefault();
                        }
                      }}
                    >
                      <button type="submit" className="btn btn-sm">
                        Quitar
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="fila-total">
              <td>Total</td>
              <td />
              <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(totalDev)}</td>
              <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(totalPag)}</td>
              <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                <strong>{usd(totalDev - totalPag)}</strong>
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <span className="hint">
        Devengado: lo que le corresponde de cada factura a FIT, en su fecha de emision. Pagado: lo que
        se le transfirio, incluidos los pagos por cuenta. El saldo es lo que se le debe.
      </span>
      <span className="hint" style={{ display: "block", marginTop: 4 }}>
        Ojo: aca el devengado se cuenta el dia que se emite cada factura, porque es lo que
        permite cuadrar contra los pagos. La pestana Resultado lo reparte por dias de servicio,
        asi que sus meses no coinciden con estas fechas; los totales si.
      </span>
    </div>
  );
}
