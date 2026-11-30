// La alerta de facturacion del broker.
//
// El brokeraje se factura por adelantado, en periodos de 15 dias: antes de que
// termine lo facturado tiene que salir el periodo que sigue. La alerta compara
// hasta donde se facturo con hoy.
//
//   - Rojo: lo facturado ya no llega hasta hoy. Hay dias de servicio sin facturar.
//   - Amarillo: queda poca cobertura (AVISO_DIAS o menos). Hay que preparar el
//     periodo que sigue.
//   - Sin alerta: hay mas margen que eso.
//
// El periodo que se sugiere sigue donde termino el ultimo y dura lo mismo que
// los anteriores; es una sugerencia por continuidad, las fechas las confirma
// quien factura.

export const PERIODO_DIAS = 15;
export const AVISO_DIAS = 3;

export type ProyectoBroker = {
  id: string;
  nro: string;
  nombre: string;
  // Fin del periodo de la ultima factura (aaaa-mm-dd), o null si no hay.
  hasta: string | null;
  // USD por dia que se le factura a FIT.
  tarifa: number;
};

export type AlertaBroker = {
  proyecto: ProyectoBroker;
  nivel: "rojo" | "amarillo";
  // Mayor que 0: dias de servicio sin facturar. 0: llega justo hasta hoy.
  // Menor que 0: dias de cobertura que quedan.
  sinCubrir: number;
  sugeridoDesde: string;
  sugeridoHasta: string;
  sugeridoImporte: number | null;
};

const aDia = (f: string): number => {
  const [y, m, d] = f.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

export function masDias(f: string, n: number): string {
  return new Date((aDia(f) + n) * 86_400_000).toISOString().slice(0, 10);
}

export function diasEntre(desde: string, hasta: string): number {
  return aDia(hasta) - aDia(desde);
}

export function alertasDeBroker(proyectos: ProyectoBroker[], hoy: string): AlertaBroker[] {
  const out: AlertaBroker[] = [];
  for (const p of proyectos) {
    if (!p.hasta) continue;
    const sinCubrir = diasEntre(p.hasta, hoy);
    if (sinCubrir <= -AVISO_DIAS) continue;
    const sugeridoDesde = masDias(p.hasta, 1);
    out.push({
      proyecto: p,
      nivel: sinCubrir > 0 ? "rojo" : "amarillo",
      sinCubrir,
      sugeridoDesde,
      sugeridoHasta: masDias(sugeridoDesde, PERIODO_DIAS - 1),
      sugeridoImporte: p.tarifa > 0 ? p.tarifa * PERIODO_DIAS : null,
    });
  }
  // Lo mas atrasado primero.
  return out.sort((a, b) => b.sinCubrir - a.sinCubrir);
}
