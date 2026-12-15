export type EmpresaPropia = "Terra Mare" | "Clean Sea" | "Parana Logistica" | "HF Offshore";

export const EMPRESAS_PROPIAS: EmpresaPropia[] = [
  "Terra Mare",
  "Clean Sea",
  "Parana Logistica",
  "HF Offshore",
];

// ── ESTADO (0016) ─────────────────────────────────────────────────────────
//
// Un solo campo con tres valores. Antes eran dos —estado mas resultado— para
// decir una sola cosa.
//
//   en_curso     esta viva
//   adjudicado   nos la dieron. Dispara la creacion del proyecto.
//   cancelado    no va. Pide comentario, y ese comentario es el que se lee
//                en el listado.
//
// Adjudicado y cancelado son finales. Cancelado absorbio a lo que antes era
// "perdido": la diferencia entre que se la den a otro y que el trabajo no se
// haga queda escrita en el comentario, no en una columna.
export type EstadoOportunidad = "en_curso" | "adjudicado" | "cancelado";

// El resultado del modelo viejo. La columna sigue en la base con lo que
// tenia, pero la app no la escribe ni la lee mas.
export type ResultadoOportunidad = "ganado" | "perdido";

export const ESTADOS_OPORTUNIDAD: {
  id: EstadoOportunidad;
  label: string;
  color: string;
}[] = [
  { id: "en_curso", label: "En curso", color: "b-blue" },
  { id: "adjudicado", label: "Adjudicado", color: "b-green" },
  { id: "cancelado", label: "Cancelado", color: "b-red" },
];

// El estado alcanza para nombrarse solo. Se conserva la funcion porque la
// usan las tres pantallas, y porque devolver algo razonable ante un valor
// viejo en la base es mejor que no pintar nada.
export function etiquetaEstado(estado: string): { label: string; color: string } {
  return (
    ESTADOS_OPORTUNIDAD.find((e) => e.id === estado) ?? {
      label: estado.replace(/_/g, " "),
      color: "b-gray",
    }
  );
}

// Tipo de contratacion. No es una etiqueta: define que casilleros de monto
// aparecen y como se calcula el valor total.
//
//   Time Charter     se alquila el buque por tiempo. El total sale del daily
//                    hire por los dias mas mobilization y demobilization.
//   Voyage Charter   se cierra un precio por el viaje. El total es la suma de
//                    los conceptos, sin multiplicar por dias.
//   Dia garantizado  las primeras 24 h se cobran a una tarifa y lo que pasa
//                    de ahi a otra, pro rata. Es como se cobra el Golondrina
//                    con Service Management (0019).
//   Broker           se anota igual que un Time Charter, pero el trabajo entra
//                    por un broker que cobra comision por dia. El total de la
//                    propuesta es el mismo que en Time Charter; la comision es
//                    un segundo numero, aparte (0024).
//
// La columna en la base sigue llamandose `estructura_tarifaria`.
export type EstructuraTarifaria =
  | "time_charter"
  | "voyage_charter"
  | "dia_garantizado"
  | "broker";

export type Concepto =
  | "movilizacion"
  | "desmovilizacion"
  | "dia_garantizado"
  | "tarifa_diaria"
  | "tarifa_diferencial"
  | "standby"
  | "accommodation"
  | "demurrage"
  | "lump_sum"
  // La comision del broker, por dia. No entra en el valor de la propuesta: es
  // lo que se le paga a un tercero, no lo que se le cobra al cliente.
  | "comision"
  | "otro";

export type Unidad = "dia" | "hora" | "viaje" | "global";

// Accommodation es el unico concepto que no pertenece a un tipo de
// contratacion: se cotiza aparte, cuando el buque aloja gente. Vacio = no se
// cotizo.
//
// Standby dejo de estar aca: en Time Charter es "Stand by hire" y forma parte
// del tipo, asi que vive en CONTRATACIONES.
const ACCOMMODATION: CampoTarifa = {
  concepto: "accommodation",
  label: "Accommodation (por persona/dia)",
  unidad: "dia",
};

// `concepto` y `unidad` son lo que se guarda; `label` es como se lo nombra en
// pantalla. Daily hire y tarifa diaria son el mismo concepto con dos nombres
// segun la estructura, asi que comparten el valor guardado.
export type CampoTarifa = { concepto: Concepto; label: string; unidad: Unidad };

// Lo unico que un formulario necesita de una tarifa para precargar sus
// casilleros. Las cuatro tablas de tarifas —de oportunidad, de proyecto, de
// plantilla y de operacion— cumplen esta forma, asi que los formularios piden
// esto y no una union que crezca con cada tabla nueva.
export type MontoDeTarifa = { concepto: Concepto; monto: number };

export const CONTRATACIONES: {
  id: EstructuraTarifaria;
  label: string;
  // La cuenta, escrita como se lee. Se muestra abajo del valor total, asi que
  // vive al lado de los campos y no en un ternario dentro de un formulario
  // (donde se quedo sin actualizar cuando entro `dia_garantizado`).
  formula: string;
  campos: CampoTarifa[];
}[] = [
  {
    id: "time_charter",
    label: "Time Charter",
    formula: "Daily hire × dias + mobilization + demobilization",
    campos: [
      { concepto: "tarifa_diaria", label: "Daily hire (por dia)", unidad: "dia" },
      { concepto: "movilizacion", label: "Mobilization", unidad: "global" },
      { concepto: "desmovilizacion", label: "Demobilization", unidad: "global" },
      { concepto: "standby", label: "Stand by hire (por dia)", unidad: "dia" },
    ],
  },
  {
    id: "voyage_charter",
    label: "Voyage Charter",
    formula: "Lump sum + mobilization + demobilization",
    campos: [
      { concepto: "lump_sum", label: "Lump sum", unidad: "global" },
      { concepto: "movilizacion", label: "Mobilization", unidad: "global" },
      { concepto: "desmovilizacion", label: "Demobilization", unidad: "global" },
      { concepto: "demurrage", label: "Demurrage (por dia)", unidad: "dia" },
    ],
  },
  {
    id: "dia_garantizado",
    label: "Dia garantizado",
    formula:
      "Dia garantizado + (dias − 1) × tarifa diferencial + mobilization + demobilization",
    campos: [
      {
        concepto: "dia_garantizado",
        label: "Dia garantizado (las primeras 24 h)",
        unidad: "dia",
      },
      {
        concepto: "tarifa_diferencial",
        label: "Tarifa diferencial (por dia, pasadas las 24 h)",
        unidad: "dia",
      },
      { concepto: "movilizacion", label: "Mobilization", unidad: "global" },
      { concepto: "desmovilizacion", label: "Demobilization", unidad: "global" },
    ],
  },
  {
    // Los mismos casilleros que Time Charter, mas la comision. Se anota igual
    // porque el trato con el cliente es el mismo; lo que cambia es que hay un
    // tercero en el medio que cobra por dia.
    id: "broker",
    label: "Broker",
    formula: "Daily hire × dias + mobilization + demobilization",
    campos: [
      { concepto: "tarifa_diaria", label: "Daily hire (por dia)", unidad: "dia" },
      { concepto: "movilizacion", label: "Mobilization", unidad: "global" },
      { concepto: "desmovilizacion", label: "Demobilization", unidad: "global" },
      { concepto: "standby", label: "Stand by hire (por dia)", unidad: "dia" },
      { concepto: "comision", label: "Comision del broker (por dia)", unidad: "dia" },
    ],
  },
];

