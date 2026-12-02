import { estadoDeSalida, type FacturaListada } from "@/lib/types";

// Orden de compra por hire statement (HOC emite una por statement).
//
//   recibida  -> la salida tiene numero de OC cargado.
//   esperando -> ya arranco (en curso o finalizada), no tiene OC y todavia no
//                se facturo: es lo que hay que pedirle al cliente.
//   null      -> no corresponde mostrar nada: todavia no arranco, esta
//                cancelada, o ya se facturo sin OC cargada (historico).
//
// El estado se calcula: no se guarda, asi no puede quedar desactualizado.
export type EstadoOC = "recibida" | "esperando";

export function estadoDeOC(
  salida: {
    id: string;
    oc_numero?: string | null;
    estado?: string | null;
    fecha_inicio?: string | null;
    fecha_fin?: string | null;
  },
  facturas: Pick<FacturaListada, "operacion_id">[]
): EstadoOC | null {
  if (salida.oc_numero) return "recibida";
  const estado = estadoDeSalida(salida);
  if (estado === "planificada" || estado === "cancelada") return null;
  if (facturas.some((f) => f.operacion_id === salida.id)) return null;
  return "esperando";
}

export const ETIQUETA_OC: Record<EstadoOC, { label: string; color: string }> = {
  esperando: { label: "Esperando OC", color: "b-amber" },
  recibida: { label: "OC recibida", color: "b-green" },
};
