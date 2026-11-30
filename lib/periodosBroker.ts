// Los periodos facturados de un proyecto de broker, mes por mes, para ver de
// un vistazo si quedo algun dia sin facturar.
//
// Cada factura cubre desde `desde` hasta `hasta`, ambos dias incluidos. Los
// periodos no siguen una sola convencion: a veces el siguiente arranca el mismo
// dia que termino el anterior (10/07 y 10/07) y a veces al dia siguiente
// (15/08 y 16/08). Por eso no se compara periodo con periodo: se marcan los
// dias cubiertos por alguna factura y un faltante es un dia, entre el primero y
// el ultimo facturado, que ninguna factura cubre.

const DIA = 86_400_000;

export type PeriodoFacturado = { nro: string | null; desde: string; hasta: string };

export type MesFacturado = {
  mes: string; // aaaa-mm
  // Lo facturado en el mes, con los periodos unidos: normalmente un solo
  // tramo seguido, o varios si hay huecos.
  cubierto: { desde: string; hasta: string }[];
  // Los periodos que tocan el mes, recortados al mes, con su factura.
  tramos: { nro: string | null; desde: string; hasta: string }[];
  // Dias del mes, dentro de lo facturado, que ninguna factura cubre.
  faltan: { desde: string; hasta: string }[];
};

// "aaaa-mm-dd" a numero de dia, y de vuelta.
const aDia = (f: string): number => {
  const [y, m, d] = f.slice(0, 10).split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DIA);
};
const deDia = (n: number): string => new Date(n * DIA).toISOString().slice(0, 10);

export function periodosPorMes(periodos: PeriodoFacturado[]): MesFacturado[] {
  const validos = periodos
    .filter((p) => p.desde && p.hasta)
    .map((p) => ({ nro: p.nro, desde: aDia(p.desde), hasta: aDia(p.hasta) }))
    .filter((p) => p.hasta >= p.desde);
  if (validos.length === 0) return [];

  const primero = Math.min(...validos.map((p) => p.desde));
  const ultimo = Math.max(...validos.map((p) => p.hasta));

  const cubierto = new Set<number>();
  for (const p of validos) for (let d = p.desde; d <= p.hasta; d++) cubierto.add(d);

  const meses: MesFacturado[] = [];
  const f0 = new Date(primero * DIA);
  let y = f0.getUTCFullYear();
  let m = f0.getUTCMonth();
  for (;;) {
    const iniMes = Math.round(Date.UTC(y, m, 1) / DIA);
    const finMes = Math.round(Date.UTC(y, m + 1, 1) / DIA) - 1;
    if (iniMes > ultimo) break;
    const a = Math.max(iniMes, primero);
    const b = Math.min(finMes, ultimo);

    // Tramos seguidos de dias que cumplen `cond`, entre a y b.
    const tramosDe = (cond: (d: number) => boolean) => {
      const out: { desde: string; hasta: string }[] = [];
      let corte: number | null = null;
      for (let d = a; d <= b + 1; d++) {
        const si = d <= b && cond(d);
        if (si && corte === null) corte = d;
        if (!si && corte !== null) {
          out.push({ desde: deDia(corte), hasta: deDia(d - 1) });
          corte = null;
        }
      }
      return out;
    };
    const faltan = tramosDe((d) => !cubierto.has(d));
    const unido = tramosDe((d) => cubierto.has(d));

    const tramos = validos
      .filter((p) => p.desde <= finMes && p.hasta >= iniMes)
      .sort((x, z) => x.desde - z.desde || x.hasta - z.hasta)
      .map((p) => ({
        nro: p.nro,
        desde: deDia(Math.max(p.desde, iniMes)),
        hasta: deDia(Math.min(p.hasta, finMes)),
      }));

    meses.push({ mes: `${y}-${String(m + 1).padStart(2, "0")}`, cubierto: unido, tramos, faltan });
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }
  return meses;
}
