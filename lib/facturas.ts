import { diasEntre, hoyEnArgentina, sumarDias } from "@/lib/fechas";
import {
  estadoDeFactura,
  netoDeFactura,
  type FacturaListada,
  type Moneda,
} from "@/lib/types";

// Los numeros del tablero de la planilla, calculados de las facturas.
//
// Se agrupan por moneda y no se suman entre si: sumar dolares con pesos da un
// numero que no existe. La planilla es toda en USD, asi que en la practica hay
// un solo grupo, pero el dia que se facture en pesos el total no va a mentir.
export type TotalesDeCobranza = {
  moneda: Moneda;
  facturas: number;
  facturado: number;
  comisiones: number;
  neto: number;
  // Lo cobrado, separado por la moneda en la que entro la plata: se factura en
  // dolares y se puede cobrar en pesos al TC acordado.
  cobrado: number;
  cobradoEnUSD: number;
  cobradoEnARS: number;
  // Emitido y sin cobrar, partido en dos: lo que todavia esta en plazo y lo
  // que ya se paso de la fecha.
  enPlazo: number;
  vencido: number;
  porcentajeCobrado: number;
  // Cuanto tarda en entrar la plata desde que se termino el trabajo. Si la
  // factura no cuelga de una salida se mide desde la emision.
  promedioDiasAlCobro: number | null;
};

export function diasAlCobro(f: FacturaListada): number | null {
  if (!f.cobro_fecha) return null;
  const base = f.salida_hasta?.slice(0, 10) ?? f.fecha_emision;
  return diasEntre(base, f.cobro_fecha);
}

export function totalesDeCobranza(
  facturas: FacturaListada[],
  hoy: string
): TotalesDeCobranza[] {
  const monedas = [...new Set(facturas.map((f) => f.moneda))];

  return monedas.map((moneda) => {
    const suyas = facturas.filter((f) => f.moneda === moneda);
    const suma = (fs: FacturaListada[]) =>
      fs.reduce((a, f) => a + netoDeFactura(f), 0);

    const cobradas = suyas.filter((f) => f.cobro_moneda !== null);
    const plazos = cobradas
      .map((f) => diasAlCobro(f))
      .filter((d): d is number => d !== null);

    const facturado = suyas.reduce((a, f) => a + Number(f.importe ?? 0), 0);
    const cobrado = suma(cobradas);

    return {
      moneda,
      facturas: suyas.length,
      facturado,
      comisiones: suyas.reduce((a, f) => a + Number(f.comision ?? 0), 0),
      neto: suma(suyas),
      cobrado,
      cobradoEnUSD: suma(cobradas.filter((f) => f.cobro_moneda === "USD")),
      cobradoEnARS: suma(cobradas.filter((f) => f.cobro_moneda === "ARS")),
      enPlazo: suma(suyas.filter((f) => estadoDeFactura(f, hoy) === "en_plazo")),
      vencido: suma(suyas.filter((f) => estadoDeFactura(f, hoy) === "vencida")),
      porcentajeCobrado: facturado > 0 ? cobrado / facturado : 0,
      promedioDiasAlCobro: plazos.length
        ? Math.round(plazos.reduce((a, d) => a + d, 0) / plazos.length)
        : null,
    };
  });
}

// ── LOS CUATRO ESTADOS DE LA PLATA ────────────────────────────────────────
//
// Es la torta del tablero de la planilla, en el orden en que hay que hacer
// algo al respecto: lo cobrado ya esta, lo que esta en plazo se espera, lo que
// falta facturar depende de nosotros y lo vencido hay que ir a buscarlo.
//
// El orden tambien decide los colores que quedan pegados en la barra: verde y
// rojo nunca terminan uno al lado del otro, que es el par que un daltonico no
// distingue (ΔE 4,1 en deuteranopia, medido con el validador).
export const ESTADOS_DE_COBRANZA = [
  { id: "cobrado", label: "Cobrado", color: "#0CA30C" },
  { id: "en_plazo", label: "En plazo", color: "#8A939C" },
  { id: "sin_facturar", label: "Sin facturar", color: "#FAB219" },
  { id: "vencido", label: "Vencido", color: "#D03B3B" },
] as const;

