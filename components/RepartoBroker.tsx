import { BotonGuardar } from "@/components/BotonGuardar";
import {
  borrarMovimientoBroker,
  borrarParticipacion,
  guardarMovimientoBroker,
  guardarParticipacion,
} from "@/app/(app)/proyectos/broker-actions";
import { fechaLegible } from "@/lib/fechas";
import type { BrokerMovimiento, ProyectoParticipacion } from "@/lib/types";

function usd(valor: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD" }).format(valor);
}

const NOMBRE_SOCIO: Record<string, string> = {
  PL: "PL (se queda)",
  MMG: "MMG · Mauricio Garrido",
  HF: "HF",
};
const TIPO: Record<string, string> = {
  pago: "Pago",
  pago_por_cuenta: "Pago por cuenta",
  factura: "Factura del socio",
};

// Como se reparte lo que se le factura al armador: cuanto por dia se lleva cada
// socio, cuanto devengo con lo facturado, cuanto se le pago y cuanto se le debe.
export default function RepartoBroker({
  proyectoId,
  facturado,
  participaciones,
  movimientos,
}: {
  proyectoId: string;
  facturado: number;
  participaciones: ProyectoParticipacion[];
  movimientos: BrokerMovimiento[];
}) {
  const total = participaciones.reduce((a, p) => a + Number(p.usd_por_dia), 0);
  const orden = ["MMG", "HF", "PL"];
  const filas = [...participaciones]
    .sort((a, b) => orden.indexOf(a.socio) - orden.indexOf(b.socio))
    .map((p) => {
      const devengado = total > 0 ? (facturado * Number(p.usd_por_dia)) / total : 0;
      const pagado =
        p.socio === "PL"
          ? 0
          : movimientos
              .filter((m) => m.socio === p.socio && m.tipo !== "factura")
              .reduce((a, m) => a + Number(m.importe), 0);
      return { p, devengado, pagado, saldo: devengado - pagado };
    });

  const agregarParticipacion = guardarParticipacion.bind(null, proyectoId);
  const agregarMovimiento = guardarMovimientoBroker.bind(null, proyectoId);

  return (
    <div className="card">
      <div className="card-title">
        <span>
          Reparto por socio
          <span className="text-muted">
            {" "}
            · sobre <span className="cifra">{usd(facturado)}</span> facturados
          </span>
        </span>
      </div>

      {filas.length === 0 ? (
        <div className="empty-state">Todavia no se cargo cuanto por dia se lleva cada socio.</div>
      ) : (
        <div className="table-wrap">
          <table className="tabla-lista">
            <thead>
              <tr>
                <th>Socio</th>
                <th>Por dia</th>
                <th>Devengado</th>
                <th>Pagado</th>
                <th>Saldo a pagar</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filas.map(({ p, devengado, pagado, saldo }) => (
                <tr key={p.id}>
                  <td>{NOMBRE_SOCIO[p.socio]}</td>
                  <td className="text-mono cel-valor">{usd(Number(p.usd_por_dia))}</td>
                  <td className="text-mono cel-valor">{usd(devengado)}</td>
                  <td className="text-mono cel-valor">{p.socio === "PL" ? "—" : usd(pagado)}</td>
                  <td className="text-mono cel-valor">
                    {p.socio === "PL" ? "—" : <strong>{usd(saldo)}</strong>}
                  </td>
                  <td>
                    <form action={borrarParticipacion.bind(null, proyectoId, p.id)}>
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
      )}

      <form action={agregarParticipacion} className="form-grid">
        <label>
          Socio
          <select name="socio" defaultValue="MMG">
            <option value="MMG">MMG</option>
            <option value="HF">HF</option>
            <option value="PL">PL</option>
          </select>
        </label>
        <label>
          USD por dia
          <input name="usd_por_dia" inputMode="decimal" required />
        </label>
        <BotonGuardar className="btn btn-amarillo btn-sm">Guardar reparto</BotonGuardar>
      </form>

      <div className="form-section">Cuenta con los socios</div>
      {movimientos.length === 0 ? (
        <div className="empty-state">Sin pagos cargados.</div>
      ) : (
        <div className="table-wrap">
          <table className="tabla-lista">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Socio</th>
                <th>Tipo</th>
                <th>Referencia</th>
                <th>Importe</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {[...movimientos]
                .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
                .map((m) => (
                  <tr key={m.id}>
                    <td className="text-mono">{fechaLegible(m.fecha)}</td>
                    <td>{m.socio}</td>
                    <td>{TIPO[m.tipo]}</td>
                    <td>{m.referencia ?? ""}</td>
                    <td className="text-mono cel-valor">{usd(Number(m.importe))}</td>
                    <td>
                      <form action={borrarMovimientoBroker.bind(null, proyectoId, m.id)}>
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
      )}

      <form action={agregarMovimiento} className="form-grid">
        <label>
          Socio
          <select name="socio" defaultValue="MMG">
            <option value="MMG">MMG</option>
            <option value="HF">HF</option>
          </select>
        </label>
        <label>
          Tipo
          <select name="tipo" defaultValue="pago">
            <option value="pago">Pago</option>
            <option value="pago_por_cuenta">Pago por cuenta</option>
            <option value="factura">Factura del socio (informativo)</option>
          </select>
        </label>
        <label>
          Fecha
          <input type="date" name="fecha" required />
        </label>
        <label>
          Importe USD
          <input name="importe" inputMode="decimal" required />
        </label>
        <label>
          Referencia
          <input name="referencia" />
        </label>
        <BotonGuardar className="btn btn-amarillo btn-sm">Agregar movimiento</BotonGuardar>
      </form>
    </div>
  );
}