// Se deja el nombre viejo como alias: lo usan el formulario del proyecto y
// cualquier otro lugar que todavia hable de "estructura".
export const ESTRUCTURAS = CONTRATACIONES;

export function camposDe(estructura: EstructuraTarifaria): CampoTarifa[] {
  return CONTRATACIONES.find((e) => e.id === estructura)?.campos ?? [];
}

// Los adicionales que se ofrecen ademas de los del tipo.
//
// En un dia garantizado no se ofrece accommodation: es como se cobra el
// Golondrina en un STS, donde no aloja a nadie, y ese casillero no se va a
// llenar nunca. Un campo que nunca se usa no es inofensivo — invita a
// llenarlo (0026).
export function adicionalesDe(estructura: EstructuraTarifaria): CampoTarifa[] {
  return estructura === "dia_garantizado" ? [] : [ACCOMMODATION];
}

// Los casilleros de monto de una pantalla, en orden. Los cuatro formularios
// —oportunidad, proyecto, plantilla y salida— piden esto, asi que muestran los
// mismos campos sin ponerse de acuerdo cada uno por su lado.
export function camposConAdicionales(estructura: EstructuraTarifaria): CampoTarifa[] {
  return [...camposDe(estructura), ...adicionalesDe(estructura)];
}

// Normaliza lo que llega de un formulario a un tipo valido.
//
// Vive aca porque lo necesitan las tres acciones —oportunidad, proyecto y
// operacion— y antes cada una hacia algo distinto: una dejaba pasar cualquier
// texto, otra convertia todo lo que no fuera voyage_charter en time_charter
// (que con `dia_garantizado` daba un precio equivocado, no un error) y la
// tercera defaulteaba a 'diaria', un valor del modelo viejo que 0019 dejo de
// aceptar. Una sola funcion y las tres coinciden.
export function estructuraValida(valor: string | null): EstructuraTarifaria {
  return CONTRATACIONES.some((c) => c.id === valor)
    ? (valor as EstructuraTarifaria)
    : "time_charter";
}

// El valor total de la propuesta se calcula, no se escribe. Vive aca para que
// el formulario y el servidor usen exactamente la misma cuenta: el formulario
// lo muestra en vivo y el servidor lo recalcula al guardar, que es el que
// manda.
//
//   Time Charter     daily hire × dias + mobilization + demobilization
//   Voyage Charter   lump sum + mobilization + demobilization
//   Dia garantizado  dia garantizado + (dias − 1) × tarifa diferencial
//                    + mobilization + demobilization
//   Broker           igual que Time Charter
//
// La tercera es la del Golondrina, y la fraccion importa: una salida de 29 h
// son 1,21 dias, y esas 0,21 jornadas de mas se cobran pro rata. Verificada
// contra el calculo de RAIZEN AGO2026, da 59.135,43 al centavo.
//
// Lo que queda AFUERA de las cuatro cuentas es lo contingente: stand by hire,
// demurrage y accommodation son montos por dia que solo se cobran si pasan.
// Sumarlos a un total seria mezclar unidades.
//
// La comision del broker tambien queda afuera, pero por otro motivo: no es
// contingente, es plata que sale. El valor de la propuesta es lo que el
// cliente paga, y la comision se muestra al lado —ver `comisionTotal`.
export function calcularValor(
  tipo: EstructuraTarifaria,
  montos: Partial<Record<Concepto, number>>,
  dias: number | null
): number {
  const m = (c: Concepto) => Number(montos[c] ?? 0) || 0;
  const d = dias && dias > 0 ? dias : 0;
  const mobDesmob = m("movilizacion") + m("desmovilizacion");

  // Broker se cotiza igual que Time Charter: la comision no se le suma al
  // cliente.
  if (tipo === "time_charter" || tipo === "broker") {
    return m("tarifa_diaria") * d + mobDesmob;
  }
  if (tipo === "dia_garantizado") {
    // El dia garantizado se cobra entero aunque la salida dure menos: es lo
    // que garantiza. Lo que pasa de las 24 h va a la tarifa diferencial.
    return m("dia_garantizado") + Math.max(d - 1, 0) * m("tarifa_diferencial") + mobDesmob;
  }
  return m("lump_sum") + mobDesmob;
}

// La comision del broker: dias × comision. Cero en cualquier otro tipo de
// contratacion, asi que la pantalla puede llamarla siempre y mostrarla solo
// cuando da algo.
//
// Va aparte del valor de la propuesta a proposito. Son dos numeros que se leen
// juntos pero no se suman: uno es lo que entra del cliente y el otro lo que
// sale para el broker. Sumarlos daria un total que no existe en ningun lado.
export function comisionTotal(
  tipo: EstructuraTarifaria,
  montos: Partial<Record<Concepto, number>>,
  dias: number | null
): number {
  if (tipo !== "broker") return 0;
  const d = dias && dias > 0 ? dias : 0;
  return (Number(montos["comision"] ?? 0) || 0) * d;
}

// ── LO ACORDADO EN EL PROYECTO ────────────────────────────────────────────
//
// Un proyecto no tiene dias: Service Management lleva cinco años y cada una de
// sus salidas dura dos. Asi que su valor no puede ser "tarifa × dias" como en
// una oportunidad o en una salida — es la suma de las tarifas que se
// acordaron, y los dias los pone despues cada salida.
//
// Para el dia garantizado del Golondrina eso es exactamente lo que pidio
// Silvestre: dia garantizado + tarifa diferencial + mob + demob.
//
// Lo que queda afuera de la suma, por dos motivos distintos:
//
//   standby, demurrage, accommodation   son contingentes: se cobran solo si
//                                       pasan, y sumarlos seria cobrar de mas.
//   comision                            no se le cobra al cliente: es lo que
//                                       se le paga al broker (0024).
const FUERA_DEL_TOTAL: Concepto[] = ["standby", "demurrage", "accommodation", "comision"];

function camposDelTotal(tipo: EstructuraTarifaria): CampoTarifa[] {
  return camposDe(tipo).filter((c) => !FUERA_DEL_TOTAL.includes(c.concepto));
}

