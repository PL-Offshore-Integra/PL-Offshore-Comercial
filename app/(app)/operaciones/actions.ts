"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { aTimestamp } from "@/lib/fechas";
import { createClient } from "@/lib/supabase/server";
import { resolverZona } from "@/lib/zonas";
import { EXTRAS } from "@/lib/renglones";
import {
  calcularValor,
  comisionTotal,
  diasDeOperacion,
  estadoDeSalida,
  estructuraValida,
  type Concepto,
} from "@/lib/types";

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

// El <input type="datetime-local"> manda "aaaa-mm-ddThh:mm" sin zona, y sin
// zona Postgres asume UTC: 07:00 se guardaba como 07:00 UTC y el navegador la
// mostraba como 04:00. La zona la fija `aTimestamp`, en un solo lugar.
function fechaHora(formData: FormData, key: string): string | null {
  return aTimestamp(str(formData, key));
}

// El valor de la salida no se toma del formulario: se recalcula con la misma
// funcion que usa la pantalla para mostrarlo en vivo. Asi lo que se ve y lo
// que se guarda no pueden separarse, y un valor mandado a mano no entra.
//
// Los dias tampoco se escriben: salen de las dos fechas con sus horas, que es
// lo que hace que una salida de 29 horas se cobre como 1.21 dias.
function valorDeLaSalida(formData: FormData, inicio: string | null, fin: string | null): number {
  const tipo = estructuraValida(str(formData, "estructura_tarifaria"));
  const dias = diasDeOperacion(inicio, fin);
  return calcularValor(tipo, montosDelFormulario(formData), dias);
}

// La comision del broker por esta salida: dias × comision. Es donde la
// comision se devenga de verdad, porque es donde hay fechas (0024). Da 0 en
// cualquier otro tipo de contratacion.
function comisionDeLaSalida(
  formData: FormData,
  inicio: string | null,
  fin: string | null
): number {
  const tipo = estructuraValida(str(formData, "estructura_tarifaria"));
  const dias = diasDeOperacion(inicio, fin);
  return comisionTotal(tipo, montosDelFormulario(formData), dias);
}

function montosDelFormulario(formData: FormData): Partial<Record<Concepto, number>> {
  const conceptos = formData.getAll("tarifa_concepto");
  const montos = formData.getAll("tarifa_monto");
  const mapa: Partial<Record<Concepto, number>> = {};
  conceptos.forEach((c, i) => {
    const concepto = String(c ?? "").trim() as Concepto;
    if (concepto) mapa[concepto] = numOrNull(montos[i]) ?? 0;
  });
  return mapa;
}

// Lo que el formulario de la operacion puede escribir.
//
// `proyecto_id` no esta aca: se fija al crear y no se cambia despues. Mover
// una salida a otro proyecto no es una edicion, es otra salida.
function fields(formData: FormData) {
  const inicio = fechaHora(formData, "fecha_inicio");
  const fin = fechaHora(formData, "fecha_fin");

  return {
    nombre: str(formData, "nombre") ?? "",
    buque: str(formData, "buque"),
    centro_costo_id: str(formData, "centro_costo_id"),
    cliente_final: str(formData, "cliente_final"),
    // La zona sale del maestro (0027). La columna vieja `zona`, de texto
    // libre, no esta aca: el formulario dejo de mandarla y se queda con lo que
    // tenga. Mandarla igual borraria el texto de las salidas viejas. El id no
    // sale de aca sino de resolverZona(), que ademas puede tener que crear el
    // lugar antes de poder devolver el FK.
    buque_madre: str(formData, "buque_madre"),
    // El tercer buque del STS: el que recibe (0021).
    alijador: str(formData, "alijador"),

    fecha_inicio: inicio,
    fecha_fin: fin,

    moneda: str(formData, "moneda") === "ARS" ? "ARS" : "USD",
    iva: str(formData, "iva") === "exento" ? "exento" : "21",
    estructura_tarifaria: estructuraValida(str(formData, "estructura_tarifaria")),
    valor: valorDeLaSalida(formData, inicio, fin),
    comision_total: comisionDeLaSalida(formData, inicio, fin),

    // El estado se deduce de las fechas; lo unico manual es cancelar. Lo que se
    // guarda es un respaldo: las pantallas lo recalculan con estadoDeSalida().
    estado: estadoDeSalida({
      estado: formData.get("cancelada") ? "cancelada" : null,
      fecha_inicio: inicio,
      fecha_fin: fin,
    }),
    comentarios: str(formData, "comentarios"),
  };
}

