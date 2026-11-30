// El resultado del broker mes a mes, por dias de servicio.
//
// El servicio de un buque brokereado es continuo: arranca en un instante y
// corre a la tarifa diaria que se le factura a FIT. Los dias que corrieron
// salen de lo facturado: importe / tarifa diaria. Eso cierra exacto:
// Majestic 247.750,50 / 1.500 = 165,167 dias, y desde el 10/06/2026 20:00 el
// ultimo dia es el 22/11, que es donde termina la ultima factura.
//
// No se usa el periodo de cada factura para repartir entre meses: el de E-2 del
// Majestic dice 10/06 al 10/07 pero son dos tramos (10/06 al 14/06 y el cierre
// de junio al 10/07) y se superpone con el de E-1. Por calendario no hay
// superposicion posible.
//
// Las fechas son hora argentina "ingenua": se opera todo con Date.UTC sobre los
// numeros de la fecha local, sin pasar por husos.

const MS_DIA = 86_400_000;

export type Reparto = { socio: string; usd_por_dia: number };

export type MesDeBroker = {
  mes: string; // aaaa-mm
  dias: number;
  ingreso: number;
  porSocio: Record<string, number>;
};

// "aaaa-mm-dd" o "aaaa-mm-ddThh:mm" a milisegundos "ingenuos".
export function aMs(fecha: string): number {
  const [d, h] = fecha.split("T");
  const [y, m, dd] = d.split("-").map(Number);
  const [hh, mm] = (h ?? "00:00").split(":").map(Number);
  return Date.UTC(y, m - 1, dd, hh, mm);
}

export function resultadoPorMes(
  inicio: string,
  totalFacturado: number,
  reparto: Reparto[]
): MesDeBroker[] {
  const tarifa = reparto.reduce((a, r) => a + r.usd_por_dia, 0);
  if (tarifa <= 0 || totalFacturado <= 0) return [];

  const dias = totalFacturado / tarifa;
  const desde = aMs(inicio);
  const hasta = desde + dias * MS_DIA;

  const meses: MesDeBroker[] = [];
  const d0 = new Date(desde);
  let cursor = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), 1);
  while (cursor < hasta) {
    const c = new Date(cursor);
    const siguiente = Date.UTC(c.getUTCFullYear(), c.getUTCMonth() + 1, 1);
    const a = Math.max(desde, cursor);
    const b = Math.min(hasta, siguiente);
    const d = (b - a) / MS_DIA;
    if (d > 0) {
      meses.push({
        mes: `${c.getUTCFullYear()}-${String(c.getUTCMonth() + 1).padStart(2, "0")}`,
        dias: d,
        ingreso: d * tarifa,
        porSocio: Object.fromEntries(reparto.map((r) => [r.socio, d * r.usd_por_dia])),
      });
    }
    cursor = siguiente;
  }
  // A centavos, y el ultimo mes absorbe la diferencia: la suma de los meses
  // tiene que dar exactamente el total, sin centavos sueltos.
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const objetivo: Record<string, number> = Object.fromEntries(
    reparto.map((r) => [r.socio, r2((totalFacturado * r.usd_por_dia) / tarifa)])
  );
  for (const m of meses) {
    m.ingreso = r2(m.ingreso);
    for (const k of Object.keys(m.porSocio)) m.porSocio[k] = r2(m.porSocio[k]);
  }
  const ultimo = meses[meses.length - 1];
  if (ultimo) {
    for (const k of Object.keys(objetivo)) {
      const sinUltimo = meses.slice(0, -1).reduce((a, m) => a + (m.porSocio[k] ?? 0), 0);
      ultimo.porSocio[k] = r2(objetivo[k] - sinUltimo);
    }
    ultimo.ingreso = r2(totalFacturado - meses.slice(0, -1).reduce((a, m) => a + m.ingreso, 0));
  }
  return meses;
}