export function sumaAcordada(
  tipo: EstructuraTarifaria,
  montos: Partial<Record<Concepto, number>>
): number {
  return camposDelTotal(tipo).reduce(
    (a, c) => a + (Number(montos[c.concepto] ?? 0) || 0),
    0
  );
}

// La cuenta escrita, para mostrarla abajo del total. Sale de los mismos campos
// que la suma, asi que no puede decir una cosa y sumar otra. El parentesis del
// label se cae: "Dia garantizado (las primeras 24 h)" en una formula es ruido.
export function formulaAcordada(tipo: EstructuraTarifaria): string {
  return camposDelTotal(tipo)
    .map((c) => c.label.replace(/\s*\(.*\)\s*$/, ""))
    .join(" + ");
}

// Suma los dias a una fecha y devuelve el ultimo dia trabajado: arrancar el 1
// y durar 10 dias termina el 10, no el 11.
export function finEstimado(inicio: string, dias: number): string {
  const d = new Date(`${inicio}T00:00:00`);
  if (Number.isNaN(d.getTime()) || !dias || dias < 1) return "";
  d.setDate(d.getDate() + dias - 1);
  return d.toISOString().slice(0, 10);
}

export interface Oportunidad {
  id: string;
  compania: string;
  // Deja de pedirse en el formulario (0004). Las filas del tracker original
  // lo conservan.
  nombre_proyecto: string | null;
  alcance_oportunidad: string | null;
  descripcion_alcance: string | null;
  nro_oportunidad: string | null;
  contacto: string | null;

  // --- 0013 / 0016 ---
  // Manda `estado`, con sus tres valores. Las dos columnas que lo precedieron
  // quedan en la base con lo que tenian y la app no las escribe: `estadio`
  // (los nueve viejos, 0013) y `resultado` (ganado / perdido, 0016).
  estado: EstadoOportunidad;
  resultado: ResultadoOportunidad | null;
  // Un solo campo de texto: reemplaza a notas, referencias y proximos_pasos,
  // que quedaron en la base con su contenido. Es lo que se ve en la lista, y
  // es donde va el motivo cuando se cancela.
  comentarios: string | null;
  // La persona pone los dias y el fin estimado se calcula.
  duracion_estimada_dias: number | null;

  // --- 0015 ---
  // En que moneda se cotiza. El proyecto la hereda al convertirse.
  moneda: Moneda;

  valor: number;
  costo: number;
  fecha_creacion: string;
  fecha_esperada_cierre: string | null;
  empresa: EmpresaPropia;
  last_interacted_on: string | null;
  proximos_pasos: string | null;
  notas: string | null;
  referencias: string | null;
  created_at: string;
  updated_at: string;

  // --- 0002 · el puente con el resto de Integra ---
  // Para quien es el trabajo, cuando no es el mismo que firma.
  cliente_final: string | null;
  buque: string | null;
  centro_costo_id: string | null;
  estructura_tarifaria: EstructuraTarifaria;
  motivo_perdida: string | null;
  competidor: string | null;
  // Se llena al ganar. Apunta a public.proyectos, el maestro que leen
  // Compras, Viveres, Reparaciones y Finanzas.
  proyecto_id: string | null;

  // --- 0003 · como la carga PL Offshore ---
  // `contacto` es el nombre de la persona; el mail y el telefono tienen
  // columna propia (en el tracker original venian mezclados en `contacto`).
  contacto_email: string | null;
  contacto_telefono: string | null;
  contacto_linkedin: string | null;

  // --- 0009 · el maestro de clientes ---
  // Manda el FK. Las columnas de texto de arriba (compania, contacto, mail,
  // telefono, linkedin) son la foto del momento en que se cargo: si la empresa
  // se renombra, la oportunidad vieja conserva el nombre con el que se firmo.
  cliente_empresa_id: string | null;
  cliente_contacto_id: string | null;

  // Cuando se haria el trabajo. Distinto de fecha_esperada_cierre, que es
  // cuando se define la venta.
  fecha_inicio_estimada: string | null;
  fecha_fin_estimada: string | null;

  // --- 0024 ---
  // Donde se entrega el buque y donde se lo devuelve. Son terminos del
  // charter, no del itinerario: definen desde y hasta donde corre el hire.
  delivery_port: string | null;
  redelivery_port: string | null;
  // La comision del broker, ya multiplicada por los dias. Se recalcula al
  // guardar igual que `valor`; en cualquier tipo que no sea Broker queda en 0.
  comision_total: number;

  // --- 0025 ---
  // Donde se haria el trabajo. FK al maestro de zonas, que es lo que permite
  // dibujarlo en el mapa. Distinto de los dos puertos de arriba: esos son
  // condiciones del charter y texto libre; esto es el lugar.
  zona_id: string | null;
}

export interface Adjunto {
  id: string;
  oportunidad_id: string;
  nombre: string;
  path: string;
  tipo: string | null;
  tamano_bytes: number | null;
  created_at: string;
}

// El maestro de clientes (0009). Dos niveles: la empresa se firma, la persona
// se llama por telefono.
export interface ClienteEmpresa {
  id: string;
  nombre: string;
  notas: string | null;
  created_at: string;
}

export interface ClienteContacto {
  id: string;
  empresa_id: string;
  nombre: string | null;
  email: string | null;
  telefono: string | null;
  linkedin: string | null;
  cargo: string | null;
  notas: string | null;
  created_at: string;
}

// Sale de la vista comercial.clientes: una fila por contacto, mas una fila por
// empresa que todavia no tiene ninguno.
export interface Cliente {
  empresa_id: string;
  compania: string;
  contacto_id: string | null;
  contacto: string | null;
  contacto_email: string | null;
  contacto_telefono: string | null;
  contacto_linkedin: string | null;
  contacto_cargo: string | null;
  oportunidades: number;
  // Los tres contadores de la vista, uno por estado (0016).
  en_curso: number;
  adjudicadas: number;
  canceladas: number;
  valor_total: number | null;
  ultimo_contacto: string | null;
  ultima_oportunidad: string | null;
}

export interface Tarifa {
  id: string;
  oportunidad_id: string;
  concepto: Concepto;
  detalle: string | null;
  unidad: Unidad;
  monto: number;
  cantidad: number | null;
  aplica_desde_horas: number | null;
  orden: number;
  created_at: string;
}

export interface Evento {
  id: string;
  // null = todavia sin fecha asignada (la edicion del anio que viene no se anuncio).
  fecha: string | null;
  evento: string;
  lugar: string | null;
  referencias: string | null;
  participa_terra_mare: boolean;
  participa_clean_sea: boolean;
  participa_parana_logistica: boolean;
  created_at: string;
}