export type EstadoDeCobranza = (typeof ESTADOS_DE_COBRANZA)[number]["id"];

export type BarraDeCobranza = {
  nombre: string;
  total: number;
  partes: { estado: EstadoDeCobranza; monto: number }[];
};

// Una barra por buque, mas una del total, todas en la misma moneda y con la
// misma escala: asi se ve de un vistazo que buque pesa mas, que es lo que
// hacia el grafico de barras de la planilla.
//
// `sinFacturar` son las salidas cargadas que todavia no tienen factura, con su
// valor calculado. Es plata que existe pero todavia no se pidio.
export function cobranzaPorBuque(
  facturas: FacturaListada[],
  sinFacturar: { buque: string | null; moneda: Moneda; valor: number }[],
  hoy: string,
  moneda: Moneda
): BarraDeCobranza[] {
  const suyas = facturas.filter((f) => f.moneda === moneda);
  const suyasSin = sinFacturar.filter((s) => s.moneda === moneda);

  const buques = [
    ...new Set([
      ...suyas.map((f) => f.buque ?? "Sin buque"),
      ...suyasSin.map((s) => s.buque ?? "Sin buque"),
    ]),
  ].sort((a, b) => a.localeCompare(b, "es"));

  const barra = (nombre: string | null): BarraDeCobranza => {
    const fs = nombre === null ? suyas : suyas.filter((f) => (f.buque ?? "Sin buque") === nombre);
    const ss =
      nombre === null ? suyasSin : suyasSin.filter((s) => (s.buque ?? "Sin buque") === nombre);

    const monto = (fs2: FacturaListada[]) => fs2.reduce((a, f) => a + netoDeFactura(f), 0);

    const partes = [
      { estado: "cobrado" as const, monto: monto(fs.filter((f) => f.cobro_moneda !== null)) },
      {
        estado: "en_plazo" as const,
        monto: monto(fs.filter((f) => estadoDeFactura(f, hoy) === "en_plazo")),
      },
      { estado: "sin_facturar" as const, monto: ss.reduce((a, s) => a + s.valor, 0) },
      {
        estado: "vencido" as const,
        monto: monto(fs.filter((f) => estadoDeFactura(f, hoy) === "vencida")),
      },
    ];

    return {
      nombre: nombre ?? "Total",
      total: partes.reduce((a, p) => a + p.monto, 0),
      partes,
    };
  };

  // Con un solo buque la barra del total repetiria la misma linea.
  const porBuque = buques.map((b) => barra(b));
  return porBuque.length > 1 ? [barra(null), ...porBuque] : porBuque;
}

// ── LO QUE FALTA FACTURAR ─────────────────────────────────────────────────
//
// No es "las salidas sin factura", que fue la primera version y se queda corta:
// un charter largo se factura por mes, asi que una salida puede tener facturas
// y faltarle plata igual. La Atlantic Dama con HOC tiene dos facturas emitidas
// —452.000 y 336.630— sobre un trabajo de 1.035.770: le faltan 247.140, y la
// planilla los cuenta exactamente asi.
//
// Entonces: por salida, valor del trabajo menos lo que ya se facturo. Las
// facturas por periodo —las que no cuelgan de ninguna salida— no descuentan de
// ninguna, que es lo correcto: no se sabe a que trabajo corresponden.
export type PendienteDeFacturar<T> = {
  salida: T;
  valor: number;
  facturado: number;
  pendiente: number;
};

