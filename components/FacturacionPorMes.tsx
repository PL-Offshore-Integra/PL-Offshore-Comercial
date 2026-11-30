"use client";

import { useState } from "react";
import {
  facturacionPorBuqueYMes,
  type CriterioDeMes,
  type FilaDeBuque,
  type SalidaSinFacturar,
} from "@/lib/facturas";
import type { FacturaListada, Moneda } from "@/lib/types";

// La facturacion partida por buque y por mes, como la planilla.
//
// Lo unico que hace de cliente es el conmutador de criterio: las dos vistas se
// calculan de los mismos datos, que llegan enteros del servidor, asi que
// cambiar de eje no vuelve a la base.
//
// SIN GRAFICO
//
//   La planilla tiene un grafico de barras por buque. Aca los numeros van en
//   tabla: son cinco columnas por mes y el grafico que las resumiera tendria
//   que elegir una sola, que es justo lo que no se quiere al comparar meses.
//   El tablero general ya tiene la barra de estados por buque.

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function mesLegible(mes: string): { corto: string; anio: string } {
  const [a, m] = mes.split("-");
  return { corto: MESES[Number(m) - 1] ?? m, anio: a };
}

export default function FacturacionPorMes({
  facturas,
  sinFacturar,
  hoy,
}: {
  facturas: FacturaListada[];
  sinFacturar: SalidaSinFacturar[];
  hoy: string;
}) {
  const [criterio, setCriterio] = useState<CriterioDeMes>("operacion");

  const monedas = [
    ...new Set([...facturas.map((f) => f.moneda), ...sinFacturar.map((s) => s.moneda)]),
  ] as Moneda[];

  if (monedas.length === 0) {
    return (
      <div className="empty-state">
        Todavia no hay facturas ni salidas pendientes para armar la grilla.
      </div>
    );
  }

  return (
    <div>
      <div className="tabs-row" role="tablist" aria-label="Criterio del mes">
        {(
          [
            ["operacion", "Mes de operacion"],
            ["facturacion", "Mes de facturacion"],
          ] as [CriterioDeMes, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={criterio === id}
            className={`tab${criterio === id ? " active" : ""}`}
            onClick={() => setCriterio(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="info-box mb16">
        {criterio === "operacion" ? (
          <>
            Cada trabajo cae en el mes en que se hizo, que es como lo mira la
            planilla: el viaje 1 del Golondrina figura en enero aunque se haya
            facturado en junio.
          </>
        ) : (
          <>
            Cada factura cae en el mes en que se emitio. Lo que todavia no se
            facturo no tiene mes y va en una fila aparte.
          </>
        )}{" "}
        Todos los importes son netos de comision, asi que cada mes cierra:
        facturado = cobrado + en plazo + vencido.
      </div>

      {monedas.map((moneda) => {
        const grilla = facturacionPorBuqueYMes(facturas, sinFacturar, hoy, moneda, criterio);
        const filas = [
          ...(grilla.buques.length > 1 ? [grilla.flota] : []),
          ...grilla.buques,
        ];
        return filas.map((fila) => (
          <TablaDeMeses key={`${moneda}-${fila.buque}`} fila={fila} moneda={moneda} />
        ));
      })}
    </div>
  );
}

function TablaDeMeses({ fila, moneda }: { fila: FilaDeBuque; moneda: Moneda }) {
  const plata = (v: number) =>
    v === 0 ? (
      <span className="text-muted">—</span>
    ) : (
      new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: moneda === "ARS" ? "ARS" : "USD",
        maximumFractionDigits: 0,
      }).format(v)
    );

  // Los meses vacios de punta a punta no aportan; los del medio si, porque
  // dicen que el buque no produjo. Se recortan los extremos nada mas.
  const conAlgo = (c: (typeof fila.meses)[number]) =>
    c.facturado !== 0 || c.sinFacturar !== 0;
  const primero = fila.meses.findIndex(conAlgo);
  const ultimo = fila.meses.map(conAlgo).lastIndexOf(true);
  const meses = primero === -1 ? [] : fila.meses.slice(primero, ultimo + 1);

  return (
    <div className="card">
      <div className="card-title">
        <span>{fila.buque}</span>
        <span className="text-muted">
          {fila.total.facturas} {fila.total.facturas === 1 ? "factura" : "facturas"} ·{" "}
          <span className="cifra">{plata(fila.total.facturado)}</span> facturado
        </span>
      </div>
      <div className="table-wrap">
        <table className="tabla-lista tabla-meses">
          <thead>
            <tr>
              <th>Mes</th>
              <th>Facturado</th>
              <th>Cobrado</th>
              <th>En plazo</th>
              <th>Vencido</th>
              <th>Sin facturar</th>
            </tr>
          </thead>
          <tbody>
            {meses.map((c) => {
              const { corto, anio } = mesLegible(c.mes);
              return (
                <tr key={c.mes}>
                  <td className="text-mono">
                    <strong>{corto}</strong>{" "}
                    <span className="text-muted">{anio}</span>
                    {c.facturas > 0 && (
                      <div className="text-muted cel-sub">
                        {c.facturas} {c.facturas === 1 ? "factura" : "facturas"}
                      </div>
                    )}
                  </td>
                  <td className="text-mono cel-valor">{plata(c.facturado)}</td>
                  <td className="text-mono cel-valor">{plata(c.cobrado)}</td>
                  <td className="text-mono cel-valor">{plata(c.enPlazo)}</td>
                  <td className="text-mono cel-valor">{plata(c.vencido)}</td>
                  <td className="text-mono cel-valor">{plata(c.sinFacturar)}</td>
                </tr>
              );
            })}
            {fila.sinMes > 0 && (
              <tr>
                <td className="text-mono">
                  <strong>Sin mes</strong>
                  <div className="text-muted cel-sub">todavia sin factura</div>
                </td>
                <td className="text-mono cel-valor">{plata(0)}</td>
                <td className="text-mono cel-valor">{plata(0)}</td>
                <td className="text-mono cel-valor">{plata(0)}</td>
                <td className="text-mono cel-valor">{plata(0)}</td>
                <td className="text-mono cel-valor">{plata(fila.sinMes)}</td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="fila-total">
              <td className="text-mono">
                <strong>TOTAL</strong>
              </td>
              <td className="text-mono cel-valor">
                <strong>{plata(fila.total.facturado)}</strong>
              </td>
              <td className="text-mono cel-valor">{plata(fila.total.cobrado)}</td>
              <td className="text-mono cel-valor">{plata(fila.total.enPlazo)}</td>
              <td className="text-mono cel-valor">{plata(fila.total.vencido)}</td>
              <td className="text-mono cel-valor">
                {plata(fila.total.sinFacturar + fila.sinMes)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