export interface Minuta {
  id: string;
  evento_id: string | null;
  titulo: string;
  lugar: string | null;
  fecha: string;
  participantes: string | null;
  oportunidades_relacionadas: string | null;
  contenido: string | null;
  acciones: string | null;
  created_at: string;
}

// ── PROYECTOS (0012) ──────────────────────────────────────────────────────
//
// OJO: `comercial.proyectos` NO es `public.proyectos`, el maestro de Integra
// que leen Finanzas, Compras, Viveres y Reparaciones. Son dos cosas distintas
// y hoy no se tocan entre si.

export type Moneda = "USD" | "ARS";
export type Iva = "21" | "exento";
export type EstadoProyecto = "por_arrancar" | "en_curso" | "finalizado" | "cancelado";

export const MONEDAS: { id: Moneda; label: string }[] = [
  { id: "USD", label: "Dolares (USD)" },
  { id: "ARS", label: "Pesos argentinos (ARS)" },
];

export const IVAS: { id: Iva; label: string }[] = [
  { id: "21", label: "21%" },
  { id: "exento", label: "Exento" },
];

export const ESTADOS_PROYECTO: { id: EstadoProyecto; label: string; color: string }[] = [
  { id: "por_arrancar", label: "Por arrancar", color: "b-amber" },
  { id: "en_curso", label: "En curso", color: "b-blue" },
  { id: "finalizado", label: "Finalizado", color: "b-green" },
  { id: "cancelado", label: "Cancelado", color: "b-gray" },
];

export interface Proyecto {
  id: string;
  nro_proyecto: string | null;
  nombre: string;
  oportunidad_id: string | null;

  // Dos clientes distintos: `compania` es quien contrata y paga, y
  // `cliente_final` para quien es el trabajo. Service Management contrata el
  // buque, pero el trabajo es para Raizen (0017).
  cliente_empresa_id: string | null;
  cliente_contacto_id: string | null;
  compania: string | null;
  contacto: string | null;
  cliente_final: string | null;

  buque: string | null;
  centro_costo_id: string | null;
  descripcion: string | null;
  // El formulario dejo de pedirlo en 0026: repetia lo que ya dice
  // `descripcion`. La columna queda con lo que tenia y nadie la escribe.
  alcance: string | null;
  // Donde se hace el trabajo. FK al maestro de zonas (0025): es lo que lo
  // pone en el mapa.
  zona_id: string | null;

  // El alcance en una linea, para el track record, en los dos idiomas (0031).
  // La descripcion de arriba es la larga, para adentro. Vacios no rompen nada:
  // el track record cae a la descripcion.
  scope_es: string | null;
  scope_en: string | null;

  // Cabecera del hire statement (0048).
  cp_fecha: string | null;
  charter_party: string | null;
  consideraciones_especiales: string | null;
  hire_condicion: string | null;

  // Broker: cuando arranco el servicio, con hora (0050).
  inicio_servicio: string | null;

  // Las estimadas vienen de la oportunidad; las reales se cargan cuando pasan.
  fecha_inicio_estimada: string | null;
  fecha_fin_estimada: string | null;
  // Las fechas reales no viven aca desde 0018: son la primera y la ultima
  // operacion. Service Management no arranca ni termina; cada una de sus
  // salidas si.

  moneda: Moneda;
  iva: Iva;
  estructura_tarifaria: EstructuraTarifaria;
  valor: number;

  estado: EstadoProyecto;
  notas: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProyectoTarifa {
  id: string;
  proyecto_id: string;
  concepto: Concepto;
  detalle: string | null;
  unidad: Unidad;
  monto: number;
  cantidad: number | null;
  aplica_desde_horas: number | null;
  orden: number;
  created_at: string;
}

// El contrato original y sus adendas (0043). `tipo` 'contrato' es el original
// —uno solo por proyecto—; el resto son adendas.
export interface ProyectoPeriodo {
  id: string;
  proyecto_id: string;
  orden: number;
  tipo: "contrato" | "adenda";
  referencia: string | null;
  desde: string;
  hasta: string | null;
  tarifa_diaria: number | null;
  firmado_el: string | null;
  notas: string | null;
  created_at: string;
}

export interface ProyectoAdjunto {
  id: string;
  proyecto_id: string;
  periodo_id?: string | null;
  // El contrato firmado se guarda aparte del resto: es el documento que se
  // busca, no uno mas de la pila.
  clase: "contrato" | "otro";
  nombre: string;
  path: string;
  tipo: string | null;
  tamano_bytes: number | null;
  created_at: string;
}

// ── OPERACIONES (0018) ────────────────────────────────────────────────────
//
// El tercer eje del modelo de Integra: la salida concreta. El proyecto dice
// para quien se trabaja; la operacion, cuando se salio y cuanto se cobra.
//
// Service Management es un proyecto de anios; "RAIZEN AGO2026 SEAWAYS BALBOA"
// es una de sus operaciones, de dos dias.
export type EstadoOperacion = "planificada" | "en_curso" | "finalizada" | "cancelada";

export const ESTADOS_OPERACION: { id: EstadoOperacion; label: string; color: string }[] = [
  { id: "planificada", label: "Planificada", color: "b-gray" },
  { id: "en_curso", label: "En curso", color: "b-blue" },
  { id: "finalizada", label: "Finalizada", color: "b-green" },
  { id: "cancelada", label: "Cancelada", color: "b-red" },
];

// El estado de una salida SE DEDUCE DE SUS FECHAS; nadie lo elige.
//
//   cancelada     marcada a mano: es lo unico que las fechas no dicen
//   planificada   sin fecha de inicio, o inicio todavia en el futuro
//   finalizada    la fecha de fin ya paso
//   en curso      ya empezo y no termino (o todavia no tiene fecha de fin)
//
// Es la unica fuente: el tablero, "Para hoy", Facturacion y las listas usan
// esta funcion y no la columna `estado`, que solo guarda un respaldo y la
// marca de cancelada. Asi una salida que arranco no sigue "planificada" porque
// alguien se olvido de cambiarla (le paso al 11.º hire statement del Dama).
export function estadoDeSalida(
  s: { estado?: string | null; fecha_inicio?: string | null; fecha_fin?: string | null },
  ahora: Date = new Date()
): EstadoOperacion {
  if (s.estado === "cancelada") return "cancelada";
  const t = ahora.getTime();
  const inicio = s.fecha_inicio ? Date.parse(s.fecha_inicio) : NaN;
  const fin = s.fecha_fin ? Date.parse(s.fecha_fin) : NaN;
  if (Number.isNaN(inicio) || inicio > t) return "planificada";
  if (!Number.isNaN(fin) && fin <= t) return "finalizada";
  return "en_curso";
}

export interface Operacion {
  id: string;
  nro_operacion: string | null;
  nombre: string;
  proyecto_id: string;

