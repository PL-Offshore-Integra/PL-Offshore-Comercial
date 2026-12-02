import { BotonGuardar } from "@/components/BotonGuardar";
import { borrarPeriodo, crearPeriodo } from "@/app/(app)/proyectos/actions";
import { diasLegibles, fechaHoraLegible, fechaLegible } from "@/lib/fechas";
import { resumirContrato } from "@/lib/periodos";
import type { ProyectoPeriodo } from "@/lib/types";

function plata(valor: number, moneda: string) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: moneda === "ARS" ? "ARS" : "USD",
  }).format(valor);
}

const pct = (n: number) =>
  new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(n) + "%";

// El contrato original y lo que se fue extendiendo: cuanto fue el original,
// cuanto las adendas, y cuanto hay acordado en total. Cada periodo se valua con
// sus propias fechas y su tarifa diaria (0043).
export default function ContratoYAdendas({
  proyectoId,
  periodos,
  moneda,
  facturado,
  abrirAlta = false,
}: {
  abrirAlta?: boolean;
  proyectoId: string;
  periodos: ProyectoPeriodo[];
  moneda: string;
  facturado: number;
}) {
  const r = resumirContrato(periodos);
  const agregar = crearPeriodo.bind(null, proyectoId);
  const hayOriginal = periodos.length > 0;
  const total = r.total.monto;
  const anchoOriginal = r.original && total > 0 ? (r.original.monto / total) * 100 : 0;

  return (
    <div className="card" id="contrato-y-adendas">
      <div className="card-title">
        <span>
          Contrato y adendas
          {periodos.length > 0 && (
            <span className="text-muted">
              {" "}
              · {r.periodos.filter((p) => p.tipo === "adenda").length} adenda(s)
            </span>
          )}
        </span>
      </div>

      {periodos.length === 0 ? (
        <div className="empty-state mb16">
          Todavia no se cargo el contrato. El primer periodo es el contrato original; los
          siguientes son sus adendas.
        </div>
      ) : (
        <>
          <div className="stats mb16">
            <div className="stat">
              <div className="stat-label">Contrato original</div>
              <div className="stat-value cifra">
                {r.original ? plata(r.original.monto, moneda) : "—"}
              </div>
              <div className="text-muted">
                {r.original ? `${diasLegibles(r.original.dias)} dias` : ""}
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Extendido por adendas</div>
              <div className="stat-value cifra">{plata(r.extension.monto, moneda)}</div>
              <div className="text-muted">
                {diasLegibles(r.extension.dias)} dias
                {r.crecimiento !== null && ` · ${pct(r.crecimiento)} sobre el original`}
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Total acordado</div>
              <div className="stat-value cifra">{plata(total, moneda)}</div>
              <div className="text-muted">{diasLegibles(r.total.dias)} dias</div>
            </div>
            <div className="stat">
              <div className="stat-label">Facturado del proyecto</div>
              <div className="stat-value cifra">{plata(facturado, moneda)}</div>
              <div className="text-muted">incluye extras y gastos refacturados</div>
            </div>
          </div>

          {/* Cuanto del total es original y cuanto extension, de un vistazo. */}
          {r.original && total > 0 && (
            <div
              className="mb16"
              style={{ display: "flex", height: 10, borderRadius: 5, overflow: "hidden" }}
              title={`Original ${pct(anchoOriginal)} · Adendas ${pct(100 - anchoOriginal)}`}
            >
              <div style={{ width: `${anchoOriginal}%`, background: "var(--blue, #2b6cb0)" }} />
              <div style={{ flex: 1, background: "var(--amber, #d69e2e)" }} />
            </div>
          )}

          <div className="table-wrap mb16">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Tramo</th>
                  <th>Referencia</th>
                  <th>Firmada</th>
                  <th>Desde</th>
                  <th>Hasta</th>
                  <th>Dias</th>
                  <th>Tarifa diaria</th>
                  <th>Monto</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {r.periodos.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className={`badge ${p.tipo === "contrato" ? "b-blue" : "b-amber"}`}>
                        {p.tipo === "contrato" ? "Original" : `Adenda ${p.orden - 1}`}
                      </span>
                    </td>
                    <td className="cel-compania">
                      {p.referencia ?? "—"}
                      {p.notas && <div className="text-muted">{p.notas}</div>}
                    </td>
                    <td className="text-mono">{fechaLegible(p.firmado_el)}</td>
                    <td className="text-mono">{fechaHoraLegible(p.desde)}</td>
                    <td className="text-mono">
                      {p.hasta ? fechaHoraLegible(p.hasta) : <span className="text-muted">abierto</span>}
                    </td>
                    <td className="text-mono">{p.dias === null ? "—" : diasLegibles(p.dias)}</td>
                    <td className="text-mono">
                      {p.tarifa_diaria === null ? "—" : plata(Number(p.tarifa_diaria), moneda)}
                    </td>
                    <td className="text-mono cel-valor">
                      {p.monto === null ? "—" : plata(p.monto, moneda)}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <form action={borrarPeriodo.bind(null, proyectoId, p.id)}>
                        <button type="submit" className="btn btn-sm">
                          Quitar
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.sinValuar > 0 && (
            <div className="info-box mb16">
              {r.sinValuar} periodo(s) sin valuar: estan abiertos o no tienen tarifa diaria, asi que no
              suman a los totales.
            </div>
          )}
        </>
      )}

      <details open={abrirAlta}>
        <summary className="btn btn-amarillo btn-sm" style={{ display: "inline-block" }}>
          {hayOriginal ? "Nueva adenda" : "Cargar el contrato original"}
        </summary>
        <form action={agregar} className="form-grid" style={{ marginTop: 12 }}>
          <label>
            Referencia
            <input
              name="referencia"
              placeholder={hayOriginal ? "Adenda N · lo que dice el papel" : "Contrato original"}
            />
          </label>
          <label>
            Desde
            <input name="desde" type="datetime-local" required />
          </label>
          <label>
            Hasta
            <input name="hasta" type="datetime-local" />
          </label>
          <label>
            Tarifa diaria ({moneda})
            <input name="tarifa_diaria" inputMode="decimal" />
          </label>
          <label>
            Firmada el
            <input name="firmado_el" type="date" />
          </label>
          <label>
            Notas
            <input name="notas" />
          </label>
          <BotonGuardar className="btn btn-amarillo btn-sm">
            {hayOriginal ? "Guardar adenda" : "Guardar contrato"}
          </BotonGuardar>
        </form>
      </details>
    </div>
  );
}
