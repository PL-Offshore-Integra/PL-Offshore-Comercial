"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CONTRATACIONES } from "@/lib/types";

// La barra de filtros de Facturacion: la misma de Proyectos y Oportunidades.
//
// A diferencia de esas, el filtro va en la URL y no en el estado del
// componente. Facturacion se calcula entera en el servidor —el grafico, el
// resumen por unidad, las listas y lo que falta facturar— y todo eso tiene que
// recalcularse con lo filtrado: si solo se escondieran filas, los totales de
// arriba seguirian diciendo otra cosa que la tabla de abajo.
export default function FiltrosFacturacion({
  clientes,
  buques,
  cuantas,
  deCuantas,
}: {
  clientes: string[];
  buques: string[];
  cuantas: number;
  deCuantas: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const q = params.get("q") ?? "";
  const cliente = params.get("cliente") ?? "";
  const buque = params.get("buque") ?? "";
  const contratacion = params.get("contratacion") ?? "";

  // El buscador escribe en un estado propio y recien despues de una pausa
  // toca la URL: una navegacion por tecla pisaria lo que se esta tipeando.
  const [texto, setTexto] = useState(q);
  const ultimoEnviado = useRef(q);

  const ir = (cambios: Record<string, string>) => {
    const nuevo = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(cambios)) {
      if (v) nuevo.set(k, v);
      else nuevo.delete(k);
    }
    const qs = nuevo.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  useEffect(() => {
    if (texto.trim() === ultimoEnviado.current.trim()) return;
    const t = setTimeout(() => {
      ultimoEnviado.current = texto;
      ir({ q: texto.trim() });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto]);

  const hayFiltros = Boolean(q || cliente || buque || contratacion || texto);

  return (
    <div className="card">
      <div className="filter-row">
        <input
          className="filter-input filter-buscar"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar nro de factura, proyecto, cliente, buque o salida"
        />

        <select
          className="filter-select"
          value={cliente}
          onChange={(e) => ir({ cliente: e.target.value })}
        >
          <option value="">Todos los clientes</option>
          {clientes.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          className="filter-select"
          value={buque}
          onChange={(e) => ir({ buque: e.target.value })}
        >
          <option value="">Todos los buques</option>
          {buques.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <select
          className="filter-select"
          value={contratacion}
          onChange={(e) => ir({ contratacion: e.target.value })}
        >
          <option value="">Toda contratacion</option>
          {CONTRATACIONES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={!hayFiltros}
          onClick={() => {
            setTexto("");
            ultimoEnviado.current = "";
            router.replace(pathname, { scroll: false });
          }}
        >
          Limpiar
        </button>
      </div>

      <div className="filter-cuenta text-mono">
        {cuantas === deCuantas
          ? `${deCuantas} facturas`
          : `${cuantas} de ${deCuantas} facturas`}
      </div>
    </div>
  );
}