  // Que buque salio de verdad, y para quien fue este trabajo. Los dos pueden
  // cambiar entre una salida y otra del mismo proyecto.
  buque: string | null;
  centro_costo_id: string | null;
  cliente_final: string | null;
  // Texto libre, historico: lo reemplazo `zona_id` en 0027 y el formulario
  // dejo de escribirlo.
  zona: string | null;
  // Donde se hizo esta salida, del maestro de zonas. Vive en la operacion y no
  // solo en el proyecto porque un proyecto puede trabajar en varios lugares:
  // Service Management opera en Alfa, en Delta y en KM 171.
  zona_id: string | null;
  // Los tres buques de un STS: el nuestro es `buque` (el supply), el que
  // descarga es `buque_madre` y el que recibe es `alijador` (0021).
  buque_madre: string | null;
  alijador: string | null;

  // timestamptz, no date: el calculo es por dia fraccionado y las horas
  // deciden cuanto se cobra.
  fecha_inicio: string | null;
  fecha_fin: string | null;

  moneda: Moneda;
  iva: Iva;
  estructura_tarifaria: EstructuraTarifaria;
  valor: number;
  // Orden de compra del cliente para esta salida (0051). El PDF es un adjunto
  // de clase "oc".
  oc_numero?: string | null;
  oc_recibida_el?: string | null;
  // Lo que se le paga al broker por esta salida: dias × comision (0024). Cero
  // si la salida no es Broker.
  comision_total: number;

  estado: EstadoOperacion;
  comentarios: string | null;
  created_at: string;
  updated_at: string;
}

export interface OperacionTarifa {
  id: string;
  operacion_id: string;
  concepto: Concepto;
  detalle: string | null;
  unidad: Unidad;
  monto: number;
  cantidad: number | null;
  aplica_desde_horas: number | null;
  orden: number;
  created_at: string;
}

export interface OperacionAdjunto {
  id: string;
  operacion_id: string;
  // Los dos documentos que se arman por salida y se le mandan al cliente para
  // que de el OK: el calculo de la tarifa y el statement of facts.
  clase: "calculo" | "sof" | "oc" | "otro";
  nombre: string;
  path: string;
  tipo: string | null;
  tamano_bytes: number | null;
  created_at: string;
}

// Un proyecto con lo que dicen sus operaciones (vista de 0018).
export interface ProyectoConOperaciones extends Proyecto {
  operaciones: number;
  operaciones_en_curso: number;
  arranco: string | null;
  termino: string | null;
  // Lo ejecutado: la suma de las salidas que no se cancelaron. Distinto de
  // `valor`, que es lo acordado.
  valor_ejecutado: number;
}

// Los dias que duro una salida, con decimales: de 20/08 07:00 a 21/08 12:30
// son 1.23 dias, y esa fraccion es la que se cobra pro rata.
export function diasDeOperacion(inicio: string | null, fin: string | null): number | null {
  if (!inicio || !fin) return null;
  const a = new Date(inicio).getTime();
  const b = new Date(fin).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
  return (b - a) / (1000 * 60 * 60 * 24);
}

// ── PLANTILLAS (0020) ─────────────────────────────────────────────────────
//
// El punto de partida de un proyecto que se repite: el cliente habitual, el
// buque, el tipo de contratacion y las tarifas.
//
// La plantilla se copia al crear el proyecto y despues los dos caminos se
// separan: cambiar una plantilla NO toca los proyectos ya creados. Un proyecto
// es un acuerdo cerrado y no puede cambiar porque alguien corrigio una
// plantilla.
export interface Plantilla {
  id: string;
  // Como se elige la plantilla en la lista: "Service Management / STS".
  nombre: string;
  // Como se va a llamar el proyecto que salga de ella. Casi siempre es el
  // mismo texto que `nombre`, pero no tienen por que serlo: uno es la etiqueta
  // del atajo y el otro el nombre de un trabajo real (0026).
  nombre_proyecto: string | null;
  // En que consiste el trabajo. Baja tal cual al proyecto.
  descripcion: string | null;

  cliente_empresa_id: string | null;
  cliente_contacto_id: string | null;
  cliente_final: string | null;

  buque: string | null;
  centro_costo_id: string | null;
  // Igual que en el proyecto: el formulario dejo de pedirlo en 0026 y la
  // columna queda con lo que tenia.
  alcance: string | null;

  moneda: Moneda;
  iva: Iva;
  estructura_tarifaria: EstructuraTarifaria;