//
// Las salidas planificadas no cuentan: todavia no pasaron, asi que no hay nada
// que facturar. Es el mismo criterio en el grafico, en Facturacion y en "Para
// hoy"; si cada pantalla decidiera por su lado, los totales no cerrarian.
//
// Excepcion: un time charter se factura por adelantado (el Atlantic Dama con
// HOC). Su periodo es plata a facturar desde el dia que arranca, este o no
// marcado en curso: el estado es manual y nadie tiene que acordarse de cambiarlo.
export function pendienteDeFacturar<
  T extends {
    id: string;
    valor: number | string;
    moneda: Moneda;
    estado?: string;
    estructura_tarifaria?: string | null;
    fecha_inicio?: string | null;
  },
>(
  salidas: T[],
  facturas: FacturaListada[],
  hoy: string = hoyEnArgentina()
): PendienteDeFacturar<T>[] {
  const facturadoPorSalida = new Map<string, number>();
  for (const f of facturas) {
    if (!f.operacion_id) continue;
    facturadoPorSalida.set(
      f.operacion_id,
      (facturadoPorSalida.get(f.operacion_id) ?? 0) + Number(f.importe ?? 0)
    );
  }

  return salidas
    .filter((salida) => {
      if (salida.estado !== "planificada") return true;
      return (
        salida.estructura_tarifaria === "time_charter" &&
        !!salida.fecha_inicio &&
        salida.fecha_inicio.slice(0, 10) <= hoy
      );
    })
    .map((salida) => {
      const valor = Number(salida.valor ?? 0);
      const facturado = facturadoPorSalida.get(salida.id) ?? 0;
      return { salida, valor, facturado, pendiente: valor - facturado };
    })
    // Medio centavo de diferencia no es plata pendiente, es redondeo.
    .filter((p) => p.pendiente > 0.005);
}

// ── LA ESPERA PARA PODER FACTURAR (0032) ──────────────────────────────────
//
// En Service Management el trabajo no se factura cuando termina: se esperan 90
// dias desde la fecha de finalizacion, ahi se le pregunta al cliente si se
// puede facturar —mandandole el estado de cuenta— y si autoriza se cobra en
// esa misma semana.
//
// Asi que una salida sin facturar puede estar en dos situaciones muy
// distintas, y mezclarlas esconde el trabajo que hay que hacer hoy:
//
//   esperando   todavia no se cumplieron los dias. No hay nada que hacer.
//   listo       ya se cumplieron. Hay que consultarle al cliente.
//
// Los dias salen del maestro de clientes. Un cliente sin dias cargados no
// tiene espera: se factura cuando se quiere, y la salida sale como lista.
export type EsperaParaFacturar<T> = {
  pendiente: PendienteDeFacturar<T>;
  // Desde cuando se puede consultar. Null si el cliente no tiene espera o la
  // salida no tiene fecha de fin.
  habilitaEl: string | null;
  habilitado: boolean;
  // Cuantos dias faltan, cuando todavia no esta habilitado.
  faltan: number | null;
};

export function esperaParaFacturar<
  T extends { id: string; valor: number | string; moneda: Moneda; fecha_fin: string | null },
>(
  pendientes: PendienteDeFacturar<T>[],
  diasDeEspera: (salida: T) => number | null,
  hoy: string
): EsperaParaFacturar<T>[] {
  return pendientes.map((pendiente) => {
    const dias = diasDeEspera(pendiente.salida);
    const fin = pendiente.salida.fecha_fin?.slice(0, 10) ?? null;

    // Sin espera cargada, o sin fecha de fin, no hay nada que esperar.
    if (dias === null || dias <= 0 || fin === null) {
      return { pendiente, habilitaEl: null, habilitado: true, faltan: null };
    }

    const habilitaEl = sumarDias(fin, dias);
    const habilitado = habilitaEl !== "" && habilitaEl <= hoy;
    return {
      pendiente,
      habilitaEl: habilitaEl || null,
      habilitado,
      faltan: habilitado ? null : diasEntre(hoy, habilitaEl),
    };
  });
}

