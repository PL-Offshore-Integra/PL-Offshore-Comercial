import ParaHoy from "@/components/ParaHoy";
import Tablero from "@/components/Tablero";
import { leerProyectosBroker } from "@/lib/alertaBrokerDatos";
import { hoyEnArgentina } from "@/lib/fechas";
import { calcularParaHoy } from "@/lib/paraHoy";
import { createClient } from "@/lib/supabase/server";
import type {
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

  // Lo vencido y lo que falta facturar, de toda Parana Logistica: sin filtros.
  const paraHoy = calcularParaHoy(
    (fact ?? []) as FacturaListada[],
    (sal ?? []) as Operacion[],
    (proy ?? []) as ProyectoConOperaciones[],
    (emp ?? []) as { id: string; dias_para_facturar: number | null }[],
    hoy
  );

  return (
    <div>
      {error && (
        <div className="info-box danger mb16">
          No se pudo cargar Supabase todavia: {error.message}.
        </div>
      )}

      <Tablero
        oportunidades={(opp ?? []) as Oportunidad[]}
        proyectos={(proy ?? []) as ProyectoConOperaciones[]}
        facturas={(fact ?? []) as FacturaListada[]}
        salidas={(sal ?? []) as Operacion[]}
        hoy={hoy}
        paraHoy={<ParaHoy datos={paraHoy} proyectosBroker={proyectosBroker} hoy={hoy} />}
      />
    </div>
  );
}