  // Retirarla sin borrarla: deja de ofrecerse pero no se pierde.
  activa: boolean;
  notas: string | null;
  created_at: string;
  updated_at: string;
}

// La plantilla con el nombre de su empresa resuelto (vista de 0020).
export interface PlantillaListada extends Plantilla {
  compania: string | null;
  contacto: string | null;
  tarifas: number;
}

export interface PlantillaTarifa {
  id: string;
  plantilla_id: string;
  concepto: Concepto;
  detalle: string | null;
  unidad: Unidad;
  monto: number;
  orden: number;
  created_at: string;
}

// ── ZONAS Y EL MAPA (0025) ────────────────────────────────────────────────
//
// El maestro de lugares. Existe porque el lugar de un trabajo vivia en prosa
// —"en area Magallanes", "zona = Alfa"— y asi no hay mapa posible, ni forma de
// preguntar "cuanto trabajamos en Bahia Blanca" sin leer cada ficha.
//
// `lat` y `lon` pueden faltar: una zona sin posicion sirve igual para agrupar
// y para filtrar, y el mapa la muestra en una lista aparte en vez de
// tragarsela en silencio. Es lo que pasa hoy con Alfa, que nadie ubico
// todavia.
export type TipoZona = "puerto" | "zona_sts" | "area_offshore" | "otro";

export const TIPOS_ZONA: { id: TipoZona; label: string }[] = [
  { id: "puerto", label: "Puerto" },
  { id: "zona_sts", label: "Zona de STS" },
  { id: "area_offshore", label: "Area offshore" },
  { id: "otro", label: "Otro" },
];

export function etiquetaTipoZona(tipo: string): string {
  return TIPOS_ZONA.find((t) => t.id === tipo)?.label ?? tipo;
}

export interface Zona {
  id: string;
  nombre: string;
  tipo: TipoZona;
  // Grados decimales, negativos al sur y al oeste. O estan las dos o ninguna:
  // la base lo exige (zonas_posicion_completa).
  lat: number | null;
  lon: number | null;
  notas: string | null;
  activa: boolean;
  created_at: string;
  updated_at: string;
}

// Las tres categorias del mapa. Son las que pidio Silvestre: lo que podria
// pasar, lo que esta pasando y lo que ya paso.
//
// Un proyecto cancelado no es ninguna de las tres y no se dibuja: no es un
// lugar donde se trabajo.
export type CategoriaMapa = "oportunidad" | "en_curso" | "terminado";

export const CATEGORIAS_MAPA: {
  id: CategoriaMapa;
  label: string;
  // El color del punto en el mapa. Salen de la paleta de las etiquetas del
  // modulo, asi que el mapa y los badges dicen lo mismo con el mismo color.
  color: string;
  badge: string;
}[] = [
  // Amarillo lo posible, navy lo que esta pasando, verde lo hecho. El navy en
  // vez del celeste de la etiqueta `b-blue`, que es un turquesa y al lado del
  // verde de "terminado" se confunde de un vistazo.
  { id: "oportunidad", label: "Oportunidades", color: "#FBBC05", badge: "b-amber" },
  { id: "en_curso", label: "Proyectos en curso", color: "#002247", badge: "b-blue" },
  { id: "terminado", label: "Trabajos terminados", color: "#0E7A5F", badge: "b-green" },
];

// Un trabajo ubicado, listo para dibujar. Lo arma el servidor a partir de
// oportunidades y proyectos, y el mapa no necesita saber de donde salio cada
// uno mas alla de su categoria.
export type TrabajoEnElMapa = {
  id: string;
  categoria: CategoriaMapa;
  // Como se lo nombra en el globo: "PL-1-2026 · OceanPact Geo".
  nro: string | null;
  titulo: string;
  cliente: string | null;
  buque: string | null;
  valor: number;
  moneda: Moneda;
  cuando: string | null;
  // A donde va el link del globo.
  href: string;
  zona_id: string;
};

// ── EL DESGLOSE DEL VALOR ─────────────────────────────────────────────────
//
// El total solo no sirve para controlar. La planilla que se le manda al
// cliente muestra los renglones que lo forman, y con esos nombres:
//
//   TOTAL 1 DIAS               18.537,75
//   TOTAL OPERATIVO             3.522,18
//   TOTAL MOB/DEMOB            37.075,50
//   TOTAL                      59.135,43
//
// Esta funcion los devuelve para que la pantalla los muestre igual. Se apoya
// en los mismos montos que `calcularValor`, asi que la suma de los renglones
// es el total por construccion y no por coincidencia.
export type LineaDeCalculo = {
  label: string;
  // Los dias que se estan cobrando en ese renglon, cuando aplica.
  dias?: number;
  monto: number;
  // El renglon de cierre se muestra distinto.
  esTotal?: boolean;
  // Un renglon que NO entra en el total: va debajo, separado. Hoy solo la
  // comision del broker, que es plata que sale y no que entra.
  aparte?: boolean;
};

export function desgloseValor(
  tipo: EstructuraTarifaria,
  montos: Partial<Record<Concepto, number>>,
  dias: number | null
): LineaDeCalculo[] {
  const m = (c: Concepto) => Number(montos[c] ?? 0) || 0;
  const d = dias && dias > 0 ? dias : 0;
  const mobDesmob = m("movilizacion") + m("desmovilizacion");
  const lineas: LineaDeCalculo[] = [];

  if (tipo === "dia_garantizado") {
    lineas.push({ label: "Total 1 dias", dias: 1, monto: m("dia_garantizado") });
    const extra = Math.max(d - 1, 0);
    lineas.push({
      label: "Total operativo",
      dias: extra,
      monto: extra * m("tarifa_diferencial"),
    });
  } else if (tipo === "time_charter" || tipo === "broker") {
    lineas.push({ label: "Daily hire", dias: d, monto: m("tarifa_diaria") * d });
  } else {
    lineas.push({ label: "Lump sum", monto: m("lump_sum") });
  }

  lineas.push({ label: "Total mob/demob", monto: mobDesmob });
  lineas.push({
    label: "Total",
    monto: calcularValor(tipo, montos, dias),
    esTotal: true,
  });

  // Debajo del total y afuera de el: la comision no se le cobra al cliente.
  if (tipo === "broker") {
    lineas.push({
      label: "Total comision",
      dias: d,
      monto: comisionTotal(tipo, montos, dias),
      aparte: true,
    });
  }

  return lineas;
}

// ── FACTURACION Y COBRANZA (0028) ─────────────────────────────────────────
//
// Lo que se venia siguiendo en "REMOLCADORES - RESUMEN 2026.xlsx": el proyecto
// se adjudica, se trabaja, se factura y hay que cobrarlo.
//
// La factura cuelga del proyecto y un proyecto puede tener varias. Ademas
// puede apuntar a la salida que factura, cuando factura una sola: en el
// Golondrina cada viaje se factura entero, y en un survey de 48 dias se
// factura por mes sin que cada factura sea un viaje.
export interface Factura {
  id: string;
  proyecto_id: string;
  // La salida facturada, si la factura corresponde a una.
  operacion_id: string | null;

  nro_factura: string | null;
  // Cual de las empresas de Integra emite. Los remolcadores de PL Offshore los
  // factura Parana Logistica.
  empresa_facturadora: EmpresaPropia;

  fecha_emision: string;
  vencimiento: string | null;

  // El periodo que cubre la factura (0045). Opcional: las anteriores no lo tienen.
  periodo_desde: string | null;
  periodo_hasta: string | null;

  importe: number;
  // Lo que se le paga al broker por esta factura.
  comision: number;
  // El IVA de la factura, en su moneda (0053). Null = no se cargo; 0 = exenta.
  // El importe es neto: lo que se le reclama al cliente es importe + IVA.
  iva_importe: number | null;
  moneda: Moneda;

  // El cobro, uno por factura. Si hay moneda de cobro, esta cobrada: la base
  // exige que moneda y fecha esten las dos o ninguna.
  cobro_moneda: Moneda | null;
  cobro_fecha: string | null;
  // El TC al que se acordo pagar, y el del dia en que entro la plata.
  tc_pagado: number | null;
  tc_dia_cobro: number | null;