export async function crearOperacion(formData: FormData) {
  const supabase = await createClient();

  const proyectoId = str(formData, "proyecto_id");
  if (!proyectoId) throw new Error("La operacion necesita un proyecto.");

  const datos = { ...fields(formData), ...(await resolverZona(supabase, formData)) };
  if (!datos.nombre) throw new Error("La operacion necesita un nombre.");
  if (datos.fecha_inicio && datos.fecha_fin && datos.fecha_fin <= datos.fecha_inicio) {
    throw new Error("La fecha de fin tiene que ser posterior a la de inicio.");
  }

  // Que el proyecto exista se valida contra la base: el id viene de un campo
  // oculto del formulario.
  const { error: eProy } = await supabase
    .from("proyectos")
    .select("id")
    .eq("id", proyectoId)
    .single();
  if (eProy) throw new Error("No se encontro el proyecto de la operacion.");

  const { data, error } = await supabase
    .from("operaciones")
    .insert({ ...datos, proyecto_id: proyectoId })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  await guardarTarifas(supabase, data.id, formData);

  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/${proyectoId}`);
  redirect(`/proyectos/${proyectoId}/operaciones/${data.id}`);
}

export async function actualizarOperacion(id: string, formData: FormData) {
  const supabase = await createClient();

  const datos = { ...fields(formData), ...(await resolverZona(supabase, formData)) };
  if (!datos.nombre) throw new Error("La operacion necesita un nombre.");
  if (datos.fecha_inicio && datos.fecha_fin && datos.fecha_fin <= datos.fecha_inicio) {
    throw new Error("La fecha de fin tiene que ser posterior a la de inicio.");
  }

  const { data: previa, error: eLeer } = await supabase
    .from("operaciones")
    .select("proyecto_id")
    .eq("id", id)
    .single();
  if (eLeer) throw new Error(eLeer.message);

  const { error } = await supabase
    .from("operaciones")
    .update({ ...datos, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error(error.message);

  await guardarTarifas(supabase, id, formData);

  // Una salida con renglones (un hire statement) vale lo que suman sus
  // renglones, no lo que da el calculo de tarifas: sin esto, editar el nombre
  // de un statement le pisaria el valor.
  await recalcularValorDeRenglones(supabase, id);

  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/${previa.proyecto_id}`);
  redirect(`/proyectos/${previa.proyecto_id}`);
}

// El valor de la salida es la suma de los importes de sus renglones, que
// calcula la base (0044). Se lee de vuelta lo que la base calculo en vez de
// repetir la cuenta aca, asi no pueden diferir ni en un centavo. Sin renglones
// no toca nada: la salida sigue valiendo lo que ya valia.
async function recalcularValorDeRenglones(supabase: Cliente, operacionId: string) {
  const { data, error } = await supabase
    .from("operacion_renglones")
    .select("importe")
    .eq("operacion_id", operacionId);
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return;

  const total =
    Math.round(data.reduce((a, r) => a + Number(r.importe ?? 0), 0) * 100) / 100;
  const { error: eUpd } = await supabase
    .from("operaciones")
    .update({ valor: total })
    .eq("id", operacionId);
  if (eUpd) throw new Error(eUpd.message);
}

// Lo que el formulario de un hire statement manda, ya validado: las fechas
// y los renglones. Lo usan crear y editar para que no puedan diferir.
function leerHireStatement(formData: FormData) {
  const desde = fechaHora(formData, "hire_desde");
  const hasta = fechaHora(formData, "hire_hasta");
  const precioHire = numOrNull(formData.get("hire_precio") ?? undefined);
  if (!desde || !hasta) throw new Error("Faltan las fechas del hire.");
  if (hasta <= desde) throw new Error("La fecha de fin tiene que ser posterior a la de inicio.");
  if (precioHire === null) throw new Error("Falta la tarifa diaria del hire.");

  const renglones: {
    concepto: string;
    detalle: string | null;
    desde: string | null;
    hasta: string | null;
    cantidad: number | null;
    unidad: string | null;
    precio_unitario: number;
  }[] = [
    {
      concepto: "hire",
      detalle: str(formData, "hire_detalle"),
      desde,
      hasta,
      cantidad: null,
      unidad: "dia",
      precio_unitario: precioHire,
    },
  ];
  for (const e of EXTRAS) {
    if (formData.get(`usa_${e.concepto}`) === null) continue;
    const precio = numOrNull(formData.get(`${e.concepto}_precio`) ?? undefined);
    const cantidad =
      e.unidad === "global" ? 1 : numOrNull(formData.get(`${e.concepto}_cantidad`) ?? undefined);
    if (precio === null || cantidad === null) {
      throw new Error(`Falta la cantidad o el precio de "${e.label}".`);
    }
    renglones.push({
      concepto: e.concepto,
      detalle: str(formData, `${e.concepto}_detalle`),
      desde: null,
      hasta: null,
      cantidad,
      unidad: e.unidad,
      precio_unitario: precio,
    });
  }

  return { desde, hasta, renglones };
}

