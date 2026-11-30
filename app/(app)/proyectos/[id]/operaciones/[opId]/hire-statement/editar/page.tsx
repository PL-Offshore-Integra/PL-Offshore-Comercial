import { notFound } from "next/navigation";
import HireStatementForm, { type HireInicial } from "@/components/HireStatementForm";
import { actualizarHireStatement } from "@/app/(app)/operaciones/actions";
import { aInputLocal } from "@/lib/fechas";
import { EXTRAS } from "@/lib/renglones";
import { createClient } from "@/lib/supabase/server";
import type { Operacion, Proyecto } from "@/lib/types";

// Editar un hire statement ya creado: el mismo formulario de la creacion,
// precargado con lo que tiene el statement.
export default async function EditarHireStatementPage({
  params,
}: {
  params: Promise<{ id: string; opId: string }>;
}) {
  const { id, opId } = await params;
  const supabase = await createClient();

  const [{ data: p }, { data: o }, { data: rens }] = await Promise.all([
    supabase.from("proyectos").select("*").eq("id", id).single(),
    supabase.from("operaciones").select("*").eq("id", opId).single(),
    supabase
      .from("operacion_renglones")
      .select("*")
      .eq("operacion_id", opId)
      .order("orden", { ascending: true }),
  ]);
  if (!p || !o) notFound();
  const proyecto = p as Proyecto;
  const operacion = o as Operacion;
  if (operacion.proyecto_id !== proyecto.id) notFound();

  const hire = (rens ?? []).find((r) => r.concepto === "hire");
  if (!hire) notFound();

  const extras: HireInicial["extras"] = {};
  for (const e of EXTRAS) {
    const r = (rens ?? []).find((x) => x.concepto === e.concepto);
    if (!r) continue;
    extras[e.concepto] = {
      usa: true,
      cantidad: r.cantidad !== null ? String(Number(r.cantidad)) : "",
      precio: String(Number(r.precio_unitario)),
      detalle: r.detalle ?? "",
    };
  }

  const inicial: HireInicial = {
    nombre: operacion.nombre,
    desde: aInputLocal(hire.desde),
    hasta: aInputLocal(hire.hasta),
    precio: String(Number(hire.precio_unitario)),
    detalle: hire.detalle ?? "",
    extras,
  };

  return (
    <div>
      <div className="info-box accent mb16">
        Editando <strong>{operacion.nombre}</strong> de {proyecto.nombre}. Al guardar
        se rehacen los renglones y el total se recalcula.
      </div>
      <HireStatementForm
        action={actualizarHireStatement.bind(null, operacion.id)}
        proyectoId={proyecto.id}
        moneda={operacion.moneda}
        iva={proyecto.iva}
        desdeSugerido=""
        tarifaDiaria={null}
        inicial={inicial}
        etiqueta="Guardar cambios"
        volverA={`/proyectos/${proyecto.id}/operaciones/${operacion.id}/hire-statement`}
      />
    </div>
  );
}
