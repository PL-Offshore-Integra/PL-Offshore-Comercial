"use client";

import Link from "next/link";
import { useState } from "react";
import { BotonGuardar } from "@/components/BotonGuardar";
import { aTimestamp } from "@/lib/fechas";
import { EXTRAS, importeDeRenglon } from "@/lib/renglones";
import type { Moneda } from "@/lib/types";

const plata = (moneda: Moneda, valor: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: moneda,
    minimumFractionDigits: 2,
  }).format(valor);

const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));

type Extra = { usa: boolean; cantidad: string; precio: string; detalle: string };

// Lo que trae un statement ya creado, para editarlo.
export type HireInicial = {
  nombre: string;
  desde: string;
  hasta: string;
  precio: string;
  detalle: string;
  extras: Record<string, Partial<Extra>>;
};

// Nuevo hire statement: el hire siempre va; lo demas se tilda, como en el
// track record. Sin nada tildado, el statement es solo el hire.
export default function HireStatementForm({
  action,
  proyectoId,
  moneda,
  iva,
  desdeSugerido,
  tarifaDiaria,
  inicial,
  etiqueta = "Crear statement",
  volverA,
}: {
  action: (formData: FormData) => void | Promise<void>;
  proyectoId: string;
  moneda: Moneda;
  iva: string;
  desdeSugerido: string;
  tarifaDiaria: number | null;
  inicial?: HireInicial;
  etiqueta?: string;
  volverA?: string;
}) {
  const [desde, setDesde] = useState(inicial?.desde ?? desdeSugerido);
  const [hasta, setHasta] = useState(inicial?.hasta ?? "");
  const [precio, setPrecio] = useState(
    inicial?.precio ?? (tarifaDiaria !== null ? String(tarifaDiaria) : "")
  );
  const [extras, setExtras] = useState<Record<string, Extra>>(
    Object.fromEntries(
      EXTRAS.map((e) => [
        e.concepto,
        { usa: false, cantidad: "", precio: "", detalle: "", ...(inicial?.extras[e.concepto] ?? {}) },
      ])
    )
  );
  const cambiar = (c: string, parte: Partial<Extra>) =>
    setExtras((prev) => ({ ...prev, [c]: { ...prev[c], ...parte } }));

  const tDesde = aTimestamp(desde);
  const tHasta = aTimestamp(hasta);
  const diasHire =
    tDesde && tHasta
      ? (new Date(tHasta).getTime() - new Date(tDesde).getTime()) / 86_400_000
      : null;
  const hireValido = diasHire !== null && diasHire > 0;
  const hire = hireValido
    ? importeDeRenglon({
        cantidad: null,
        desde: tDesde,
        hasta: tHasta,
        precio_unitario: num(precio) ?? 0,
      })
    : null;

  let total = hire ?? 0;
  for (const e of EXTRAS) {
    const x = extras[e.concepto];
    if (!x.usa) continue;
    const p = num(x.precio);
    const c = e.unidad === "global" ? 1 : num(x.cantidad);
    if (p !== null && c !== null) total += Math.round(c * p * 100) / 100;
  }

  return (
    <form action={action} className="card">
      <input type="hidden" name="proyecto_id" value={proyectoId} />

      <div className="form-section">El statement</div>
      <div className="form-grid">
        <div className="fg">
          <label>Nombre</label>
          <input name="nombre" required placeholder="3er hire statement" defaultValue={inicial?.nombre} />
        </div>
      </div>

      <div className="form-section">Hire (siempre va)</div>
      <div className="form-grid">
        <div className="fg">
          <label>Desde</label>
          <input
            type="datetime-local"
            name="hire_desde"
            required
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
          />
          <span className="hint">
            {desdeSugerido
              ? "Donde termino el statement anterior"
              : "No hay statement anterior con fecha de fin"}
          </span>
        </div>
        <div className="fg">
          <label>Hasta</label>
          <input
            type="datetime-local"
            name="hire_hasta"
            required
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </div>
        <div className="fg">
          <label>Tarifa diaria ({moneda})</label>
          <input
            name="hire_precio"
            type="number"
            step="0.01"
            required
            value={precio}
            onChange={(e) => setPrecio(e.target.value)}
          />
          <span className="hint">
            {tarifaDiaria !== null
              ? "La del proyecto; se puede pisar"
              : "El proyecto no tiene tarifa diaria cargada"}
          </span>
        </div>
        <div className="fg">
          <label>Detalle</label>
          <input
            name="hire_detalle"
            placeholder="Second period of hire (15 days)"
            defaultValue={inicial?.detalle}
          />
        </div>
        <div className="fg">
          <label>Dias</label>
          <div className="dato">
            {hireValido ? (
              <span className="cifra">{diasHire!.toFixed(4).replace(".", ",")}</span>
            ) : (
              <span className="text-muted">Faltan las fechas</span>
            )}
          </div>
        </div>
        <div className="fg">
          <label>Importe del hire</label>
          <div className="dato">
            <span className="cifra">{hire !== null ? plata(moneda, hire) : "—"}</span>
          </div>
        </div>
      </div>

      <div className="form-section">Que mas incluye</div>
      <div className="fg mb16">
        <span className="hint">Tilda lo que va en este statement. Lo que no se tilda no existe.</span>
      </div>
      {EXTRAS.map((e) => {
        const x = extras[e.concepto];
        return (
          <div key={e.concepto} className="mb16">
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}>
              <input
                type="checkbox"
                name={`usa_${e.concepto}`}
                checked={x.usa}
                onChange={(ev) => cambiar(e.concepto, { usa: ev.target.checked })}
              />
              {e.label}
            </label>
            {x.usa && (
              <div className="form-grid" style={{ marginTop: 8 }}>
                {e.unidad !== "global" && (
                  <div className="fg">
                    <label>{e.cantidadLabel}</label>
                    <input
                      name={`${e.concepto}_cantidad`}
                      type="number"
                      step="0.0001"
                      required
                      value={x.cantidad}
                      onChange={(ev) => cambiar(e.concepto, { cantidad: ev.target.value })}
                    />
                  </div>
                )}
                <div className="fg">
                  <label>{e.precioLabel}</label>
                  <input
                    name={`${e.concepto}_precio`}
                    type="number"
                    step="0.0001"
                    required
                    value={x.precio}
                    onChange={(ev) => cambiar(e.concepto, { precio: ev.target.value })}
                  />
                </div>
                <div className="fg">
                  <label>Detalle</label>
                  <input
                    name={`${e.concepto}_detalle`}
                    value={x.detalle}
                    onChange={(ev) => cambiar(e.concepto, { detalle: ev.target.value })}
                  />
                  {e.ayuda && <span className="hint">{e.ayuda}</span>}
                </div>
              </div>
            )}
          </div>
        );
      })}

      <div className="form-section">Total</div>
      <div className="dato mb16">
        <span className="cifra" style={{ fontSize: 20 }}>
          {plata(moneda, total)}
        </span>{" "}
        <span className="text-muted">
          neto · {iva === "exento" ? "el proyecto es exento de IVA" : "mas IVA 21% al facturar"}
        </span>
      </div>

      <div style={{ display: "flex", gap: 8 }}>
        <BotonGuardar>{etiqueta}</BotonGuardar>
        <Link href={volverA ?? `/proyectos/${proyectoId}`} className="btn btn-ghost">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
