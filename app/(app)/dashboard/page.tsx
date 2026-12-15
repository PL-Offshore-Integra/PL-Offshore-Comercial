import Link from "next/link";
import Tablero from "@/components/Tablero";
import { leerProyectosBroker } from "@/lib/alertaBrokerDatos";
import { diasEntre, fechaLegible, hoyEnArgentina } from "@/lib/fechas";
import { createClient } from "@/lib/supabase/server";
import type {
  Evento,
  FacturaListada,
  Operacion,
  Oportunidad,
  ProyectoConOperaciones,
} from "@/lib/types";

// El tablero: las tres cosas que pasan en Comercial —oportunidades, proyectos
// y facturacion— en el orden en que pasan.
//
// Esta pagina solo trae los datos. El filtrado vive en el componente cliente:
// son cuatro consultas de pocas filas, asi que se traen enteras una vez y
// despues cambiar de año o de buque no vuelve al servidor.
//
// `hoy` se calcula aca a proposito: de eso depende que una factura este
// vencida, y el reloj de la maquina de quien mira no deberia poder cambiarlo.
export default async function DashboardPage() {
  const supabase = await createClient();
  const hoy = hoyEnArgentina();
  const proyectosBroker = await leerProyectosBroker(supabase);

  // La proxima feria en camino: la primera con fecha de hoy en adelante. Si no
  // queda ninguna cargada se avisa, porque lo habitual es que falte pasar las
  // del anio que viene (se editan desde el calendario).
  const { data: proxima } = await supabase
    .from("eventos")
    .select("*")
    .gte("fecha", hoy)
    .order("fecha", { ascending: true })
    .limit(1)
    .maybeSingle();
  const feria = proxima as Evento | null;
  const diasFeria = feria ? diasEntre(hoy, feria.fecha) : null;
  const participan = feria
    ? [
        feria.participa_terra_mare && "Terra Mare",
        feria.participa_clean_sea && "Clean Sea",
        feria.participa_parana_logistica && "Parana Logistica",
      ].filter(Boolean)
    : [];

  const [{ data: opp, error }, { data: proy }, { data: fact }, { data: sal }, { data: emp }] =
    await Promise.all([
      supabase.from("oportunidades").select("*").order("valor", { ascending: false }),
      supabase.from("proyectos_con_operaciones").select("*"),
      supabase
        .from("facturas_listado")
        .select("*")
        .order("vencimiento", { ascending: true, nullsFirst: false }),
      supabase.from("operaciones").select("*").neq("estado", "cancelada"),
      supabase.from("cliente_empresas").select("id, dias_para_facturar"),
    ]);

  return (
    <div>
      {error && (
        <div className="info-box danger mb16">
          No se pudo cargar Supabase todavia: {error.message}.
        </div>
      )}

      <div className="info-box mb16">
        <Link href="/calendario" style={{ fontWeight: 600 }}>
          Proxima feria
        </Link>
        {": "}
        {feria ? (
          <>
            <strong>{feria.evento}</strong>
            {feria.lugar ? ` · ${feria.lugar}` : ""} · {fechaLegible(feria.fecha)}
            {diasFeria !== null &&
              (diasFeria === 0
                ? " · es hoy"
                : diasFeria === 1
                  ? " · falta 1 dia"
                  : ` · faltan ${diasFeria} dias`)}
            {participan.length > 0 ? ` · participa: ${participan.join(", ")}` : " · sin participante asignado"}
          </>
        ) : (
          "no hay ninguna cargada por delante. Se pasan al anio que viene editando cada una en el calendario."
        )}
      </div>

      <Tablero
        oportunidades={(opp ?? []) as Oportunidad[]}
        proyectos={(proy ?? []) as ProyectoConOperaciones[]}
        facturas={(fact ?? []) as FacturaListada[]}
        salidas={(sal ?? []) as Operacion[]}
        hoy={hoy}
        empresas={(emp ?? []) as { id: string; dias_para_facturar: number | null }[]}
        proyectosBroker={proyectosBroker}
      />
    </div>
  );
}
