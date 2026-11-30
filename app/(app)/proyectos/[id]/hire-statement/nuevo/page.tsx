import { notFound } from "next/navigation";
import HireStatementForm from "@/components/HireStatementForm";
import { crearHireStatement } from "@/app/(app)/operaciones/actions";
import { aInputLocal } from "@/lib/fechas";
import { createClient } from "@/lib/supabase/server";
import type { Proyecto } from "@/lib/types";

// Un hire statement nuevo del proyecto. Es una salida con renglones: arranca
// donde termino el statement anterior y trae la tarifa diaria del proyecto.
export default async function NuevoHireStatementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data } = await supabase.from("proyectos").select("*").eq("id", id).single();
  if (!data) notFound();
  const proyecto = data as Proyecto;

  const { data: ultima } = await supabase
    .from("operaciones")
    .select("fecha_fin")
    .eq("proyecto_id", id)
    .not("fecha_fin", "is", null)
    .order("fecha_fin", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: tarifa } = await supabase
    .from("proyecto_tarifas")
    .select("monto")
    .eq("proyecto_id", id)
    .eq("concepto", "tarifa_diaria")
    .order("orden", { ascending: true })
    .limit(1)
    .maybeSingle();

  return (
    <div>
      <div className="info-box accent mb16">
        Un hire statement de <strong>{proyecto.nombre}</strong>. Se guarda como una
        salida del proyecto, con sus renglones. El total siempre es neto: el IVA
        se suma al facturar.
      </div>
      <HireStatementForm
        action={crearHireStatement}
        proyectoId={proyecto.id}
        moneda={proyecto.moneda}
        iva={proyecto.iva}
        desdeSugerido={aInputLocal(ultima?.fecha_fin)}
        tarifaDiaria={
          tarifa?.monto !== undefined && tarifa?.monto !== null ? Number(tarifa.monto) : null
        }
      />
    </div>
  );
}