// Un hire statement nuevo: una salida del proyecto con sus renglones. El hire
// siempre va; lo demas, solo si se lo tildo. Hereda del proyecto lo que la
// salida de un time charter hereda siempre: buque, cliente, moneda, IVA, zona.
export async function crearHireStatement(formData: FormData) {
  const supabase = await createClient();

  const proyectoId = str(formData, "proyecto_id");
  if (!proyectoId) throw new Error("El statement necesita un proyecto.");
  const nombre = str(formData, "nombre");
  if (!nombre) throw new Error("El statement necesita un nombre.");

  const { desde, hasta, renglones } = leerHireStatement(formData);

  const { data: proy, error: eProy } = await supabase
    .from("proyectos")
    .select("id, buque, cliente_final, moneda, iva, zona_id, estructura_tarifaria")
    .eq("id", proyectoId)
    .single();
  if (eProy || !proy) throw new Error("No se encontro el proyecto del statement.");

  const { data: op, error: eOp } = await supabase
    .from("operaciones")
    .insert({
      proyecto_id: proyectoId,
      nombre,
      buque: proy.buque,
      cliente_final: proy.cliente_final,
      zona_id: proy.zona_id,
      fecha_inicio: desde,
      fecha_fin: hasta,
      moneda: proy.moneda,
      iva: proy.iva,
      estructura_tarifaria: proy.estructura_tarifaria,
      valor: 0,
      comision_total: 0,
      estado: new Date(desde) > new Date() ? "planificada" : "en_curso",
    })
    .select("id")
    .single();
  if (eOp) throw new Error(eOp.message);

  const { error: eRen } = await supabase
    .from("operacion_renglones")
    .insert(renglones.map((r, i) => ({ ...r, operacion_id: op.id, orden: i })));
  if (eRen) {
    // Una salida sin sus renglones valdria cero y nadie sabria por que.
    await supabase.from("operaciones").delete().eq("id", op.id);
    throw new Error(eRen.message);
  }

  await recalcularValorDeRenglones(supabase, op.id);

  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/${proyectoId}`);
  // Al crearlo se abre el documento, listo para exportar.
  redirect(`/proyectos/${proyectoId}/operaciones/${op.id}/hire-statement`);
}

// Editar un hire statement ya creado: se cambia el nombre, las fechas y los
// renglones. Los renglones se borran y se reinsertan (son pocos), y el valor
// se recalcula de lo que la base suma, igual que al crear.
export async function actualizarHireStatement(operacionId: string, formData: FormData) {
  const supabase = await createClient();

  const nombre = str(formData, "nombre");
  if (!nombre) throw new Error("El statement necesita un nombre.");
  const { desde, hasta, renglones } = leerHireStatement(formData);

  const { data: previa, error: eLeer } = await supabase
    .from("operaciones")
    .select("proyecto_id, estado")
    .eq("id", operacionId)
    .single();
  if (eLeer || !previa) throw new Error("No se encontro el statement.");

  // Los renglones viejos se guardan antes de borrarlos, para devolverlos si
  // la reinsercion falla: un statement sin renglones valdria cero.
  const { data: viejos, error: eViejos } = await supabase
    .from("operacion_renglones")
    .select("concepto, detalle, desde, hasta, cantidad, unidad, precio_unitario, orden")
    .eq("operacion_id", operacionId);
  if (eViejos) throw new Error(eViejos.message);

  const { error: eBorrar } = await supabase
    .from("operacion_renglones")
    .delete()
    .eq("operacion_id", operacionId);
  if (eBorrar) throw new Error(eBorrar.message);

  const { error: eRen } = await supabase
    .from("operacion_renglones")
    .insert(renglones.map((r, i) => ({ ...r, operacion_id: operacionId, orden: i })));
  if (eRen) {
    if (viejos && viejos.length) {
      await supabase.from("operacion_renglones").insert(viejos.map((v) => ({ ...v, operacion_id: operacionId })));
    }
    throw new Error(eRen.message);
  }

  const { error: eOp } = await supabase
    .from("operaciones")
    .update({
      nombre,
      fecha_inicio: desde,
      fecha_fin: hasta,
      updated_at: new Date().toISOString(),
    })
    .eq("id", operacionId);
  if (eOp) throw new Error(eOp.message);

  await recalcularValorDeRenglones(supabase, operacionId);

  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/${previa.proyecto_id}`);
  redirect(`/proyectos/${previa.proyecto_id}/operaciones/${operacionId}/hire-statement`);
}

