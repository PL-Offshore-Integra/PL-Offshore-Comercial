import type { ProyectoPeriodo } from "@/lib/types";

// El contrato original y sus extensiones, en numeros.
//
// Cada periodo vale dias × tarifa diaria. Los dias salen de las fechas con
// hora (la fraccion de dia se cobra), asi que no se guardan: guardarlos seria
// tener dos datos que pueden contradecirse.
//
// Un periodo sin `hasta` sigue abierto: no se puede valuar y queda afuera de
// los totales hasta que se cierre.

const MS_DIA = 86_400_000;

export type PeriodoValuado = ProyectoPeriodo & {
  // null si el periodo sigue abierto.
  dias: number | null;
  monto: number | null;
};

export function valuar(p: ProyectoPeriodo): PeriodoValuado {
  if (!p.hasta) return { ...p, dias: null, monto: null };
  const dias = (Date.parse(p.hasta) - Date.parse(p.desde)) / MS_DIA;
  const monto = p.tarifa_diaria === null ? null : Math.round(dias * Number(p.tarifa_diaria) * 100) / 100;
  return { ...p, dias, monto };
}

export type ResumenContrato = {
  periodos: PeriodoValuado[];
  original: { dias: number; monto: number } | null;
  extension: { dias: number; monto: number };
  total: { dias: number; monto: number };
  // Cuanto creció el contrato sobre el original, en porcentaje. Null si no hay
  // original o vale cero.
  crecimiento: number | null;
  // Periodos que no se pudieron valuar (abiertos o sin tarifa).
  sinValuar: number;
};

export function resumirContrato(periodos: ProyectoPeriodo[]): ResumenContrato {
  const lista = [...periodos].sort((a, b) => a.orden - b.orden).map(valuar);
  const suma = (xs: PeriodoValuado[]) => ({
    dias: xs.reduce((a, p) => a + (p.dias ?? 0), 0),
    monto: xs.reduce((a, p) => a + (p.monto ?? 0), 0),
  });
  const original = lista.filter((p) => p.tipo === "contrato");
  const extension = suma(lista.filter((p) => p.tipo === "adenda"));
  const orig = original.length ? suma(original) : null;
  const total = suma(lista);
  return {
    periodos: lista,
    original: orig,
    extension,
    total,
    crecimiento: orig && orig.monto > 0 ? (extension.monto / orig.monto) * 100 : null,
    sinValuar: lista.filter((p) => p.monto === null).length,
  };
}
