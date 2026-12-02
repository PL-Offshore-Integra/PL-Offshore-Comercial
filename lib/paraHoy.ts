import {
  esperaParaFacturar,
  pendienteDeFacturar,
  type PendienteDeFacturar,
} from "@/lib/facturas";
import { diasEntre } from "@/lib/fechas";
import {
  estadoDeFactura,
  estadoDeSalida,
  type FacturaListada,
  type Moneda,
  type Operacion,
} from "@/lib/types";

// "Para hoy": lo primero que mira quien arranca el dia en Comercial.
//
//   1. Que esta vencido: facturas sin cobrar cuyo vencimiento ya paso.
//   2. Que falta facturar: salidas ya terminadas con plata sin facturar.
//
// Recibe las facturas y salidas que le pasen. El tablero se las da ya
// filtradas por año, mes, buque y contratacion: asi lo que se ve es del año
// que se esta mirando, y año a año no se mezcla con el anterior. Con el filtro
// en "Todos" mira Parana Logistica entera.
//
// Lo que NO entra, a proposito:
//   - El brokeraje: tiene su propia alerta, que sabe de periodos de 15 dias.
//   - Lo que todavia esta esperando dias para poder facturarse (Service
//     Management, 90 dias): no hay nada que hacer hoy.
//   - Las salidas planificadas: todavia no pasaron.
// Las salidas en curso con plata sin facturar van aparte: se ven, pero no son
// una urgencia.

export type Vencida = {
  factura: FacturaListada;
  // Dias corridos desde el vencimiento hasta hoy. Siempre mayor que 0.
  atraso: number;
};

export type ParaFacturar = {
  pendiente: PendienteDeFacturar<Operacion>;
  // Dias desde que termino la salida, o null si no tiene fecha de fin.
  desdeFin: number | null;
  // El cliente tiene dias de espera (Service Management, 90): cumplidos, lo que
  // toca es consultarle si se puede facturar, no facturar directamente.
  consultar: boolean;
};

export type ParaHoy = {
  vencidas: Vencida[];
  paraFacturar: ParaFacturar[];
  enCurso: PendienteDeFacturar<Operacion>[];
  // Salidas terminadas que todavia no se pueden facturar por la espera del
  // cliente. Se cuentan para decirlo, no se listan.
  esperando: number;
  // Hire statements (time charter) con plata sin facturar y sin orden de
  // compra cargada: hay que pedirsela al cliente antes de facturar.
  esperandoOC: string[];
};

type ProyectoMin = { id: string; cliente_empresa_id: string | null; estructura_tarifaria: string };
type EmpresaMin = { id: string; dias_para_facturar: number | null };

export function calcularParaHoy(
  facturas: FacturaListada[],
  salidas: Operacion[],
  proyectos: ProyectoMin[],
  empresas: EmpresaMin[],
  hoy: string,
  // Todas las facturas, para descontar lo ya facturado de cada salida. Si el
  // tablero filtra por año, `facturas` y `salidas` llegan filtradas, pero una
  // salida de fin de año puede estar facturada al año siguiente: sin esto
  // parecería sin facturar.
  facturasParaDescontar: FacturaListada[] = facturas
): ParaHoy {
  const vencidas: Vencida[] = facturas
    .filter((f) => estadoDeFactura(f, hoy) === "vencida")
    .map((factura) => ({ factura, atraso: diasEntre(factura.vencimiento, hoy) ?? 0 }))
    .filter((v) => v.atraso > 0)
    .sort((a, b) => b.atraso - a.atraso);

  const proyectoPorId = new Map(proyectos.map((p) => [p.id, p]));
  const empresaPorId = new Map(empresas.map((e) => [e.id, e]));
  const esBroker = (o: Operacion) => proyectoPorId.get(o.proyecto_id)?.estructura_tarifaria === "broker";

  // Se pasan TODAS las facturas: una salida facturada por mes puede tener
  // facturas y faltarle plata igual.
  const pendientes = pendienteDeFacturar(
    salidas.filter((o) => !esBroker(o)),
    facturasParaDescontar
  );

  const terminadas = pendientes.filter((p) => estadoDeSalida(p.salida) === "finalizada");
  const enCurso = pendientes
    .filter((p) => estadoDeSalida(p.salida) === "en_curso")
    .sort((a, b) => (a.salida.fecha_inicio ?? "").localeCompare(b.salida.fecha_inicio ?? ""));

  const esperas = esperaParaFacturar(
    terminadas,
    (o) => {
      const empresaId = proyectoPorId.get(o.proyecto_id)?.cliente_empresa_id;
      return empresaId ? (empresaPorId.get(empresaId)?.dias_para_facturar ?? null) : null;
    },
    hoy
  );

  const paraFacturar: ParaFacturar[] = esperas
    .filter((e) => e.habilitado)
    .map((e) => ({
      pendiente: e.pendiente,
      desdeFin: e.pendiente.salida.fecha_fin ? diasEntre(e.pendiente.salida.fecha_fin, hoy) : null,
      consultar: e.habilitaEl !== null,
    }))
    // Lo mas viejo primero; lo que no tiene fecha de fin, al final.
    .sort((a, b) => (b.desdeFin ?? -1) - (a.desdeFin ?? -1));

  const esperandoOC = [...terminadas, ...enCurso]
    .filter(
      (p) =>
        proyectoPorId.get(p.salida.proyecto_id)?.estructura_tarifaria === "time_charter" &&
        !p.salida.oc_numero
    )
    .map((p) => p.salida.id);

  return {
    vencidas,
    paraFacturar,
    enCurso,
    esperando: esperas.filter((e) => !e.habilitado).length,
    esperandoOC,
  };
}

// Una oportunidad en curso que lleva mas de DIAS_FRIA dias sin contacto se
// enfria: es lo que el comercial tiene que retomar hoy.
export const DIAS_FRIA = 30;

export type OportunidadFria = {
  id: string;
  nro: string | null;
  compania: string | null;
  ultimoContacto: string;
  dias: number;
};

export function oportunidadesFrias(
  oportunidades: {
    id: string;
    nro_oportunidad: string | null;
    compania: string | null;
    last_interacted_on: string | null;
  }[],
  hoy: string
): OportunidadFria[] {
  return oportunidades
    .flatMap((o) => {
      const dias = diasEntre(o.last_interacted_on, hoy);
      // Sin fecha de contacto no se puede decir cuanto lleva frio.
      if (!o.last_interacted_on || dias === null || dias <= DIAS_FRIA) return [];
      return [
        {
          id: o.id,
          nro: o.nro_oportunidad,
          compania: o.compania,
          ultimoContacto: o.last_interacted_on,
          dias,
        },
      ];
    })
    .sort((a, b) => b.dias - a.dias);
}

// Suma por moneda: nunca se mezclan dolares con pesos.
export function sumarPorMoneda<T>(
  items: T[],
  monto: (x: T) => number,
  moneda: (x: T) => Moneda
): [Moneda, number][] {
  const m = new Map<Moneda, number>();
  for (const x of items) m.set(moneda(x), (m.get(moneda(x)) ?? 0) + monto(x));
  return [...m.entries()];
}
