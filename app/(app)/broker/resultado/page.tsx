import { Fragment } from "react";
import TabsBroker from "@/components/TabsBroker";
import { createClient } from "@/lib/supabase/server";
import { resultadoPorMes } from "@/lib/resultadoBroker";

const NOMBRE_MES = ["", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

const usd = (v: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD" }).format(v);
const dias = (v: number) =>
  new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

type Fila = { mes: string; dias: number; ingreso: number; mmg: number; hf: number; pl: number };

export default async function ResultadoBrokerPage() {
  const supabase = await createClient();

  const { data: parts } = await supabase.from("proyecto_participaciones").select("*");
  const ids = [...new Set((parts ?? []).map((p) => p.proyecto_id as string))];

  const { data: proys } = ids.length
    ? await supabase.from("proyectos").select("id, nro_proyecto, nombre, inicio_servicio").in("id", ids).order("nro_proyecto")
    : { data: [] };
  const { data: movs } = ids.length
    ? await supabase.from("broker_movimientos").select("proyecto_id, socio, tipo, importe").in("proyecto_id", ids)
    : { data: [] };
  const { data: facts } = ids.length
    ? await supabase.from("facturas").select("proyecto_id, importe, periodo_desde").in("proyecto_id", ids)
    : { data: [] };

  const bloques = (proys ?? []).map((p) => {
    const reparto = (parts ?? [])
      .filter((x) => x.proyecto_id === p.id)
      .map((x) => ({ socio: x.socio as string, usd_por_dia: Number(x.usd_por_dia) }));
    const fs = (facts ?? []).filter((f) => f.proyecto_id === p.id);
    const facturado = fs.reduce((a, f) => a + Number(f.importe), 0);
    const primera = fs.map((f) => f.periodo_desde as string | null).filter((x): x is string => !!x).sort()[0];
    const inicio = (p.inicio_servicio as string | null)?.slice(0, 16) ?? primera ?? null;
    const meses = inicio ? resultadoPorMes(inicio, facturado, reparto) : [];
    const filas: Fila[] = meses.map((m) => ({
      mes: m.mes,
      dias: m.dias,
      ingreso: m.ingreso,
      mmg: m.porSocio["MMG"] ?? 0,
      hf: m.porSocio["HF"] ?? 0,
      pl: m.porSocio["PL"] ?? 0,
    }));
    return { p, filas, facturado, inicio, sinInicio: !inicio };
  });

  // Lo que se le debe a cada socio: lo que le corresponde de lo facturado menos
  // lo que se le pago (pagos y pagos por cuenta; la factura del socio es
  // informativa y no mueve el saldo).
  const deudas: { socio: string; proyecto: string; devengado: number; pagado: number }[] = [];
  for (const b of bloques) {
    const reparto = (parts ?? []).filter((x) => x.proyecto_id === b.p.id && x.socio !== "PL");
    const total = (parts ?? [])
      .filter((x) => x.proyecto_id === b.p.id)
      .reduce((a, x) => a + Number(x.usd_por_dia), 0);
    for (const r of reparto) {
      const pagado = (movs ?? [])
        .filter((m) => m.proyecto_id === b.p.id && m.socio === r.socio && m.tipo !== "factura")
        .reduce((a, m) => a + Number(m.importe), 0);
      deudas.push({
        socio: r.socio as string,
        proyecto: b.p.nro_proyecto as string,
        devengado: total > 0 ? (b.facturado * Number(r.usd_por_dia)) / total : 0,
        pagado,
      });
    }
  }
  const socios = [...new Set(deudas.map((d) => d.socio))].sort();

  const suma = (fs: Fila[]) =>
    fs.reduce(
      (a, f) => ({ dias: a.dias + f.dias, ingreso: a.ingreso + f.ingreso, mmg: a.mmg + f.mmg, hf: a.hf + f.hf, pl: a.pl + f.pl }),
      { dias: 0, ingreso: 0, mmg: 0, hf: 0, pl: 0 }
    );

  // Consolidado: mismo mes de los dos buques sumado.
  const porMes = new Map<string, Fila>();
  for (const b of bloques)
    for (const f of b.filas) {
      const x = porMes.get(f.mes) ?? { mes: f.mes, dias: 0, ingreso: 0, mmg: 0, hf: 0, pl: 0 };
      x.dias += f.dias; x.ingreso += f.ingreso; x.mmg += f.mmg; x.hf += f.hf; x.pl += f.pl;
      porMes.set(f.mes, x);
    }
  const consolidado = [...porMes.values()].sort((a, b) => (a.mes < b.mes ? -1 : 1));

  const etiqueta = (m: string) => `${NOMBRE_MES[Number(m.slice(5))]} ${m.slice(0, 4)}`;

  const Tabla = ({ filas, titulo }: { filas: Fila[]; titulo: string }) => {
    const t = suma(filas);
    return (
      <div className="card">
        <div className="card-title">
          <span>{titulo}</span>
        </div>
        <div className="table-wrap">
          <table className="tabla-lista">
            <thead>
              <tr>
                <th>Mes</th>
                <th style={{ textAlign: "right" }}>Dias</th>
                <th style={{ textAlign: "right" }}>Ingreso</th>
                <th style={{ textAlign: "right" }}>Traspaso MMG</th>
                <th style={{ textAlign: "right" }}>Traspaso HF</th>
                <th style={{ textAlign: "right" }}>PL neto</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.mes}>
                  <td>{etiqueta(f.mes)}</td>
                  <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{dias(f.dias)}</td>
                  <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(f.ingreso)}</td>
                  <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(f.mmg)}</td>
                  <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(f.hf)}</td>
                  <td className="text-mono cel-valor" style={{ textAlign: "right" }}>
                    <strong>{usd(f.pl)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="fila-total">
                <td>Total</td>
                <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{dias(t.dias)}</td>
                <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(t.ingreso)}</td>
                <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(t.mmg)}</td>
                <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(t.hf)}</td>
                <td className="text-mono cel-valor" style={{ textAlign: "right" }}>{usd(t.pl)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div>
      <TabsBroker />
      <div className="info-box accent mb16">
        Resultado del broker en USD, devengado por dias de servicio. El servicio es continuo
        a la tarifa diaria que se le factura a FIT: los dias salen de lo facturado ÷ la tarifa
        por dia, y cada mes se queda con los que le tocan por calendario. El traspaso es lo
        que va a MMG y HF; lo que queda es de PL. El estado de cuenta de cada socio, en el
        Dashboard, cuenta lo devengado el dia que se emite cada factura: los meses pueden
        diferir, el total de cada socio es el mismo.
      </div>

      {bloques.length === 0 && (
        <div className="empty-state">Todavia no hay proyectos de broker con reparto cargado.</div>
      )}

      {deudas.length > 0 && (
        <div className="stats">
          {socios.map((so) => {
            const mias = deudas.filter((d) => d.socio === so);
            const dev = mias.reduce((a, d) => a + d.devengado, 0);
            const pag = mias.reduce((a, d) => a + d.pagado, 0);
            const pct = dev > 0 ? Math.min(100, (pag / dev) * 100) : 0;
            return (
              <div key={so} className="stat">
                <div className="stat-label">
                  {so === "MMG" ? "MMG · Mauricio Garrido" : so} · se le debe
                </div>
                <div className="stat-value">{usd(dev - pag)}</div>
                <div className="barra-pista" style={{ height: 10, margin: "10px 0 6px" }}>
                  <div className="barra-seg" style={{ width: `${pct}%`, minWidth: 0, background: "#0CA30C" }} />
                </div>
                <span className="hint">
                  Le corresponde {usd(dev)} · se le pago {usd(pag)} ({Math.round(pct)}%)
                </span>
                {mias.length > 1 && (
                  <div style={{ marginTop: 10, borderTop: "1px solid var(--border)", paddingTop: 8 }}>
                    {mias.map((d) => (
                      <div
                        key={d.proyecto}
                        style={{ display: "flex", justifyContent: "space-between", padding: "2px 0" }}
                      >
                        <span className="text-muted">{d.proyecto}</span>
                        <span className="text-mono">{usd(d.devengado - d.pagado)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {consolidado.length > 0 && <Tabla filas={consolidado} titulo="Total · todos los proyectos de broker" />}
      {bloques.map((b) => (
        <div key={b.p.id}>
          {b.sinInicio ? (
            <div className="info-box warn mb16">
              {b.p.nro_proyecto} no tiene facturas con periodo cargado: falta la fecha de inicio.
            </div>
          ) : (
            <Tabla
              filas={b.filas}
              titulo={`${b.p.nro_proyecto} · ${b.p.nombre} · servicio desde ${b.inicio!.slice(8, 10)}/${b.inicio!.slice(5, 7)}/${b.inicio!.slice(0, 4)}${b.inicio!.includes("T") ? " " + b.inicio!.slice(11) : ""}`}
            />
          )}
        </div>
      ))}
    </div>
  );
}
