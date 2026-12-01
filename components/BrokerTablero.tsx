"use client";

import Link from "next/link";
import { useState } from "react";
import { BotonGuardar } from "@/components/BotonGuardar";
import { borrarMovimientoBroker, registrarPagoBroker } from "@/app/(app)/proyectos/broker-actions";
import { fechaLegible } from "@/lib/fechas";
import AlertasBroker from "@/components/AlertasBroker";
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
  // USD por dia que se le factura a FIT (la suma del reparto).
  tarifa: number;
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
    cobro: string | null;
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
    fecha: string;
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
  // Lo que se toco en cada bloque: el detalle se muestra pegado a ese bloque.
  const [ritmoAbierto, setRitmoAbierto] = useState<"facturando" | "pl" | null>(null);
  const [cifraAbierta, setCifraAbierta] = useState<"facturado" | "cobrado" | "porcobrar" | null>(null);
  const [repartoSel, setRepartoSel] = useState<"PL" | "MMG" | "HF" | null>(null);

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
  // Lo facturado de cada mes, por proyecto: los periodos de las facturas, unidos,
  // y los dias que ninguna factura cubre.
  const facturadoPorMes = new Map<string, { nro: string; cubierto: { desde: string; hasta: string }[]; faltan: { desde: string; hasta: string }[] }[]>();
  for (const p of ps) {
    const filas = periodosPorMes(
      p.facturas.map((f) => ({ nro: f.nro, desde: f.desde ?? "", hasta: f.hasta ?? "" }))
    );
    for (const x of filas) {
      const lista = facturadoPorMes.get(x.mes) ?? [];
      lista.push({ nro: p.nro.replace("-2026", ""), cubierto: x.cubierto, faltan: x.faltan });
      facturadoPorMes.set(x.mes, lista);
    }
  }

  // Una barra por proyecto y mes, todas en la misma escala.
  const maximo = Math.max(...ps.flatMap((p) => p.meses.map((m) => m.PL + m.MMG + m.HF)), 1);

  const abiertas = ps
    .flatMap((p) => p.abiertas.map((f) => ({ ...f, proyecto: p.nro })))
    .sort((a, b) => String(a.vencimiento).localeCompare(String(b.vencimiento)));

  // Cuanto tarda FIT en pagar: dias de la emision de cada factura a su cobro.
  // FIT le paga a PL recien cuando T&T Salvage le paga a FIT, asi que el plazo
  // no lo fija el vencimiento sino ese circuito.
  const demoras = ps
    .flatMap((p) => p.facturas.map((f) => ({ nro: f.nro, dias: f.cobro ? diasEntre(f.fecha, f.cobro) : null })))
    .filter((d): d is { nro: string | null; dias: number } => d.dias !== null);
  const promedio = demoras.length ? demoras.reduce((a, d) => a + d.dias, 0) / demoras.length : null;
  const masRapida = demoras.length ? demoras.reduce((a, d) => (d.dias < a.dias ? d : a)) : null;
  const masLenta = demoras.length ? demoras.reduce((a, d) => (d.dias > a.dias ? d : a)) : null;
  const nroCorto = (n: string | null) => (n ? `E-${Number(n.split("-").pop())}` : "sin nro");
  const diasTxt = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

  const totalReparto = dev.PL + dev.MMG + dev.HF || 1;

  // El ritmo: promedio de los ultimos tres meses COMPLETOS (el mes en curso no
  // cuenta, porque todavia no corrio entero). Sale de lo devengado por mes, el
  // mismo que muestra la tabla de abajo.
  const mesActual = hoy.slice(0, 7);
  const recientes = meses.filter(([mes]) => mes < mesActual).slice(-3);
  const promedioMes = (f: (x: { PL: number; MMG: number; HF: number }) => number) =>
    recientes.length ? recientes.reduce((a, [, x]) => a + f(x), 0) / recientes.length : null;
  const ritmoFacturado = promedioMes((x) => x.PL + x.MMG + x.HF);
  const ritmoPL = promedioMes((x) => x.PL);
  const nombreMes = (mes: string) => MES[Number(mes.slice(5))];
  const periodoRitmo =
    recientes.length > 0
      ? `promedio de ${recientes.map(([m]) => nombreMes(m)).join(", ")}`
      : "todavia no hay un mes completo";

  // Detalle de lo que se toca. Las facturas salen de los mismos proyectos elegidos.
  const facturasDe = (sel: (f: DatosProyecto["facturas"][number]) => boolean) =>
    ps
      .flatMap((p) => p.facturas.filter(sel).map((f) => ({ ...f, proyecto: p.nro })))
      .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
  const listaCifra =
    cifraAbierta === "facturado"
      ? facturasDe(() => true)
      : cifraAbierta === "cobrado"
        ? facturasDe((f) => !!f.cobro)
        : cifraAbierta === "porcobrar"
          ? facturasDe((f) => !f.cobro)
          : [];
  const tituloCifra = { facturado: "Facturas emitidas", cobrado: "Facturas cobradas", porcobrar: "Facturas sin cobrar" };
  const totalCifra = listaCifra.reduce((a, f) => a + f.importe, 0);
  const tarjeta = (activa: boolean) => ({
    textAlign: "left" as const,
    cursor: "pointer",
    borderColor: activa ? "var(--navy)" : undefined,
  });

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

      {/* Alertas: el broker se factura por adelantado, asi que lo facturado tiene que
          cubrir hasta hoy y unos dias mas. */}
      <AlertasBroker
        proyectos={ps.map((p) => ({ id: p.id, nro: p.nro, nombre: p.nombre, hasta: p.hasta, tarifa: p.tarifa }))}
        hoy={hoy}
        conBoton
      />

      {/* Lo primero: cuanto viene facturando PL por mes y cuanto de eso se queda. */}
      <div className="stats" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <button
          type="button"
          className="stat"
          style={tarjeta(ritmoAbierto === "facturando")}
          onClick={() => setRitmoAbierto(ritmoAbierto === "facturando" ? null : "facturando")}
          aria-pressed={ritmoAbierto === "facturando"}
        >
          <div className="stat-label">PL viene facturando</div>
          <div className="stat-value">{ritmoFacturado === null ? "—" : `${usd0(ritmoFacturado)} / mes`}</div>
          <span className="hint">{periodoRitmo}</span>
          <span className="hint">Acumulado: {usd0(facturado)}</span>
          <span className="hint">{ritmoAbierto === "facturando" ? "Ocultar detalle" : "Ver de donde sale"}</span>
        </button>
        <button
          type="button"
          className="stat"
          style={tarjeta(ritmoAbierto === "pl")}
          onClick={() => setRitmoAbierto(ritmoAbierto === "pl" ? null : "pl")}
          aria-pressed={ritmoAbierto === "pl"}
        >
          <div className="stat-label">Se queda PL</div>
          <div className="stat-value">{ritmoPL === null ? "—" : `${usd0(ritmoPL)} / mes`}</div>
          <span className="hint">
            {ritmoFacturado && ritmoPL !== null
              ? `${Math.round((ritmoPL / ritmoFacturado) * 100)}% de lo facturado`
              : periodoRitmo}
          </span>
          <span className="hint">
            Acumulado: {usd0(dev.PL)} ({Math.round((dev.PL / totalReparto) * 100)}%)
          </span>
          <span className="hint">{ritmoAbierto === "pl" ? "Ocultar detalle" : "Ver de donde sale"}</span>
        </button>
      </div>

      {ritmoAbierto && (
        <div className="card">
          <div className="card-title">
            <span>
              {ritmoAbierto === "pl" ? "Lo que se queda PL" : "Lo que se facturo"} · {periodoRitmo}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRitmoAbierto(null)}>
              Cerrar
            </button>
          </div>
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Mes</th>
                  <th>Proyecto</th>
                  <th style={{ textAlign: "right" }}>{ritmoAbierto === "pl" ? "Se queda PL" : "Devengado del mes"}</th>
                </tr>
              </thead>
              <tbody>
                {recientes.flatMap(([mes]) =>
                  ps.flatMap((p) => {
                    const m = p.meses.find((y) => y.mes === mes);
                    if (!m) return [];
                    const v = ritmoAbierto === "pl" ? m.PL : m.PL + m.MMG + m.HF;
                    return [
                      <tr key={mes + p.id}>
                        <td>{nombreMes(mes)} {mes.slice(0, 4)}</td>
                        <td>{p.nro} · {p.nombre.replace("Broker FIT · ", "")}</td>
                        <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(v)}</td>
                      </tr>,
                    ];
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="fila-total">
                  <td>Promedio mensual</td>
                  <td />
                  <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                    <strong>{usd((ritmoAbierto === "pl" ? ritmoPL : ritmoFacturado) ?? 0)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <span className="hint">
            Es la suma de los tres meses completos dividida por {recientes.length || 1}. Los meses se
            reparten por dias de servicio (igual que la tabla de abajo); el mes en curso no cuenta.
          </span>
        </div>
      )}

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
        <button
          type="button"
          className="stat"
          style={tarjeta(cifraAbierta === "facturado")}
          onClick={() => setCifraAbierta(cifraAbierta === "facturado" ? null : "facturado")}
          aria-pressed={cifraAbierta === "facturado"}
        >
          <div className="stat-label">Facturado</div>
          <div className="stat-value">{usd0(facturado)}</div>
          <span className="hint">
            {ps.length === 1 ? ps[0].nro : `${ps.length} proyectos`}
          </span>
          <span className="hint">{cifraAbierta === "facturado" ? "Ocultar facturas" : "Ver facturas"}</span>
        </button>
        <button
          type="button"
          className="stat"
          style={tarjeta(cifraAbierta === "cobrado")}
          onClick={() => setCifraAbierta(cifraAbierta === "cobrado" ? null : "cobrado")}
          aria-pressed={cifraAbierta === "cobrado"}
        >
          <div className="stat-label">Cobrado</div>
          <div className="stat-value">{usd0(cobrado)}</div>
          <span className="hint">{facturado > 0 ? Math.round((cobrado / facturado) * 100) : 0}% de lo facturado</span>
          <span className="hint">{cifraAbierta === "cobrado" ? "Ocultar facturas" : "Ver facturas"}</span>
        </button>
        <button
          type="button"
          className="stat"
          style={tarjeta(cifraAbierta === "porcobrar")}
          onClick={() => setCifraAbierta(cifraAbierta === "porcobrar" ? null : "porcobrar")}
          aria-pressed={cifraAbierta === "porcobrar"}
        >
          <div className="stat-label">Por cobrar</div>
          <div className="stat-value">{usd0(facturado - cobrado)}</div>
          <span className="hint">{vencido > 0 ? `${usd0(vencido)} vencidos` : "nada vencido"}</span>
          <span className="hint">{cifraAbierta === "porcobrar" ? "Ocultar facturas" : "Ver facturas"}</span>
        </button>
      </div>

      {cifraAbierta && (
        <div className="card">
          <div className="card-title">
            <span>{tituloCifra[cifraAbierta]} ({listaCifra.length})</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCifraAbierta(null)}>
              Cerrar
            </button>
          </div>
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Factura</th>
                  <th>Proyecto</th>
                  <th>Emision</th>
                  <th>Cobro</th>
                  <th style={{ textAlign: "right" }}>Importe</th>
                </tr>
              </thead>
              <tbody>
                {listaCifra.map((f) => (
                  <tr key={f.id}>
                    <td className="text-mono cel-nro">
                      <Link href={`/facturacion/${f.id}`}>{f.nro ?? "sin nro"}</Link>
                    </td>
                    <td className="text-mono">{f.proyecto}</td>
                    <td className="text-mono">{fechaLegible(f.fecha)}</td>
                    <td className="text-mono">{f.cobro ? fechaLegible(f.cobro) : "—"}</td>
                    <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(f.importe)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="fila-total">
                  <td>Total</td>
                  <td />
                  <td />
                  <td />
                  <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                    <strong>{usd(totalCifra)}</strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Como se reparte lo facturado. */}
      <div className="card">
        <div className="card-title">
          <span>Como se reparte lo facturado</span>
          {repartoSel && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRepartoSel(null)}>
              Quitar seleccion
            </button>
          )}
        </div>
        <div className="barra-pista" style={{ height: 34 }}>
          {(["PL", "MMG", "HF"] as const).map((k) =>
            dev[k] > 0 ? (
              <div
                key={k}
                className="barra-seg"
                role="button"
                tabIndex={0}
                aria-pressed={repartoSel === k}
                onClick={() => setRepartoSel(repartoSel === k ? null : k)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setRepartoSel(repartoSel === k ? null : k);
                  }
                }}
                style={{
                  width: `${(dev[k] / totalReparto) * 100}%`,
                  background: COLOR[k],
                  cursor: "pointer",
                  opacity: repartoSel && repartoSel !== k ? 0.35 : 1,
                }}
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
              <span
                key={k}
                style={{ cursor: "pointer", opacity: repartoSel && repartoSel !== k ? 0.5 : 1 }}
                onClick={() => setRepartoSel(repartoSel === k ? null : k)}
              >
                <span
                  style={{ display: "inline-block", width: 10, height: 10, background: COLOR[k], marginRight: 4 }}
                />
                {k === "PL" ? "Se queda PL" : k}
              </span>
            ) : null
          )}
        </div>
        {repartoSel && (
          <div className="table-wrap" style={{ marginTop: 12 }}>
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Proyecto</th>
                  <th style={{ textAlign: "right" }}>
                    {repartoSel === "PL" ? "Se queda PL" : repartoSel}
                  </th>
                  <th style={{ textAlign: "right" }}>% de lo facturado</th>
                </tr>
              </thead>
              <tbody>
                {ps
                  .filter((p) => p.devengado[repartoSel] > 0)
                  .map((p) => {
                    const tot = p.devengado.PL + p.devengado.MMG + p.devengado.HF || 1;
                    return (
                      <tr key={p.id}>
                        <td>{p.nro} · {p.nombre.replace("Broker FIT · ", "")}</td>
                        <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(p.devengado[repartoSel])}</td>
                        <td className="text-mono" style={{ textAlign: "right" }}>
                          {Math.round((p.devengado[repartoSel] / tot) * 100)}%
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
              <tfoot>
                <tr className="fila-total">
                  <td>Total</td>
                  <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                    <strong>{usd(dev[repartoSel])}</strong>
                  </td>
                  <td className="text-mono" style={{ textAlign: "right" }}>
                    {Math.round((dev[repartoSel] / totalReparto) * 100)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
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
          const totalMes = x.PL + x.MMG + x.HF;
          const atenuado = mesElegido !== null && mesElegido !== mes;
          const filas = ps
            .map((p) => ({ p, m: p.meses.find((y) => y.mes === mes) }))
            .filter((r): r is { p: DatosProyecto; m: DatosProyecto["meses"][number] } => !!r.m);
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
                <span className="barra-total">{usd0(totalMes)}</span>
              </div>
              {filas.map(({ p, m }) => {
                const total = m.PL + m.MMG + m.HF;
                const corto = p.nro.replace("-2026", "");
                const fact = (facturadoPorMes.get(mes) ?? []).find((f) => f.nro === corto);
                return (
                  <div key={p.id} style={{ marginTop: 6 }}>
                    {ps.length > 1 && (
                      <div className="hint" style={{ display: "flex", justifyContent: "space-between" }}>
                        <span>{corto} · {p.nombre.replace("Broker FIT · ", "")}</span>
                        <span className="text-mono">{usd0(total)}</span>
                      </div>
                    )}
                    <div className="barra-pista" style={{ width: `${(total / maximo) * 100}%` }}>
                      {(["PL", "MMG", "HF"] as const).map((k) =>
                        m[k] > 0 ? (
                          <div
                            key={k}
                            className="barra-seg"
                            style={{ width: `${(m[k] / total) * 100}%`, background: COLOR[k] }}
                            title={`${k}: ${usd(m[k])}`}
                          />
                        ) : null
                      )}
                    </div>
                    <div className="hint" style={{ marginTop: 3 }}>
                      {!fact ? (
                        <span>Sin facturar</span>
                      ) : (
                        <span>
                          Facturado {fact.cubierto.map((c) => `${corta(c.desde)} → ${corta(c.hasta)}`).join(" y ")}
                          {fact.faltan.length > 0 && (
                            <strong style={{ color: "var(--danger)" }}>
                              {" "}· falta {fact.faltan.map((g) => `${corta(g.desde)} al ${corta(g.hasta)}`).join(" y ")}
                            </strong>
                          )}
                        </span>
                      )}
                    </div>
                    {mesElegido === mes && (
                      <div className="hint" style={{ marginTop: 3 }}>
                        PL {usd(m.PL)} · MMG {usd(m.MMG)} · HF {usd(m.HF)}
                      </div>
                    )}
                  </div>
                );
              })}
            </button>
          );
        })}
        <span className="hint">
          Una barra por buque, todas en la misma escala. Toca un mes para ver su detalle. Los meses
          se reparten por dias de servicio, no por la fecha de emision de cada factura: por eso
          pueden no coincidir con el estado de cuenta de cada socio, aunque el total es el mismo.
        </span>
      </div>

      {/* Cuanto tarda FIT en pagar, y cuanto lleva esperando cada factura abierta. */}
      {demoras.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>Demora de cobro · dias desde la emision</span>
          </div>
          <div className="stats" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", marginBottom: 8 }}>
            <div className="stat">
              <div className="stat-label">Demora promedio</div>
              <div className="stat-value">{diasTxt(Math.round(promedio ?? 0))}</div>
              <span className="hint">{demoras.length} facturas cobradas</span>
            </div>
            <div className="stat">
              <div className="stat-label">La mas rapida</div>
              <div className="stat-value">{diasTxt(masRapida?.dias ?? 0)}</div>
              <span className="hint">{nroCorto(masRapida?.nro ?? null)}</span>
            </div>
            <div className="stat">
              <div className="stat-label">La mas lenta</div>
              <div className="stat-value">{diasTxt(masLenta?.dias ?? 0)}</div>
              <span className="hint">{nroCorto(masLenta?.nro ?? null)}</span>
            </div>
          </div>
          <span className="hint">
            FIT le paga a PL recien cuando T&T Salvage le paga a FIT, por eso el plazo no
            sigue el vencimiento de la factura. Se cuenta desde la fecha de emision hasta la fecha de cobro cargada.
          </span>
        </div>
      )}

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
                  <th>Esperando</th>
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
                    <td className="text-mono">
                      {diasTxt(diasEntre(f.fecha, hoy))}
                      {promedio !== null && diasEntre(f.fecha, hoy) > promedio && (
                        <span className="hint"> · mas que el promedio</span>
                      )}
                    </td>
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