  notas: string | null;
  created_at: string;
  updated_at: string;
}

// La factura con lo que hace falta para leerla sin ir a buscar el proyecto
// (vista de 0028).
export interface FacturaListada extends Factura {
  nro_proyecto: string | null;
  proyecto: string;
  compania: string | null;
  cliente_final: string | null;
  buque: string | null;
  nro_operacion: string | null;
  salida: string | null;
  salida_desde: string | null;
  salida_hasta: string | null;
  neto: number;
}

// El estado no se guarda: se deduce. En la planilla era una formula que
// preguntaba si la columna "Cobrado" decia USD o ARS, pero ahi estaba escrito
// "Si", asi que ninguna factura cobrada contaba como cobrada y el tablero
// informaba 0% cobrado con 451.400 USD ya cobrados. Un dato calculado no puede
// contradecir al que lo origina si se calcula en un solo lugar.
export type EstadoFactura = "cobrada" | "en_plazo" | "vencida" | "sin_vencimiento";

export const ESTADOS_FACTURA: { id: EstadoFactura; label: string; color: string }[] = [
  { id: "cobrada", label: "Cobrada", color: "b-green" },
  { id: "en_plazo", label: "En plazo", color: "b-blue" },
  { id: "vencida", label: "Vencida", color: "b-red" },
  { id: "sin_vencimiento", label: "Sin vencimiento", color: "b-gray" },
];

export function estadoDeFactura(
  f: Pick<Factura, "cobro_moneda" | "vencimiento">,
  hoy: string
): EstadoFactura {
  if (f.cobro_moneda) return "cobrada";
  if (!f.vencimiento) return "sin_vencimiento";
  // Vence hoy todavia esta en plazo: el dia de vencimiento se puede cobrar.
  return f.vencimiento < hoy ? "vencida" : "en_plazo";
}

export function etiquetaFactura(estado: EstadoFactura): { label: string; color: string } {
  return ESTADOS_FACTURA.find((e) => e.id === estado) ?? ESTADOS_FACTURA[3];
}

// El neto es una resta y no se guarda: guardarla es dejar que se desincronice.
export function netoDeFactura(f: Pick<Factura, "importe" | "comision">): number {
  return Number(f.importe ?? 0) - Number(f.comision ?? 0);
}

// Cobrada en pesos: cuanta plata entro de verdad. El neto esta en la moneda de
// la factura —USD— y el TC pagado es el acordado para ese cobro.
export function totalEnPesos(f: Factura): number | null {
  if (f.cobro_moneda !== "ARS" || !f.tc_pagado) return null;
  return netoDeFactura(f) * Number(f.tc_pagado);
}

// Lo que se movio el tipo de cambio entre lo acordado y el dia del cobro.
export function difDeCambio(f: Factura): number | null {
  if (f.tc_pagado === null || f.tc_dia_cobro === null) return null;
  return Number(f.tc_dia_cobro) - Number(f.tc_pagado);
}

// ── EL CALCULO QUE SE LE MANDA AL CLIENTE (0032) ──────────────────────────
//
// Maximo arma una planilla por salida y la manda en PDF para que el cliente de
// el OK. Tiene tres bloques:
//
//   1 DIA LUMPSUM              la ventana de las primeras 24 h, cantidad 1,
//                              al precio del dia garantizado
//   OPERATIVO/STAND BY (PDPR)  lo que paso de las 24 h, con su ventana y su
//                              fraccion de dia, pro rata al diferencial
//   TOTAL MOB/DEMOB            movilizacion mas desmovilizacion
//
// El PDF de RAIZEN AGO2026 SEAWAYS BALBOA dice, para el 20/08 07:00 al 21/08
// 12:30: 18.537,75 + 3.522,18 (0,2292 dias) + 37.075,50 = 59.135,43. Esta
// funcion lo reproduce con los datos del modulo, al centavo.
export type TramoDelCalculo = {
  label: string;
  desde: string | null;
  hasta: string | null;
  dias: number;
  tarifa: number;
  monto: number;
};

export type CalculoParaElCliente = {
  tramos: TramoDelCalculo[];
  // Los renglones de cierre, con los nombres de la planilla.
  totales: { label: string; dias?: number; monto: number }[];
  total: number;
};

// Suma horas a un timestamp y devuelve otro timestamp ISO.
function masHoras(iso: string, horas: number): string {
  return new Date(new Date(iso).getTime() + horas * 3600 * 1000).toISOString();
}

export function calculoParaElCliente(
  tipo: EstructuraTarifaria,
  montos: Partial<Record<Concepto, number>>,
  inicio: string | null,
  fin: string | null
): CalculoParaElCliente {
  const m = (c: Concepto) => Number(montos[c] ?? 0) || 0;
  const dias = diasDeOperacion(inicio, fin) ?? 0;
  const mobDemob = m("movilizacion") + m("desmovilizacion");
  // Cuantos conceptos de mob/demob se cobraron: la planilla lo dice en el
  // renglon ("TOTAL MOB/DEMOB 2 DIAS").
  const cuantosMob = [m("movilizacion"), m("desmovilizacion")].filter((x) => x > 0).length;

  if (tipo === "dia_garantizado") {
    const finDelPrimerDia = inicio ? masHoras(inicio, 24) : null;
    const diasOperativos = Math.max(dias - 1, 0);

    const tramos: TramoDelCalculo[] = [
      {
        label: "1 dia lumpsum",
        desde: inicio,
        hasta: finDelPrimerDia,
        dias: 1,
        tarifa: m("dia_garantizado"),
        monto: m("dia_garantizado"),
      },
    ];

    if (diasOperativos > 0) {
      tramos.push({
        label: "Operativo / stand by (PDPR)",
        desde: finDelPrimerDia,
        hasta: fin,
        dias: diasOperativos,
        tarifa: m("tarifa_diferencial"),
        monto: diasOperativos * m("tarifa_diferencial"),
      });
    }

    return {
      tramos,
      totales: [
        { label: "Total 1 dias", dias: 1, monto: m("dia_garantizado") },
        {
          label: "Total operativo",
          dias: diasOperativos,
          monto: diasOperativos * m("tarifa_diferencial"),
        },
        {
          label: cuantosMob > 0 ? `Total mob/demob ${cuantosMob} dias` : "Total mob/demob",
          monto: mobDemob,
        },
      ],
      total: calcularValor(tipo, montos, dias),
    };
  }

  // Los otros tipos no tienen la planilla de STS, asi que el documento sale
  // con el desglose que les corresponde y los mismos renglones de cierre.
  const lineas = desgloseValor(tipo, montos, dias);
  return {
    tramos: lineas
      .filter((l) => !l.esTotal && !l.aparte)
      .map((l) => ({
        label: l.label,
        desde: l.dias !== undefined ? inicio : null,
        hasta: l.dias !== undefined ? fin : null,
        dias: l.dias ?? 0,
        tarifa: l.dias && l.dias > 0 ? l.monto / l.dias : l.monto,
        monto: l.monto,
      })),
    totales: lineas
      .filter((l) => !l.esTotal && !l.aparte)
      .map((l) => ({ label: `Total ${l.label.toLowerCase()}`, dias: l.dias, monto: l.monto })),
    total: calcularValor(tipo, montos, dias),
  };
}

// ------------------------------------------------------------
// El maestro de buques, o la lista de tonelaje (0036)
//
// Existe por lo mismo que el maestro de zonas: hasta ahora el buque de un
// trabajo era texto libre, y el tonelaje que se puede ofrecer vivia en trece
// PDFs en OneDrive. La tabla tiene muchas columnas porque una lista de
// tonelaje es una ficha tecnica; el criterio de que quedo en columna y que
// quedo en texto esta escrito en la migracion.
// ------------------------------------------------------------
export type TipoBuque = "remolcador" | "ahts" | "aht" | "osv" | "psv" | "otro";

export const TIPOS_BUQUE: { id: TipoBuque; label: string }[] = [
  { id: "remolcador", label: "Remolcador" },
  { id: "ahts", label: "AHTS" },
  { id: "aht", label: "AHT" },
  { id: "osv", label: "OSV" },
  { id: "psv", label: "PSV" },
  { id: "otro", label: "Otro" },
];

export function etiquetaTipoBuque(tipo: string): string {
  return TIPOS_BUQUE.find((t) => t.id === tipo)?.label ?? tipo;
}

// Que tiene que ver PL con el buque. Es lo primero que se pregunta al mirar
// la lista, asi que es como se agrupa la pantalla.
export type RelacionBuque = "propio" | "gestionado" | "terceros";

export const RELACIONES_BUQUE: { id: RelacionBuque; label: string; sub: string }[] = [
  { id: "propio", label: "Flota propia", sub: "Los buques de PL Offshore." },
  {
    id: "gestionado",
    label: "Brokereados",
    sub: "Los que PL coloco o administra: el fletamento lo negocio PL y cobra comision.",
  },
  {
    id: "terceros",
    label: "Tonelaje de terceros",
    sub: "Lo que hay en el mercado y se puede ofrecer. De aca sale la respuesta cuando un cliente pregunta que buque hay para un trabajo.",
  },
];

export function etiquetaRelacionBuque(relacion: string): string {
  return RELACIONES_BUQUE.find((r) => r.id === relacion)?.label ?? relacion;
}

export type EstadoComercialBuque =
  | "en_venta"
  | "disponible"
  | "contratado"
  | "fuera_de_servicio";

export const ESTADOS_BUQUE: { id: EstadoComercialBuque; label: string; badge: string }[] = [
  { id: "en_venta", label: "En venta", badge: "b-amber" },
  { id: "disponible", label: "Disponible", badge: "b-green" },
  { id: "contratado", label: "Contratado", badge: "b-blue" },
  { id: "fuera_de_servicio", label: "Fuera de servicio", badge: "b-red" },
];

export function estadoBuque(estado: string | null) {
  return ESTADOS_BUQUE.find((e) => e.id === estado) ?? null;
}

export interface Buque {
  id: string;
  nombre: string;
  tipo: TipoBuque;
  relacion: RelacionBuque;
  estado_comercial: EstadoComercialBuque | null;