// ── LA GRILLA POR BUQUE Y POR MES ─────────────────────────────────────────
//
// Es la forma en que la planilla mira la facturacion: una hoja por buque y,
// adentro, una fila por trabajo con su mes. La diferencia es cual mes.
//
// POR QUE DOS CRITERIOS Y NO UNO
//
//   El viaje 1 del Golondrina se hizo en enero y se facturo en junio: en el
//   Excel figura en ENE, porque la columna "Mes" es la del trabajo. Mirado
//   por mes de operacion se ve cuanto produjo el buque cada mes, que es la
//   pregunta comercial; mirado por mes de facturacion se ve cuanto se emitio,
//   que es la pregunta de caja. Son dos ejes distintos sobre los mismos
//   numeros y ninguno reemplaza al otro, asi que la pantalla conmuta.
//
// POR QUE TODO EN NETO
//
//   En el tablero general "Facturado" es el bruto y los estados son netos,
//   porque ahi la comision se muestra aparte. Aca cada celda tiene que cerrar
//   —facturado = cobrado + en plazo + vencido—, y con el bruto de un lado y
//   el neto del otro no cerraria: la PRY-2 de UABL tiene 93.000 de comision.
//   Asi que la grilla es toda neta y lo dice.
//
// EL MES DE UNA FACTURA SIN SALIDA
//
//   Por mes de operacion, una factura que no cuelga de ninguna salida no
//   tiene mes de trabajo: se la ubica por su emision. Es la unica
//   aproximacion de la grilla y hoy no afecta a ninguna, porque las 23
//   cuelgan de una salida.
export type CriterioDeMes = "operacion" | "facturacion";

export type CeldaDelMes = {
  mes: string; // "2026-06"
  facturado: number;
  cobrado: number;
  enPlazo: number;
  vencido: number;
  sinFacturar: number;
  facturas: number;
};

export type FilaDeBuque = {
  buque: string;
  meses: CeldaDelMes[];
  // Lo que falta facturar y no tiene mes en este criterio: por mes de
  // facturacion no existe el mes de una factura que todavia no se emitio.
  sinMes: number;
  total: CeldaDelMes;
};

export type SalidaSinFacturar = {
  buque: string | null;
  moneda: Moneda;
  pendiente: number;
  fecha_inicio: string | null;
};

const mesDe = (fecha: string | null): string | null =>
  fecha ? fecha.slice(0, 7) : null;

// Todos los meses entre el primero y el ultimo, incluidos los vacios: un mes
// sin facturacion es informacion, y saltearlo hace creer que no existio.
function mesesSeguidos(presentes: string[]): string[] {
  if (presentes.length === 0) return [];
  const orden = [...presentes].sort();
  const [desde, hasta] = [orden[0], orden[orden.length - 1]];
  const out: string[] = [];
  let [a, m] = desde.split("-").map(Number);
  for (;;) {
    const actual = `${a}-${String(m).padStart(2, "0")}`;
    out.push(actual);
    if (actual === hasta) break;
    m += 1;
    if (m > 12) { m = 1; a += 1; }
    // Red de seguridad por si entrara una fecha disparatada: 50 anios de
    // columnas no se dibujan, se avisa cortando.
    if (out.length > 600) break;
  }
  return out;
}

const celdaVacia = (mes: string): CeldaDelMes => ({
  mes,
  facturado: 0,
  cobrado: 0,
  enPlazo: 0,
  vencido: 0,
  sinFacturar: 0,
  facturas: 0,
});

const sumarCeldas = (mes: string, celdas: CeldaDelMes[]): CeldaDelMes =>
  celdas.reduce(
    (a, c) => ({
      mes,
      facturado: a.facturado + c.facturado,
      cobrado: a.cobrado + c.cobrado,
      enPlazo: a.enPlazo + c.enPlazo,
      vencido: a.vencido + c.vencido,
      sinFacturar: a.sinFacturar + c.sinFacturar,
      facturas: a.facturas + c.facturas,
    }),
    celdaVacia(mes)
  );

