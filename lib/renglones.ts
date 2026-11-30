// Los renglones de un hire statement (0044).
//
// El importe lo calcula la base, pero la pantalla necesita mostrarlo antes de
// guardar. Esta es la misma cuenta que la columna generada: si hay cantidad
// manda la cantidad; si no, los dias entre las dos fechas con su fraccion.

export type ConceptoRenglon =
  | "hire"
  | "movilizacion"
  | "desmovilizacion"
  | "accommodation"
  | "standby"
  | "comunicacion"
  | "lubricantes"
  | "bunkers"
  | "otro";

export type UnidadRenglon = "dia" | "persona_dia" | "litro" | "m3" | "global";

// Lo que se puede tildar ademas del hire, que siempre va. `unidad` fija como
// se cuenta cada uno: los globales llevan cantidad 1 y se carga el importe.
export const EXTRAS: {
  concepto: Exclude<ConceptoRenglon, "hire">;
  label: string;
  unidad: UnidadRenglon;
  cantidadLabel: string;
  precioLabel: string;
  ayuda?: string;
}[] = [
  { concepto: "movilizacion", label: "Movilizacion", unidad: "global", cantidadLabel: "", precioLabel: "Importe" },
  { concepto: "desmovilizacion", label: "Desmovilizacion", unidad: "global", cantidadLabel: "", precioLabel: "Importe" },
  {
    concepto: "accommodation",
    label: "Accommodation / comidas",
    unidad: "persona_dia",
    cantidadLabel: "Personas-dia",
    precioLabel: "Precio por persona-dia",
    ayuda: "La ventana de las comidas va corrida de la del hire: se aclara en el detalle.",
  },
  { concepto: "standby", label: "Stand by", unidad: "dia", cantidadLabel: "Dias", precioLabel: "Precio por dia" },
  { concepto: "comunicacion", label: "Comunicaciones", unidad: "global", cantidadLabel: "", precioLabel: "Importe" },
  {
    concepto: "lubricantes",
    label: "Lubricantes consumidos",
    unidad: "global",
    cantidadLabel: "",
    precioLabel: "Importe",
  },
  {
    concepto: "bunkers",
    label: "Bunkers",
    unidad: "m3",
    cantidadLabel: "m3",
    precioLabel: "Precio por m3",
    ayuda: "A favor del cliente al redelivery va con precio negativo.",
  },
  { concepto: "otro", label: "Otro", unidad: "global", cantidadLabel: "", precioLabel: "Importe (puede ser negativo)" },
];

export function importeDeRenglon(r: {
  cantidad: number | null;
  desde: string | null;
  hasta: string | null;
  precio_unitario: number;
}): number | null {
  let base = r.cantidad;
  if (base === null) {
    if (!r.desde || !r.hasta) return null;
    const ms = new Date(r.hasta).getTime() - new Date(r.desde).getTime();
    if (!Number.isFinite(ms)) return null;
    base = ms / 86_400_000;
  }
  return Math.round(base * r.precio_unitario * 100) / 100;
}