export async function borrarOperacion(id: string) {
  const supabase = await createClient();

  const { data: previa, error: eLeer } = await supabase
    .from("operaciones")
    .select("proyecto_id")
    .eq("id", id)
    .single();
  if (eLeer) throw new Error(eLeer.message);

  const { error } = await supabase.from("operaciones").delete().eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/proyectos");
  revalidatePath(`/proyectos/${previa.proyecto_id}`);
  redirect(`/proyectos/${previa.proyecto_id}`);
}

// ------------------------------------------------------------
// Tarifas · mismo criterio que en oportunidades y proyectos: se borran y
// se reinsertan, que son pocas filas y evita llevar la cuenta de cual se
// edito y cual se saco.
// ------------------------------------------------------------
async function guardarTarifas(supabase: Cliente, id: string, formData: FormData) {
  const conceptos = formData.getAll("tarifa_concepto");
  const detalles = formData.getAll("tarifa_detalle");
  const unidades = formData.getAll("tarifa_unidad");
  const montos = formData.getAll("tarifa_monto");

  const filas = conceptos
    .map((concepto, i) => ({
      operacion_id: id,
      concepto: String(concepto ?? "").trim(),
      detalle: String(detalles[i] ?? "").trim() || null,
      unidad: String(unidades[i] ?? "global"),
      monto: numOrNull(montos[i]),
      orden: i,
    }))
    .filter((f) => f.concepto !== "" && f.monto !== null);

  const { error: eDel } = await supabase
    .from("operacion_tarifas")
    .delete()
    .eq("operacion_id", id);
  if (eDel) throw new Error(eDel.message);

  if (filas.length) {
    const { error } = await supabase.from("operacion_tarifas").insert(filas);
    if (error) throw new Error(error.message);
  }
}

// ------------------------------------------------------------
// Documentacion de la salida
//
// Mismo bucket privado y misma mecanica que el resto. `clase` separa los dos
// documentos que se le mandan al cliente por cada salida: el calculo de la
// tarifa y el statement of facts.
// ------------------------------------------------------------

// La orden de compra del cliente para este hire statement (0051). Numero y
// fecha en que llego; el PDF va aparte, como adjunto de clase "oc". Vacio los
// dos campos = se borra la OC.
export async function guardarOrdenDeCompra(
  operacionId: string,
  proyectoId: string,
  formData: FormData
) {
  const supabase = await createClient();
  const numero = str(formData, "oc_numero");
  const fecha = str(formData, "oc_recibida_el");
  if (fecha && !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error("La fecha de la OC no es valida.");

  const { error } = await supabase
    .from("operaciones")
    .update({ oc_numero: numero, oc_recibida_el: numero ? fecha : null })
    .eq("id", operacionId);
  if (error) throw new Error(error.message);

  revalidatePath(`/proyectos/${proyectoId}/operaciones/${operacionId}`);
  revalidatePath(`/proyectos/${proyectoId}`);
  revalidatePath("/dashboard");
}

export async function borrarAdjuntoOperacion(adjuntoId: string, path: string) {
  const supabase = await createClient();

  const { error: eDel } = await supabase
    .from("operacion_adjuntos")
    .delete()
    .eq("id", adjuntoId);
  if (eDel) throw new Error(eDel.message);

  const { error } = await supabase.storage.from("comercial").remove([path]);
  if (error) console.error("No se pudo borrar el archivo del bucket:", error.message);

  revalidatePath(`/proyectos`);
}