export function facturacionPorBuqueYMes(
  facturas: FacturaListada[],
  sinFacturar: SalidaSinFacturar[],
  hoy: string,
  moneda: Moneda,
  criterio: CriterioDeMes
): { meses: string[]; buques: FilaDeBuque[]; flota: FilaDeBuque } {
  const suyas = facturas.filter((f) => f.moneda === moneda);
  const suyasSin = sinFacturar.filter((s) => s.moneda === moneda);

  const mesDeFactura = (f: FacturaListada): string =>
    criterio === "operacion"
      ? mesDe(f.salida_desde) ?? f.fecha_emision.slice(0, 7)
      : f.fecha_emision.slice(0, 7);

  const mesDeSalida = (s: SalidaSinFacturar): string | null =>
    criterio === "operacion" ? mesDe(s.fecha_inicio) : null;

  const meses = mesesSeguidos([
    ...suyas.map(mesDeFactura),
    ...suyasSin.map(mesDeSalida).filter((m): m is string => m !== null),
  ]);

  const nombreDe = (b: string | null) => b ?? "Sin buque";
  const buques = [
    ...new Set([
      ...suyas.map((f) => nombreDe(f.buque)),
      ...suyasSin.map((s) => nombreDe(s.buque)),
    ]),
  ].sort((a, b) => a.localeCompare(b, "es"));

  const fila = (buque: string): FilaDeBuque => {
    const fs = suyas.filter((f) => nombreDe(f.buque) === buque);
    const ss = suyasSin.filter((s) => nombreDe(s.buque) === buque);

    const celdas = meses.map((mes) => {
      const delMes = fs.filter((f) => mesDeFactura(f) === mes);
      const neto = (xs: FacturaListada[]) => xs.reduce((a, f) => a + netoDeFactura(f), 0);
      return {
        mes,
        facturado: neto(delMes),
        cobrado: neto(delMes.filter((f) => f.cobro_moneda !== null)),
        enPlazo: neto(delMes.filter((f) => estadoDeFactura(f, hoy) === "en_plazo")),
        vencido: neto(delMes.filter((f) => estadoDeFactura(f, hoy) === "vencida")),
        sinFacturar: ss
          .filter((s) => mesDeSalida(s) === mes)
          .reduce((a, s) => a + s.pendiente, 0),
        facturas: delMes.length,
      };
    });

    return {
      buque,
      meses: celdas,
      sinMes: ss
        .filter((s) => mesDeSalida(s) === null)
        .reduce((a, s) => a + s.pendiente, 0),
      total: sumarCeldas("total", celdas),
    };
  };

  const filas = buques.map(fila);

  return {
    meses,
    buques: filas,
    flota: {
      buque: "Toda la flota",
      meses: meses.map((mes, i) => sumarCeldas(mes, filas.map((f) => f.meses[i]))),
      sinMes: filas.reduce((a, f) => a + f.sinMes, 0),
      total: sumarCeldas("total", filas.map((f) => f.total)),
    },
  };
}

