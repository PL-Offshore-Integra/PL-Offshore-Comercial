"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { resolverCliente } from "@/lib/clienteResolver";
import { resolverZona } from "@/lib/zonas";
import { aTimestamp } from "@/lib/fechas";
import { createClient } from "@/lib/supabase/server";
import { estructuraValida, sumaAcordada, type Concepto } from "@/lib/types";

type Cliente = Awaited<ReturnType<typeof createClient>>;

function str(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  if (typeof value !== "string" || value.trim() === "") return null;
  return value.trim();
}

function numOrNull(valor: FormDataEntryValue | undefined): number | null {
  if (typeof valor !== "string" || valor.trim() === "") return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

// El valor acordado no se toma del formulario: se recalcula con la misma
// funcion que usa la pantalla para mostrarlo en vivo, igual que en
// oportunidades y en salidas.
//
// Es la suma de las tarifas del tipo de contratacion, sin multiplicar por
// dias: un proyecto no tiene dias. Ver `sumaAcordada` (0026).
function valorAcordado(formData: FormData): number {
  const tipo = estructuraValida(str(formData, "estructura_tarifaria"));

  const conceptos = formData.getAll("tarifa_concepto");
  const montos = formData.getAll("tarifa_monto");
  const mapa: Partial<Record<Concepto, number>> = {};
  conceptos.forEach((c, i) => {
    const concepto = String(c ?? "").trim() as Concepto;
    if (concepto) mapa[concepto] = numOrNull(montos[i]) ?? 0;
  });

  return sumaAcordada(tipo, mapa);
}

// Lo que el formulario del proyecto puede escribir.
//
// La empresa que contrata NO esta aca, y sale de dos lugares distintos segun
// el origen del proyecto: si vino de una oportunidad se copia de ella y
// despues no se cambia, y si se cargo desde cero lo resuelve
// `resolverCliente()` con lo que eligio el desplegable. Ver
// `clienteDelProyecto()`.
function fields(formData: FormData) {
  return {
    nombre: str(formData, "nombre") ?? "",
    // El cliente final si esta aca, a diferencia de la empresa que contrata:
    // no es la identidad del cliente, es un dato del trabajo, y se termina de
    // saber al firmar.
    cliente_final: str(formData, "cliente_final"),
    buque: str(formData, "buque"),
    centro_costo_id: str(formData, "centro_costo_id"),
    descripcion: str(formData, "descripcion"),
    // El alcance en una linea para el track record, en los dos idiomas (0031).
    scope_es: str(formData, "scope_es"),
    scope_en: str(formData, "scope_en"),
    // Cabecera del hire statement (0048).
    cp_fecha: str(formData, "cp_fecha"),
    charter_party: str(formData, "charter_party"),
    consideraciones_especiales: str(formData, "consideraciones_especiales"),
    hire_condicion: str(formData, "hire_condicion"),
    inicio_servicio: str(formData, "inicio_servicio"),
    // `alcance` no esta: el casillero salio del formulario en 0026 —repetia lo
    // que ya dice la descripcion— y la columna se deja con lo que tenga.
    // Mandarla igual borraria lo que hay en las filas viejas.
    // Donde se hace el trabajo (0025): es lo que lo pone en el mapa. La
    // palabra "zona" aca es el lugar; nada que ver con la zona horaria de las
    // fechas de abajo. No sale de aca sino de resolverZona(), que ademas
    // puede tener que crear el lugar antes de poder devolver el FK.

    // Con hora desde 0022. Sin zona explicita Postgres las tomaria como UTC
    // y se correrian tres horas, igual que pasaba con las salidas.
    fecha_inicio_estimada: aTimestamp(str(formData, "fecha_inicio_estimada")),
    fecha_fin_estimada: aTimestamp(str(formData, "fecha_fin_estimada")),

    moneda: str(formData, "moneda") ?? "USD",
    iva: str(formData, "iva") ?? "21",
    estructura_tarifaria: estructuraValida(str(formData, "estructura_tarifaria")),
    valor: valorAcordado(formData),

    estado: str(formData, "estado") ?? "por_arrancar",
    notas: str(formData, "notas"),
  };
}

// De donde sale el cliente del proyecto, segun su origen.
//
//   Con oportunidad  se copia de ella, leida de la base y no del formulario:
//                    es el origen del proyecto y no algo que se pueda tipear.
//                    Ademas se valida que este ganada y que no tenga ya un
//                    proyecto.
//   Sin oportunidad  lo resuelve el maestro de clientes, igual que en una
//                    oportunidad nueva: la empresa puede ser una existente o
//                    una que se crea en el momento.
//
// El segundo caso existe porque no todo trabajo pasa por el embudo comercial.
// Hay clientes con los que se viene trabajando desde hace anios y sin contrato
// firmado: cuando llega el trabajo no hay ninguna oportunidad que ganar, hay
// un proyecto que arranca.
async function clienteDelProyecto(
  supabase: Cliente,
  oportunidadId: string | null,
  formData: FormData
) {
  if (!oportunidadId) {
    const c = await resolverCliente(supabase, formData);
    // La tabla de proyectos guarda solo la compania y el nombre del contacto;
    // el mail y el telefono viven en el maestro de clientes.
    return {
      oportunidad_id: null,
      cliente_empresa_id: c.cliente_empresa_id,
      cliente_contacto_id: c.cliente_contacto_id,
      compania: c.compania,
      contacto: c.contacto,
    };
  }

  const { data: opp, error } = await supabase
    .from("oportunidades")
    .select("cliente_empresa_id, cliente_contacto_id, compania, contacto, estado")
    .eq("id", oportunidadId)
    .single();
  if (error) throw new Error(error.message);

  // Se valida contra `estado` y no contra `estadio`: los nueve estadios
  // quedaron atras en 0013 y la app no los escribe mas, asi que la version
  // vieja de este chequeo rechazaba toda oportunidad ganada. Desde 0016 el
  // valor es 'adjudicado'.
  if (opp.estado !== "adjudicado") {
    throw new Error("Solo una oportunidad adjudicada se convierte en proyecto.");
  }

  const { data: yaHay } = await supabase
    .from("proyectos")
    .select("id")
    .eq("oportunidad_id", oportunidadId)
    .maybeSingle();
  if (yaHay) throw new Error("Esta oportunidad ya tiene un proyecto.");

  return {
    oportunidad_id: oportunidadId,
    cliente_empresa_id: opp.cliente_empresa_id,
    cliente_contacto_id: opp.cliente_contacto_id,
    compania: opp.compania,
    contacto: opp.contacto,
  };
}

// ------------------------------------------------------------
// Alta: desde una oportunidad ganada, o desde cero
// ------------------------------------------------------------
export async function crearProyecto(formData: FormData) {
  const supabase = await createClient();

  const oportunidadId = str(formData, "oportunidad_id");
  const datos = { ...fields(formData), ...(await resolverZona(supabase, formData)) };
  if (!datos.nombre) throw new Error("El proyecto necesita un nombre.");

  const cliente = await clienteDelProyecto(supabase, oportunidadId, formData);

  const { data, error } = await supabase
    .from("proyectos")
    .insert({ ...datos, ...cliente })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  await guardarTarifas(supabase, data.id, formData);

  revalidatePath("/proyectos");
  revalidatePath("/oportunidades");
  redirect(`/proyectos/${data.id}`);
}

export async function actualizarProyecto(id: string, formData: FormData) {
  const supabase = await createClient();
  const datos = { ...fields(formData), ...(await resolverZona(supabase, formData)) };
  if (!datos.nombre) throw new Error("El proyecto necesita un nombre.");

  // El cliente solo se toca en un proyecto sin oportunidad de origen. Si hay
  // origen, el cliente se corrige en la oportunidad y de ahi baja; editarlo
  // aca dejaria las dos pantallas diciendo cosas distintas.
  //
  // El origen se lee de la base y no del formulario, que es lo que hace que
  // esto sea una regla y no una sugerencia: un POST armado a mano no puede
  // cambiarle el cliente a un proyecto que vino de una oportunidad.
  const { data: actual, error: eLeer } = await supabase
    .from("proyectos")
    .select("oportunidad_id")
    .eq("id", id)
    .single();
  if (eLeer) throw new Error(eLeer.message);

  const cliente = actual.oportunidad_id
    ? {}
    : await clienteDelProyecto(supabase, null, formData);

  const { error } = await supabase
    .from("proyectos")
    .update({ ...datos, ...cliente, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);

  await guardarTarifas(supabase, id, formData);

  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/${id}`);
  redirect("/proyectos");
}

export async function borrarProyecto(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("proyectos").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/proyectos");
  redirect("/proyectos");
}

// ------------------------------------------------------------
// Tarifas · mismo criterio que en oportunidades: se borran y se
// reinsertan, que son pocas filas y evita llevar la cuenta de cual se
// edito y cual se saco.
// ------------------------------------------------------------
async function guardarTarifas(supabase: Cliente, id: string, formData: FormData) {
  const conceptos = formData.getAll("tarifa_concepto");
  const detalles = formData.getAll("tarifa_detalle");
  const unidades = formData.getAll("tarifa_unidad");
  const montos = formData.getAll("tarifa_monto");

  const filas = conceptos
    .map((concepto, i) => ({
      proyecto_id: id,
      concepto: String(concepto ?? "").trim(),
      detalle: String(detalles[i] ?? "").trim() || null,
      unidad: String(unidades[i] ?? "global"),
      monto: numOrNull(montos[i]),
      orden: i,
    }))
    .filter((f) => f.concepto !== "" && f.monto !== null);

  const { error: eDel } = await supabase
    .from("proyecto_tarifas")
    .delete()
    .eq("proyecto_id", id);
  if (eDel) throw new Error(eDel.message);

  if (filas.length) {
    const { error } = await supabase.from("proyecto_tarifas").insert(filas);
    if (error) throw new Error(error.message);
  }
}

// ------------------------------------------------------------
// Contrato y adendas (0043)
//
// El primer periodo de un proyecto es el contrato original; los siguientes,
// adendas en orden. La tarifa y las fechas con hora vienen del formulario.
// ------------------------------------------------------------

export async function crearPeriodo(proyectoId: string, formData: FormData) {
  const supabase = await createClient();

  const desde = aTimestamp(String(formData.get("desde") ?? "") || null);
  const hasta = aTimestamp(String(formData.get("hasta") ?? "") || null);
  if (!desde) throw new Error("Falta la fecha de inicio del periodo.");
  if (hasta && Date.parse(hasta) <= Date.parse(desde)) {
    throw new Error("El periodo termina antes de empezar.");
  }

  const { data: previos, error: eLee } = await supabase
    .from("proyecto_periodos")
    .select("orden")
    .eq("proyecto_id", proyectoId);
  if (eLee) throw new Error(eLee.message);
  const hayOriginal = (previos ?? []).length > 0;
  const orden = Math.max(0, ...(previos ?? []).map((p: { orden: number }) => p.orden)) + 1;

  const tarifa = String(formData.get("tarifa_diaria") ?? "").trim();
  const referencia = String(formData.get("referencia") ?? "").trim();
  const notas = String(formData.get("notas") ?? "").trim();
  const firmado = String(formData.get("firmado_el") ?? "").trim();

  const { error } = await supabase.from("proyecto_periodos").insert({
    proyecto_id: proyectoId,
    orden,
    tipo: hayOriginal ? "adenda" : "contrato",
    referencia: referencia || null,
    desde,
    hasta,
    tarifa_diaria: tarifa === "" ? null : Number(tarifa),
    firmado_el: firmado || null,
    notas: notas || null,
  });
  if (error) throw new Error(error.message);

  revalidatePath(`/proyectos/${proyectoId}`);
}

export async function borrarPeriodo(proyectoId: string, periodoId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("proyecto_periodos").delete().eq("id", periodoId);
  if (error) throw new Error(error.message);
  revalidatePath(`/proyectos/${proyectoId}`);
}

// ------------------------------------------------------------
// Documentacion · el contrato firmado y el resto
//
// Mismo bucket privado y misma mecanica que los adjuntos de oportunidad: la
// ruta se arma con un uuid y el nombre original queda en la fila.
// ------------------------------------------------------------

export async function borrarAdjuntoProyecto(id: string, adjuntoId: string, path: string) {
  const supabase = await createClient();

  const { error: eDel } = await supabase
    .from("proyecto_adjuntos")
    .delete()
    .eq("id", adjuntoId);
  if (eDel) throw new Error(eDel.message);

  const { error } = await supabase.storage.from("comercial").remove([path]);
  if (error) console.error("No se pudo borrar el archivo del bucket:", error.message);

  revalidatePath(`/proyectos/${id}`);
}