  propietario: string | null;
  operador: string | null;
  broker: string | null;

  bandera: string | null;
  puerto_registro: string | null;
  imo: string | null;

  anio: number | null;
  astillero: string | null;
  diseno: string | null;

  clasificadora: string | null;
  notacion_clase: string | null;
  // Texto y no booleano: la diferencia entre DP1, DP2 y "tenia DP2 y el
  // armador bajo la notacion" es justamente lo que se quiere leer.
  dp: string | null;

  loa_m: number | null;
  manga_m: number | null;
  puntal_m: number | null;
  calado_m: number | null;
  gt: number | null;
  nt: number | null;
  dwt_t: number | null;

  bollard_pull_t: number | null;
  potencia_kw: number | null;
  velocidad_kn: number | null;
  motores: string | null;
  propulsion: string | null;
  thrusters: string | null;

  winches: string | null;
  grua: string | null;
  fifi: string | null;
  acomodacion: number | null;
  tanques: string | null;

  precio_pedido: number | null;
  precio_moneda: "USD" | "EUR" | null;
  disponibilidad: string | null;
  // Texto y no date: las fichas dicen "Aug 2026", "1/2031" y "2029". Pasarlo
  // a fecha obligaria a inventar un dia.
  proxima_seca: string | null;

  fuente: string | null;
  notas: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

// Numeros de ficha tecnica: 73.5 se lee "73,5" y 4000 se lee "4.000", pero
// 73.50 no se lee "73,50" en una eslora. Se muestran sin ceros de relleno.
export function medida(valor: number | null, unidad = ""): string {
  if (valor === null || valor === undefined) return "—";
  const n = Number(valor);
  const texto = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
  return unidad ? `${texto} ${unidad}` : texto;
}

// El precio de un buque se habla en millones, y asi lo escriben las ofertas:
// "EUR 10.8 M AIWI".
export function precioBuque(b: Buque): string | null {
  if (b.precio_pedido === null) return null;
  const millones = Number(b.precio_pedido) / 1_000_000;
  const texto = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(millones);
  return `${b.precio_moneda ?? ""} ${texto} M`.trim();
}

// ------------------------------------------------------------
// Los contactos del mailing list de Broker (0037)
//
// Son 431 armadores, brokers y operadores de 32 paises: la lista a la que se
// le ofrece el tonelaje. Ojo con como esta armada la planilla de origen —el
// nombre salio de partir el usuario del mail— asi que 180 de los 431 no
// tienen apellido ni empresa. El mail y el dominio estan siempre.
// ------------------------------------------------------------
export interface BrokerContacto {
  id: string;
  email: string;
  nombre: string | null;
  apellido: string | null;
  empresa: string | null;
  pais: string | null;
  // Esta siempre, tambien donde la empresa quedo vacia, asi que es por donde
  // se agrupan esas.
  dominio: string | null;
  notas: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

// Como se lo nombra en pantalla. Si no hay nombre, el mail: es lo unico que
// siempre esta, y es mejor que un guion.
export function nombreContacto(c: BrokerContacto): string {
  const armado = [c.nombre, c.apellido].filter(Boolean).join(" ").trim();
  return armado === "" ? c.email : armado;
}

// La empresa, o el dominio cuando la planilla no la pudo deducir. El dominio
// se muestra distinto —entre parentesis— para que no se confunda con un dato
// cargado a mano.
export function empresaContacto(c: BrokerContacto): string {
  if (c.empresa) return c.empresa;
  return c.dominio ? `(${c.dominio})` : "—";
}

// Reparto de la comision de broker (0047)
export interface ProyectoParticipacion {
  id: string;
  proyecto_id: string;
  socio: "PL" | "MMG" | "HF";
  usd_por_dia: number;
}

export interface BrokerMovimiento {
  id: string;
  proyecto_id: string;
  socio: "MMG" | "HF";
  tipo: "pago" | "pago_por_cuenta" | "factura";
  fecha: string;
  importe: number;
  moneda: string;
  referencia: string | null;
  notas: string | null;
}
