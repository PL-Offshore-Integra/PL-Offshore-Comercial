import Link from "next/link";
import { notFound } from "next/navigation";
import ProyectoForm, { PieDelProyecto } from "@/components/ProyectoForm";
import {
  actualizarProyecto,
  borrarAdjuntoProyecto,
  borrarProyecto,
} from "@/app/(app)/proyectos/actions";
import ContratoYAdendas from "@/components/ContratoYAdendas";
import RepartoBroker from "@/components/RepartoBroker";
import SubirAdjuntos from "@/components/SubirAdjuntos";
import { pesoLegible } from "@/lib/adjuntos";
import { BotonGuardar } from "@/components/BotonGuardar";
import { plantillaDesdeProyecto } from "@/app/(app)/plantillas/actions";
import { leerMaestroClientes } from "@/lib/clientes";
import { leerZonasPara } from "@/lib/zonas";
import { diasLegibles, fechaHoraLegible, fechaLegible, hoyEnArgentina } from "@/lib/fechas";
import { ETIQUETA_OC, estadoDeOC } from "@/lib/oc";
import { createClient } from "@/lib/supabase/server";
import {
  diasDeOperacion,
  estadoDeFactura,
  estadoDeSalida,
  ESTADOS_OPERACION,
  etiquetaFactura,
  netoDeFactura,
  type BrokerMovimiento,
  type FacturaListada,
  type Operacion,
  type Proyecto,
  type ProyectoAdjunto,
  type ProyectoParticipacion,
  type ProyectoPeriodo,
  type ProyectoTarifa,
} from "@/lib/types";

function plata(valor: number, moneda: string) {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: moneda === "ARS" ? "ARS" : "USD",
  }).format(valor);
}