// ── LO QUE FACTURO CADA UNIDAD DE NEGOCIO ─────────────────────────────────
//
// Es lo primero que hay que ver al entrar a Facturacion: cuanto hizo cada
// negocio. El tablero del Excel lo muestra igual —RESUMEN FLOTA arriba y una
// columna por buque abajo—, con la diferencia de que ahi las unidades son los
// buques y aca hay una tercera que no tiene buque propio.
//
// QUE ES UNA UNIDAD DE NEGOCIO
//
//   Los dos remolcadores propios son una cada uno: la plata que entra es el
//   hire del buque. El brokeraje es otra cosa: el buque no es nuestro y lo
//   que se factura es la intermediacion, asi que agrupar al MMA Majestic con
//   los propios mezclaria flota con comision.
//
//   La marca no se inventa aca: el proyecto ya dice `estructura_tarifaria =
//   'broker'` desde la 0024, que es lo que lo distingue de un time charter.
//   La pantalla solo la lee. Si algun dia hay otra unidad —una tercera linea
//   de negocio— va a necesitar su propia marca en el proyecto, no una regla
//   adivinada por el nombre del buque.
export type UnidadDeNegocio = {
  unidad: string;
  facturas: number;
  salidas: number;
  facturado: number;
  cobrado: number;
  enPlazo: number;
  vencido: number;
  sinFacturar: number;
  porcentajeCobrado: number;
};

export function facturacionPorUnidad(
  facturas: FacturaListada[],
  sinFacturar: { proyecto_id: string; moneda: Moneda; pendiente: number }[],
  salidas: { proyecto_id: string; moneda: Moneda }[],
  unidadDe: (proyectoId: string) => string,
  hoy: string,
  moneda: Moneda,
  // Las unidades que existen aunque todavia no tengan nada cargado. Una
  // unidad sin facturas no es lo mismo que una unidad que no existe: el
  // brokeraje tiene un proyecto abierto y cero salidas, y esa linea en cero
  // es justamente lo que hay que ver.
  tambien: string[] = []
): { unidades: UnidadDeNegocio[]; total: UnidadDeNegocio } {
  const suyas = facturas.filter((f) => f.moneda === moneda);
  const suyasSin = sinFacturar.filter((s) => s.moneda === moneda);
  const suyasSal = salidas.filter((s) => s.moneda === moneda);

  const nombres = [
    ...new Set([
      ...suyas.map((f) => unidadDe(f.proyecto_id)),
      ...suyasSin.map((s) => unidadDe(s.proyecto_id)),
      ...suyasSal.map((s) => unidadDe(s.proyecto_id)),
      ...tambien,
    ]),
  ];

  const armar = (unidad: string | null): UnidadDeNegocio => {
    const mia = (p: string) => unidad === null || unidadDe(p) === unidad;
    const fs = suyas.filter((f) => mia(f.proyecto_id));
    const ss = suyasSin.filter((s) => mia(s.proyecto_id));
    const neto = (xs: FacturaListada[]) => xs.reduce((a, f) => a + netoDeFactura(f), 0);

    const facturado = neto(fs);
    const cobrado = neto(fs.filter((f) => f.cobro_moneda !== null));

    return {
      unidad: unidad ?? "Total",
      facturas: fs.length,
      salidas: suyasSal.filter((s) => mia(s.proyecto_id)).length,
      facturado,
      cobrado,
      enPlazo: neto(fs.filter((f) => estadoDeFactura(f, hoy) === "en_plazo")),
      vencido: neto(fs.filter((f) => estadoDeFactura(f, hoy) === "vencida")),
      sinFacturar: ss.reduce((a, s) => a + s.pendiente, 0),
      // Sobre lo facturado, no sobre lo que falta facturar: son dos cosas y
      // mezclarlas da un porcentaje que no significa nada.
      porcentajeCobrado: facturado > 0 ? cobrado / facturado : 0,
    };
  };

  // De mayor a menor facturacion: la unidad que mas factura va primero. El
  // orden alfabetico no decia nada —ponia a Broker, que no facturo nada,
  // entre los dos buques— y lo primero que se pregunta al entrar es quien
  // factura mas. A igual facturacion desempata lo que falta facturar, y
  // recien ahi el nombre, para que el orden no baile entre dos cargas.
  const unidades = nombres
    .map((n) => armar(n))
    .sort(
      (a, b) =>
        b.facturado - a.facturado ||
        b.sinFacturar - a.sinFacturar ||
        a.unidad.localeCompare(b.unidad, "es")
    );

  return { unidades, total: armar(null) };
}
