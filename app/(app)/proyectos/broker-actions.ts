"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { hoyEnArgentina } from "@/lib/fechas";
import { numeroONulo } from "@/lib/numeros";

const SOCIOS = ["PL", "MMG", "HF"];
const TIPOS = ["pago", "pago_por_cuenta", "factura"];

function texto(formData: FormData, key: string): string | null {
  const v = formData.get(key);
  if (typeof v !== "string" || v.trim() === "") return null;
  return v.trim();
}

// Cuanto por dia se lleva un socio. Si ya tenia, se reemplaza. Al guardar, la
// base recalcula la comision de todas las facturas del proyecto (0047).
export async function guardarParticipacion(proyectoId: string, formData: FormData) {
  const socio = texto(formData, "socio");
  const usd = numeroONulo(texto(formData, "usd_por_dia") ?? "");
  if (!socio || !SOCIOS.includes(socio)) throw new Error("Socio invalido");
  if (usd === null || usd <= 0) throw new Error("El monto por dia debe ser mayor a cero");

  const supabase = await createClient();
  const { error } = await supabase
    .from("proyecto_participaciones")
    .upsert({ proyecto_id: proyectoId, socio, usd_por_dia: usd }, { onConflict: "proyecto_id,socio" });
  if (error) throw new Error(error.message);
  revalidarBroker(proyectoId);
}

export async function borrarParticipacion(proyectoId: string, id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("proyecto_participaciones").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidarBroker(proyectoId);
}

export async function guardarMovimientoBroker(proyectoId: string, formData: FormData) {
  const socio = texto(formData, "socio");
  const tipo = texto(formData, "tipo");
  const fecha = texto(formData, "fecha");
  const importe = numeroONulo(texto(formData, "importe") ?? "");
  if (!socio || !["MMG", "HF"].includes(socio)) throw new Error("Socio invalido");
  if (!tipo || !TIPOS.includes(tipo)) throw new Error("Tipo invalido");
  if (!fecha) throw new Error("Falta la fecha");
  if (tipo !== "factura" && fecha > hoyEnArgentina()) {
    throw new Error("La fecha del pago no puede ser posterior a hoy.");
  }
  if (importe === null || importe <= 0) throw new Error("El importe debe ser mayor a cero");

  const supabase = await createClient();
  const { error } = await supabase.from("broker_movimientos").insert({
    proyecto_id: proyectoId,
    socio,
    tipo,
    fecha,
    importe,
    referencia: texto(formData, "referencia"),
  });
  if (error) throw new Error(error.message);
  revalidarBroker(proyectoId);
}

// El mismo alta, pero con el proyecto en el formulario: es el que usa el boton
// Registrar pago del tablero de Broker PL, que no esta dentro de un proyecto.
export async function registrarPagoBroker(formData: FormData) {
  const proyectoId = texto(formData, "proyecto_id");
  if (!proyectoId) throw new Error("Falta el proyecto");
  await guardarMovimientoBroker(proyectoId, formData);
}

export async function borrarMovimientoBroker(proyectoId: string, id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("broker_movimientos").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidarBroker(proyectoId);
}

function revalidarBroker(proyectoId: string) {
  revalidatePath(`/proyectos/${proyectoId}`);
  revalidatePath("/facturacion");
  revalidatePath("/broker");
  revalidatePath("/broker/resultado");
}