export default async function ProyectoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ adenda?: string }>;
}) {
  const { id } = await params;
  const { adenda } = await searchParams;
  const supabase = await createClient();

  const { data } = await supabase.from("proyectos").select("*").eq("id", id).single();
  if (!data) notFound();
  const proyecto = data as Proyecto;

  const { data: filas } = await supabase
    .from("proyecto_tarifas")
    .select("*")
    .eq("proyecto_id", id)
    .order("orden", { ascending: true });
  const tarifas = (filas ?? []) as ProyectoTarifa[];

  const { data: docs } = await supabase
    .from("proyecto_adjuntos")
    .select("*")
    .eq("proyecto_id", id)
    .order("created_at", { ascending: false });
  const adjuntos = (docs ?? []) as ProyectoAdjunto[];

  // El bucket es privado: URL firmada de corta duracion, no link permanente.
  const firmadas = new Map<string, string>();
  if (adjuntos.length) {
    const { data: urls } = await supabase.storage
      .from("comercial")
      .createSignedUrls(adjuntos.map((a) => a.path), 60 * 30);
    for (const u of urls ?? []) {
      if (u.signedUrl && u.path) firmadas.set(u.path, u.signedUrl);
    }
  }

  const contratos = adjuntos.filter((a) => a.clase === "contrato");
  const otros = adjuntos.filter((a) => a.clase !== "contrato");

  // Un proyecto sin oportunidad de origen elige su cliente aca, asi que
  // necesita el maestro. Uno que vino de una oportunidad lo hereda y lo
  // muestra de solo lectura: no hay nada que elegir.
  const { empresas, contactos } = proyecto.oportunidad_id
    ? { empresas: [], contactos: [] }
    : await leerMaestroClientes();

  // La zona si se elige siempre, venga de una oportunidad o no: el lugar puede
  // cambiar entre lo que se cotizo y lo que se firmo.
  const zonas = await leerZonasPara(proyecto.zona_id);

  // Las salidas del proyecto, de la mas reciente a la mas vieja.
  const { data: sal } = await supabase
    .from("operaciones")
    .select("*")
    .eq("proyecto_id", id)
    .order("fecha_inicio", { ascending: false, nullsFirst: false });
  // Ordenadas por buque y, dentro de cada buque, de la mas reciente a la mas
  // vieja. Sin esto los statements del buque y las liquidaciones de la lancha
  // se intercalan por fecha y la lista no se puede leer de corrido. Los buques
  // van en el orden de su salida mas reciente; las salidas sin buque, al final.
  const salidasOrdenadas = (sal ?? []) as Operacion[];
  const ultimoPorBuque = new Map<string, string>();
  for (const o of salidasOrdenadas) {
    const k = o.buque ?? "";
    const f = o.fecha_inicio ?? "";
    if (f >= (ultimoPorBuque.get(k) ?? "")) ultimoPorBuque.set(k, f);
  }
  const operaciones = [...salidasOrdenadas].sort((a, b) => {
    const ka = a.buque ?? "";
    const kb = b.buque ?? "";
    if (ka !== kb) {
      if (!ka) return 1;
      if (!kb) return -1;
      return (ultimoPorBuque.get(kb) ?? "").localeCompare(ultimoPorBuque.get(ka) ?? "");
    }
    return (b.fecha_inicio ?? "").localeCompare(a.fecha_inicio ?? "");
  });

  // Las salidas con renglones son hire statements: tienen documento para exportar.
  const { data: conRen } = operaciones.length
    ? await supabase
        .from("operacion_renglones")
        .select("operacion_id")
        .in(
          "operacion_id",
          operaciones.map((o) => o.id)
        )
    : { data: [] };
  const esHireStatement = new Set(
    (conRen ?? []).map((r: { operacion_id: string }) => r.operacion_id)
  );

  const ejecutado = operaciones
    .filter((o) => o.estado !== "cancelada")
    .reduce((a, o) => a + Number(o.valor ?? 0), 0);

  // Las facturas del proyecto (0028). Un proyecto puede tener varias, y no
  // todas cuelgan de una salida.
  const { data: fact } = await supabase
    .from("facturas_listado")
    .select("*")
    .eq("proyecto_id", id)
    .order("fecha_emision", { ascending: false });
  const facturas = (fact ?? []) as FacturaListada[];

  // Reparto de la comision de broker (0047): solo existe en proyectos de broker.
  const { data: part } = await supabase
    .from("proyecto_participaciones")
    .select("*")
    .eq("proyecto_id", id);
  const participaciones = (part ?? []) as ProyectoParticipacion[];
  const { data: movs } = await supabase
    .from("broker_movimientos")
    .select("*")
    .eq("proyecto_id", id);
  const movimientosBroker = (movs ?? []) as BrokerMovimiento[];
  const esBroker = participaciones.length > 0 || movimientosBroker.length > 0;

  const { data: per } = await supabase
    .from("proyecto_periodos")
    .select("*")
    .eq("proyecto_id", id)
    .order("orden", { ascending: true });
  const periodos = (per ?? []) as ProyectoPeriodo[];

  const hoy = hoyEnArgentina();
  const facturado = facturas.reduce((a, f) => a + Number(f.importe ?? 0), 0);
  const cobrado = facturas
    .filter((f) => f.cobro_moneda !== null)
    .reduce((a, f) => a + netoDeFactura(f), 0);

  const facturasConPeriodo = facturas
    .filter((f) => f.periodo_desde && f.periodo_hasta)
    .sort((a, b) => (a.periodo_hasta! < b.periodo_hasta! ? 1 : -1));
  const facturadoHasta = facturasConPeriodo[0]?.periodo_hasta ?? null;

  const guardar = actualizarProyecto.bind(null, proyecto.id);
  const eliminar = borrarProyecto.bind(null, proyecto.id);
  // El cupo de 20 MB es por proyecto y no por cuadro: el contrato y el resto
  // de la documentacion suman contra el mismo tope, asi que los dos cuadros
  // reciben el total.
  const pesaCargado = adjuntos.reduce((suma, a) => suma + (a.tamano_bytes ?? 0), 0);
  const aPlantilla = plantillaDesdeProyecto.bind(null, proyecto.id);

  return (
    <div>
      <div className="flex-between mb16">
        <span className="tag">
          {proyecto.nro_proyecto ?? "sin nro"} &middot; {proyecto.nombre}
        </span>
        <div className="fila-acciones">
          {/* El atajo: un proyecto bien cargado ya tiene todo lo que una
              plantilla necesita, asi que se copia en vez de tipearse. */}
          <form action={aPlantilla}>
            <BotonGuardar className="btn btn-ghost btn-sm" enviando="Guardando...">
              Guardar como plantilla
            </BotonGuardar>
          </form>
          <form action={eliminar}>
            <button type="submit" className="btn btn-danger btn-sm">
              Eliminar
            </button>
          </form>
        </div>
      </div>

      <ProyectoForm
        action={guardar}
        proyecto={proyecto}
        tarifas={tarifas}
        empresas={empresas}
        contactos={contactos}
        zonas={zonas}
      />

      {/* El contrato original y sus adendas (0043): cuanto fue el original y
          cuanto se fue extendiendo. */}
      <ContratoYAdendas
        proyectoId={proyecto.id}
        periodos={periodos}
        moneda={proyecto.moneda}
        facturado={facturado}
        abrirAlta={adenda === "1"}
      />

      {/* Las salidas. Es el tercer eje del modelo: el proyecto dice para quien
          se trabaja, la operacion cuando se salio y cuanto se cobra. */}
      <div className="card">
        <div className="card-title">
          <span>
            {proyecto.estructura_tarifaria === "time_charter" ? "Hire statements" : "Salidas"} ({operaciones.length})
            {operaciones.length > 0 && (
              <span className="text-muted">
                {" "}
                · <span className="cifra">{plata(ejecutado, proyecto.moneda)}</span>{" "}
                ejecutado
              </span>
            )}
          </span>
          <span style={{ display: "flex", gap: 8 }}>
            {proyecto.estructura_tarifaria === "time_charter" && (
              <Link
                href={`/proyectos/${proyecto.id}/hire-statement/nuevo`}
                className="btn btn-amarillo btn-sm"
              >
                Nuevo hire statement
              </Link>
            )}
            <Link
              href={`/proyectos/${proyecto.id}/operaciones/nueva`}
              className={
                proyecto.estructura_tarifaria === "time_charter"
                  ? "btn btn-ghost btn-sm"
                  : "btn btn-amarillo btn-sm"
              }
            >
              {proyecto.estructura_tarifaria === "dia_garantizado" ? "Nuevo viaje" : "Nueva salida"}
            </Link>
          </span>
        </div>

        {operaciones.length === 0 ? (
          <div className="empty-state">
            {proyecto.estructura_tarifaria === "time_charter"
              ? "Todavia no hay hire statements cargados. Cada periodo de alquiler es un hire statement de este proyecto."
              : "Todavia no hay salidas cargadas. Cada trabajo concreto —con sus fechas, su buque y su tarifa— es una salida de este proyecto."}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Nro</th>
                  <th>{proyecto.estructura_tarifaria === "time_charter" ? "Hire statement" : "Salida"}</th>
                  <th>Estado</th>
                  <th>Buque</th>
                  <th>Cliente final</th>
                  <th>Desde</th>
                  <th>Hasta</th>
                  <th>Dias</th>
                  <th>Valor</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {operaciones.map((o) => {
                  const etiqueta =
                    ESTADOS_OPERACION.find((e) => e.id === estadoDeSalida(o)) ?? ESTADOS_OPERACION[0];
                  const dias = diasDeOperacion(o.fecha_inicio, o.fecha_fin);
                  return (
                    <tr key={o.id}>
                      <td className="text-mono cel-nro">{o.nro_operacion ?? "-"}</td>
                      <td className="cel-compania">{o.nombre}</td>
                      <td>
                        <span className={`badge ${etiqueta.color}`}>{etiqueta.label}</span>
                        {esHireStatement.has(o.id) && estadoDeOC(o, facturas) && (
                          <span
                            className={`badge ${ETIQUETA_OC[estadoDeOC(o, facturas)!].color}`}
                            style={{ marginLeft: 6 }}
                          >
                            {ETIQUETA_OC[estadoDeOC(o, facturas)!].label}
                          </span>
                        )}
                      </td>
                      <td className="text-muted">{o.buque ?? "—"}</td>
                      <td className="text-muted">{o.cliente_final ?? "—"}</td>
                      <td className="text-mono">{fechaHoraLegible(o.fecha_inicio)}</td>
                      <td className="text-mono">{fechaHoraLegible(o.fecha_fin)}</td>
                      <td className="text-mono">{dias === null ? "—" : diasLegibles(dias)}</td>
                      <td className="text-mono cel-valor">{plata(o.valor, o.moneda)}</td>
                      <td style={{ textAlign: "right" }}>
                        {esHireStatement.has(o.id) && (
                          <Link
                            href={`/proyectos/${proyecto.id}/operaciones/${o.id}/hire-statement`}
                            className="btn btn-amarillo btn-sm"
                            style={{ marginRight: 6 }}
                          >
                            Exportar
                          </Link>
                        )}
                        <Link
                          href={`/proyectos/${proyecto.id}/operaciones/${o.id}`}
                          className="btn btn-ghost btn-sm"
                        >
                          Abrir
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* La facturacion del proyecto (0028). Un proyecto puede tener varias
          facturas, y no todas corresponden a una salida: un charter largo se
          factura por mes. */}
      <div className="card">
        <div className="card-title">
          <span>
            Facturacion ({facturas.length})
            {facturas.length > 0 && (
              <span className="text-muted">
                {" "}
                · <span className="cifra">{plata(facturado, proyecto.moneda)}</span>{" "}
                facturado ·{" "}
                <span className="cifra">{plata(cobrado, proyecto.moneda)}</span>{" "}
                cobrado
              </span>
            )}
          </span>
          <Link
            href={`/facturacion/nueva?proyecto=${proyecto.id}&volver=proyecto`}
            className="btn btn-amarillo btn-sm"
          >
            Nueva factura
          </Link>
        </div>

        {facturas.length === 0 ? (
          <div className="empty-state">
            Todavia no se facturo nada de este proyecto. Cada factura puede
            colgar de una salida —y ahi trae sus importes— o ser por periodo.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Nro</th>
                  <th>Salida</th>
                  <th>Emision</th>
                  <th>Vencimiento</th>
                  <th>Neto</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {facturas.map((f) => {
                  const et = etiquetaFactura(estadoDeFactura(f, hoy));
                  return (
                    <tr key={f.id}>
                      <td className="text-mono cel-nro">
                        {f.nro_factura ?? <span className="text-muted">sin nro</span>}
                      </td>
                      <td className="text-muted">
                        {f.salida
                          ? [f.nro_operacion, f.salida].filter(Boolean).join(" · ")
                          : "por periodo"}
                      </td>
                      <td className="text-mono">{fechaLegible(f.fecha_emision)}</td>
                      <td className="text-mono">
                        {f.vencimiento ? (
                          fechaLegible(f.vencimiento)
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="text-mono cel-valor">
                        {plata(netoDeFactura(f), f.moneda)}
                      </td>
                      <td>
                        <span className={`badge ${et.color}`}>{et.label}</span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <Link
                          href={`/facturacion/${f.id}`}
                          className="btn btn-ghost btn-sm"
                        >
                          Abrir
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Periodos facturados: el seguimiento de lo que ya se facturo, por
          periodo. Sale de las facturas que tienen periodo cargado (0045). */}
      {facturasConPeriodo.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>
              Periodos facturados
              {facturadoHasta && (
                <span className="text-muted">
                  {" "}
                  · facturado hasta{" "}
                  <span className="cifra">{fechaLegible(facturadoHasta)}</span>
                </span>
              )}
            </span>
          </div>
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Periodo</th>
                  <th>Factura</th>
                  <th>Importe</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {facturasConPeriodo.map((f) => {
                  const et = etiquetaFactura(estadoDeFactura(f, hoy));
                  return (
                    <tr key={f.id}>
                      <td className="text-mono">
                        {fechaLegible(f.periodo_desde)} – {fechaLegible(f.periodo_hasta)}
                      </td>
                      <td className="text-mono cel-nro">
                        <Link href={`/facturacion/${f.id}`}>{f.nro_factura ?? "sin nro"}</Link>
                      </td>
                      <td className="text-mono cel-valor">{plata(f.importe, f.moneda)}</td>
                      <td>
                        <span className={`badge ${et.color}`}>{et.label}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {esBroker && (
        <RepartoBroker
          proyectoId={proyecto.id}
          facturado={facturado}
          participaciones={participaciones}
          movimientos={movimientosBroker}
        />
      )}

      <div className="card">
        <div className="form-section">Contrato firmado</div>

        {contratos.length === 0 ? (
          <div className="empty-state mb16">Todavia no se cargo el contrato.</div>
        ) : (
          <div className="table-wrap mb16">
            <table>
              <tbody>
                {contratos.map((a) => {
                  const url = firmadas.get(a.path);
                  const quitar = borrarAdjuntoProyecto.bind(null, proyecto.id, a.id, a.path);
                  return (
                    <tr key={a.id}>
                      <td>
                        {url ? (
                          <a href={url} target="_blank" rel="noreferrer">
                            {a.nombre}
                          </a>
                        ) : (
                          a.nombre
                        )}
                      </td>
                      <td className="text-mono">{pesoLegible(a.tamano_bytes)}</td>
                      <td style={{ textAlign: "right" }}>
                        <form action={quitar}>
                          <button type="submit" className="btn btn-danger btn-sm">
                            Borrar
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <SubirAdjuntos
          entidad="proyecto"
          id={proyecto.id}
          clase="contrato"
          usado={pesaCargado}
          etiqueta="Subir el contrato"
        />
      </div>

      <div className="card">
        <div className="form-section">Otra documentacion</div>

        {otros.length === 0 ? (
          <div className="empty-state mb16">Sin otra documentacion.</div>
        ) : (
          <div className="table-wrap mb16">
            <table>
              <tbody>
                {otros.map((a) => {
                  const url = firmadas.get(a.path);
                  const quitar = borrarAdjuntoProyecto.bind(null, proyecto.id, a.id, a.path);
                  return (
                    <tr key={a.id}>
                      <td>
                        {url ? (
                          <a href={url} target="_blank" rel="noreferrer">
                            {a.nombre}
                          </a>
                        ) : (
                          a.nombre
                        )}
                      </td>
                      <td className="text-mono">{pesoLegible(a.tamano_bytes)}</td>
                      <td style={{ textAlign: "right" }}>
                        <form action={quitar}>
                          <button type="submit" className="btn btn-danger btn-sm">
                            Borrar
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <SubirAdjuntos
          entidad="proyecto"
          id={proyecto.id}
          clase="otro"
          usado={pesaCargado}
        />
      </div>

      {proyecto.oportunidad_id && (
        <div className="info-box accent mb16">
          Este proyecto salio de una oportunidad.{" "}
          <Link href={`/oportunidades/${proyecto.oportunidad_id}`}>
            <strong>Ver la oportunidad</strong>
          </Link>{" "}
          — ahi esta lo que se cotizo, que no cambia cuando se corrige el
          proyecto.
        </div>
      )}

      {/* El pie al final de todo, igual que en oportunidades: Guardar apunta
          al formulario de arriba por id. */}
      <PieDelProyecto />
    </div>
  );
}
