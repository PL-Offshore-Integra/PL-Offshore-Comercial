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
// Los buques de FIT (desde diciembre de 2026) se facturan a mes vencido: el dia 1
// se factura el mes anterior, y hasta entonces no hay alerta (`mesVencido`).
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
  // Se factura por mes (del 21 al 20, por ejemplo) y no cada 15 dias, como el
  // HF Hunter. Se deduce del periodo de la ultima factura.
  mensual?: boolean;
  // Se factura a mes vencido, el primer dia del mes siguiente (FIT, desde
  // diciembre de 2026). No hay nada que facturar hasta que el mes termina.
  mesVencido?: boolean;
};

export type AlertaBroker = {
  proyecto: ProyectoBroker;
  nivel: "rojo" | "amarillo";
  // Mayor que 0: dias de servicio sin facturar. 0: llega justo hasta hoy.
  // Menor que 0: dias de cobertura que quedan.
  sinCubrir: number;
  sugeridoDesde: string;
  sugeridoHasta: string;
  // Dias que dura el periodo sugerido.
  sugeridoDias: number;
  sugeridoImporte: number | null;
};

// Un periodo "del dia X al dia X-1 del mes siguiente": el mes entero, como el
// 21/09 al 20/10. Dura 28 a 31 dias, por eso no se puede sumar un numero fijo.
export function esPeriodoMensual(desde: string, hasta: string): boolean {
  const largo = diasEntre(desde, hasta) + 1;
  return largo >= 28 && largo <= 31 && masDias(hasta, 1).slice(8, 10) === desde.slice(8, 10);
}

// Un mes despues de la fecha, mismo dia (o el ultimo del mes si no existe).
function masUnMes(f: string): string {
  const [y, m, d] = f.slice(0, 10).split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, ultimo))).toISOString().slice(0, 10);
}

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
    const sugeridoDesde = masDias(p.hasta, 1);
    // A mes vencido: se factura lo que queda del mes en que sigue la cobertura,
    // y recien cuando ese mes termino. Mientras tanto no hay alerta.
    const [y, m] = sugeridoDesde.split("-").map(Number);
    const ultimoDelMes = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    if (p.mesVencido) {
      if (hoy <= ultimoDelMes) continue;
    } else if (sinCubrir <= -AVISO_DIAS) {
      continue;
    }
    const sugeridoHasta = p.mesVencido
      ? ultimoDelMes
      : p.mensual
        ? masDias(masUnMes(sugeridoDesde), -1)
        : masDias(sugeridoDesde, PERIODO_DIAS - 1);
    const sugeridoDias = diasEntre(sugeridoDesde, sugeridoHasta) + 1;
    out.push({
      proyecto: p,
      nivel: sinCubrir > 0 ? "rojo" : "amarillo",
      sinCubrir,
      sugeridoDesde,
      sugeridoHasta,
      sugeridoDias,
      sugeridoImporte: p.tarifa > 0 ? p.tarifa * sugeridoDias : null,
    });
  }
  // Lo mas atrasado primero.
  return out.sort((a, b) => b.sinCubrir - a.sinCubrir);
}
