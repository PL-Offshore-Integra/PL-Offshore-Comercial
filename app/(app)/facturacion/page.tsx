import Link from "next/link";
import FiltrosFacturacion from "@/components/FiltrosFacturacion";
import AlertasBroker from "@/components/AlertasBroker";
import GraficoCobranza from "@/components/GraficoCobranza";
import {
  diasAlCobro,
  esperaParaFacturar,
  facturacionPorUnidad,
  pendienteDeFacturar,
  totalesDeCobranza,
  type BarraDeCobranza,
  type EsperaParaFacturar,
  type UnidadDeNegocio,
} from "@/lib/facturas";
import { fechaLegible, hoyEnArgentina } from "@/lib/fechas";
import { createClient } from "@/lib/supabase/server";
import {
  ESTADOS_FACTURA,
  estadoDeFactura,
  netoDeFactura,
  type FacturaListada,
  type Moneda,
  type Operacion,
} from "@/lib/types";

const plata = (moneda: Moneda | string, valor: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: moneda === "ARS" ? "ARS" : "USD",
    maximumFractionDigits: 0,
  }).format(valor);

const plataExacta = (moneda: Moneda | string, valor: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: moneda === "ARS" ? "ARS" : "USD",
  }).format(valor);

// El seguimiento de la facturacion: que se factura, que se cobro, que esta
// vencido y que falta facturar.
//
// Es la pantalla que reemplaza al tablero de "REMOLCADORES - RESUMEN 2026",
// con una diferencia importante: el estado de cada factura no se escribe ni se
// guarda, se deduce de si hay cobro y de la fecha de vencimiento. En la
// planilla era una formula que preguntaba si la columna "Cobrado" decia USD o
// ARS mientras ahi estaba escrito "Si", asi que informaba 0% cobrado con
// 451.400 USD ya cobrados.
export default async function FacturacionPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; cliente?: string; buque?: string; contratacion?: string }>;
}) {
  const filtros = await searchParams;
  const supabase = await createClient();
  const hoy = hoyEnArgentina();

  const [{ data, error }, { data: sal }, { data: proy }, { data: emp }, { data: parts }] = await Promise.all([
    supabase
      .from("facturas_listado")
      .select("*")
      .order("fecha_emision", { ascending: false }),
    // Las salidas que ya pasaron y todavia no se facturaron. Es el "Pendiente
    // de Facturar" del tablero.
    supabase
      .from("operaciones")
      .select("*")
      .neq("estado", "cancelada")
      .order("fecha_fin", { ascending: false, nullsFirst: false }),
    // El cliente de cada salida sale de su proyecto, y los dias de espera del
    // maestro de clientes (0032).
    supabase
      .from("proyectos")
      .select("id, nro_proyecto, nombre, compania, cliente_empresa_id, buque, estructura_tarifaria"),
    supabase.from("cliente_empresas").select("id, nombre, dias_para_facturar"),
    // Lo que se le factura a FIT por dia (suma del reparto), para sugerir el importe del proximo periodo.
    supabase.from("proyecto_participaciones").select("proyecto_id, usd_por_dia"),
  ]);

  const todasLasFacturas = (data ?? []) as FacturaListada[];
  const todasLasOperaciones = (sal ?? []) as Operacion[];

  const proyectos = (proy ?? []) as {
    id: string;
    nro_proyecto: string | null;
    nombre: string;
    compania: string | null;
    cliente_empresa_id: string | null;
    buque: string | null;
    estructura_tarifaria: string | null;
  }[];
  const proyectoPorId = new Map(proyectos.map((p) => [p.id, p]));
  const empresaPorId = new Map(
    ((emp ?? []) as { id: string; nombre: string; dias_para_facturar: number | null }[])
      .map((e) => [e.id, e])
  );

  // LOS FILTROS
  //
  // Vienen en la URL (ver FiltrosFacturacion) y se aplican ANTES de calcular
  // nada: el grafico, el resumen por unidad, las listas y lo que falta
  // facturar salen todos de lo filtrado, asi no se contradicen entre si.
  const texto = (filtros.q ?? "").trim().toLowerCase();
  const fCliente = filtros.cliente ?? "";
  const fBuque = filtros.buque ?? "";
  const fContratacion = filtros.contratacion ?? "";
  const hayFiltros = Boolean(texto || fCliente || fBuque || fContratacion);

  const clienteDe = (proyectoId: string) => proyectoPorId.get(proyectoId)?.compania ?? null;
  const contratacionDe = (proyectoId: string) =>
    proyectoPorId.get(proyectoId)?.estructura_tarifaria ?? null;

  const clientesDisponibles = [
    ...new Set(proyectos.map((p) => p.compania).filter((c): c is string => Boolean(c))),
  ].sort((a, b) => a.localeCompare(b, "es"));
  const buquesDisponibles = [
    ...new Set(proyectos.map((p) => p.buque).filter((b): b is string => Boolean(b))),
  ].sort((a, b) => a.localeCompare(b, "es"));

  const buscaEn = (partes: (string | null | undefined)[]) =>
    !texto ||
    partes
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(texto);

  const facturas = todasLasFacturas.filter(
    (f) =>
      (!fCliente || f.compania === fCliente) &&
      (!fBuque || f.buque === fBuque) &&
      (!fContratacion || contratacionDe(f.proyecto_id) === fContratacion) &&
      buscaEn([
        f.nro_factura,
        f.nro_proyecto,
        f.proyecto,
        f.compania,
        f.cliente_final,
        f.buque,
        f.nro_operacion,
        f.salida,
      ])
  );
  const operaciones = todasLasOperaciones.filter(
    (o) =>
      (!fCliente || clienteDe(o.proyecto_id) === fCliente) &&
      (!fBuque || o.buque === fBuque) &&
      (!fContratacion || contratacionDe(o.proyecto_id) === fContratacion) &&
      buscaEn([o.nro_operacion, o.nombre, o.buque, o.cliente_final, clienteDe(o.proyecto_id)])
  );
  const proyectosVisibles = proyectos.filter(
    (p) =>
      (!fCliente || p.compania === fCliente) &&
      (!fBuque || p.buque === fBuque) &&
      (!fContratacion || p.estructura_tarifaria === fContratacion)
  );

  // Lo que falta facturar es valor menos facturado, salida por salida, y no
  // "las salidas sin factura": un charter largo se factura por mes, asi que
  // una salida puede tener facturas y faltarle plata igual. Se le pasan TODAS
  // las facturas y no las filtradas: si el buscador escondiera la factura de
  // una salida, esa salida pareceria no haberse facturado nunca.
  const pendientesDeFacturar = pendienteDeFacturar(operaciones, todasLasFacturas);

  const empresaDe = (o: Operacion) => {
    const p = proyectoPorId.get(o.proyecto_id);
    return p?.cliente_empresa_id ? empresaPorId.get(p.cliente_empresa_id) : undefined;
  };

  // En Service Management el trabajo no se factura al terminar: hay que
  // esperar 90 dias y recien ahi consultarle al cliente. Separar las dos
  // situaciones es lo que dice que hay que hacer hoy.
  const esperas = esperaParaFacturar(
    pendientesDeFacturar,
    (o) => empresaDe(o)?.dias_para_facturar ?? null,
    hoy
  );
  const listasParaConsultar = esperas.filter((e) => e.habilitado);
  const esperando = esperas.filter((e) => !e.habilitado);

  // Los clientes que tienen algo para consultar, para poder mandarles el
  // estado de cuenta.
  const clientesParaConsultar = [
    ...new Map(
      listasParaConsultar
        .map((e) => empresaDe(e.pendiente.salida))
        .filter((x): x is { id: string; nombre: string; dias_para_facturar: number | null } =>
          Boolean(x)
        )
        .map((e) => [e.id, e])
    ).values(),
  ];

  const totales = totalesDeCobranza(facturas, hoy);

  // La unidad de negocio de un proyecto: el buque, salvo que sea brokeraje.
  // El brokeraje no tiene buque propio —el MMA Majestic no es nuestro— y lo
  // que se factura ahi es la intermediacion, asi que va en su propia linea.
  const unidadDe = (proyectoId: string) => {
    const p = proyectoPorId.get(proyectoId);
    if (!p) return "Sin proyecto";
    // Cada proyecto de brokeraje es su propia unidad: aunque el cliente sea el
    // mismo, el MMA Majestic y el Hulk II son contratos distintos.
    if (p.estructura_tarifaria === "broker") return p.nombre;
    return p.buque ?? "Sin buque";
  };

  // Los proyectos de brokeraje, por el nombre de su unidad: sirve para llevar
  // el link de la unidad al listado de ese proyecto (el buscador entiende el
  // nro de proyecto) y no al de todo el brokeraje.
  const nroDeProyectoBroker = new Map(
    proyectos
      .filter((p) => p.estructura_tarifaria === "broker" && p.nro_proyecto)
      .map((p) => [p.nombre, p.nro_proyecto as string])
  );

  // Hasta donde se facturo, por unidad: el periodo mas lejano de sus facturas.
  // Es el seguimiento de los contratos que se facturan por periodo.
  const facturadoHastaDe = new Map<string, string>();
  for (const f of facturas) {
    if (!f.periodo_hasta) continue;
    const u = unidadDe(f.proyecto_id);
    const actual = facturadoHastaDe.get(u);
    if (!actual || f.periodo_hasta > actual) facturadoHastaDe.set(u, f.periodo_hasta);
  }

  // A donde lleva tocar una unidad: Facturacion filtrada por ella y bajada al
  // listado (o a lo que falta facturar). El total no filtra nada. Broker no es
  // un buque sino un tipo de contratacion.
  const hrefDeUnidad = (unidad: string, esTotal: boolean, ancla: string) => {
    if (esTotal) return `/facturacion#${ancla}`;
    const nroBroker = nroDeProyectoBroker.get(unidad);
    if (nroBroker) return `/facturacion?q=${encodeURIComponent(nroBroker)}#${ancla}`;
    return `/facturacion?buque=${encodeURIComponent(unidad)}#${ancla}`;
  };

  const unidades = [...new Set(facturas.map((f) => f.moneda))].map((moneda) => ({
    moneda,
    ...facturacionPorUnidad(
      facturas,
      pendientesDeFacturar.map((p) => ({
        proyecto_id: p.salida.proyecto_id,
        moneda: p.salida.moneda,
        pendiente: p.pendiente,
      })),
      operaciones,
      unidadDe,
      hoy,
      moneda,
      proyectosVisibles.map((p) => unidadDe(p.id))
    ),
  })).map((g) => ({
    ...g,
    t: totales.find((x) => x.moneda === g.moneda),
    // La misma barra apilada del tablero, pero por unidad de negocio: los
    // cuatro estados de la plata en una sola linea por unidad, todas a la
    // misma escala. Es lo que permite ver de un vistazo cuanto pesa cada
    // negocio y en que estado esta su plata, sin leer ocho columnas.
    barras: [
      ...(g.unidades.length > 1 ? [barraDe(g.total)] : []),
      ...g.unidades.map(barraDe),
    ],
  }));

  // Agrupadas por estado, en el orden en que importan: lo vencido primero.
  const orden = ["vencida", "en_plazo", "sin_vencimiento", "cobrada"] as const;
  const grupos = orden
    .map((id) => ({
      ...(ESTADOS_FACTURA.find((e) => e.id === id) ?? ESTADOS_FACTURA[0]),
      items: facturas.filter((f) => estadoDeFactura(f, hoy) === id),
    }))
    .filter((g) => g.items.length > 0);

  // Alerta de los proyectos de brokeraje: se facturan por adelantado, asi que
  // lo facturado tiene que cubrir hasta hoy. Se calcula con TODAS las facturas,
  // no con las filtradas: un filtro no puede esconder un periodo sin facturar.
  const brokerAlertas = proyectos
    .filter((p) => p.estructura_tarifaria === "broker")
    .map((p) => ({
      id: p.id,
      nro: p.nro_proyecto ?? "",
      nombre: p.nombre,
      hasta:
        todasLasFacturas
          .filter((f) => f.proyecto_id === p.id && f.periodo_hasta)
          .map((f) => f.periodo_hasta as string)
          .sort()
          .at(-1) ?? null,
      tarifa: ((parts ?? []) as { proyecto_id: string; usd_por_dia: number }[])
        .filter((x) => x.proyecto_id === p.id)
        .reduce((a, x) => a + Number(x.usd_por_dia), 0),
    }));

  return (
    <div>
      {error && (
        <div className="info-box danger mb16">
          No se pudieron leer las facturas: {error.message}. Si dice que la
          relacion no existe, falta correr{" "}
          <span className="text-mono">supabase/migrations/0028_facturacion.sql</span>.
        </div>
      )}

      <AlertasBroker proyectos={brokerAlertas} hoy={hoy} conBoton />

      {todasLasFacturas.length > 0 && (
        <FiltrosFacturacion
          clientes={clientesDisponibles}
          buques={buquesDisponibles}
          cuantas={facturas.length}
          deCuantas={todasLasFacturas.length}
        />
      )}

      {/* LO PRIMERO: cuanto facturo cada negocio. Es la pregunta con la que
          se entra a esta pantalla, y antes habia que sumarla a mano entre
          las tablas de abajo. */}
      {unidades.map(({ moneda, unidades: filas, total, barras, t }) => (
        <div key={`unidades-${moneda}`} className="card">
          <div className="card-title">
            <span>Facturacion por unidad de negocio</span>
            <span className="text-muted">
              {total.facturas} {total.facturas === 1 ? "factura" : "facturas"} en{" "}
              {moneda} · {(total.porcentajeCobrado * 100).toFixed(1)}% cobrado
              {t?.promedioDiasAlCobro != null && (
                <> · {t.promedioDiasAlCobro} dias promedio al cobro</>
              )}
            </span>
          </div>
          <GraficoCobranza
            barras={barras}
            moneda={moneda as Moneda}
            totalesPorEstado={barraDe(total).partes}
            enlaces={Object.fromEntries(
              barras.map((b) => [
                b.nombre,
                {
                  facturado: hrefDeUnidad(b.nombre, b.nombre === total.unidad, "facturas"),
                  pendiente: hrefDeUnidad(b.nombre, b.nombre === total.unidad, "pendientes"),
                },
              ])
            )}
          />

          <div className="table-wrap mt16">
            <table className="tabla-lista tabla-meses">
              <thead>
                <tr>
                  <th>Unidad de negocio</th>
                  <th>Salidas</th>
                  <th>Facturado</th>
                  <th>Cobrado</th>
                  <th>% cobrado</th>
                  <th>Pendiente de cobro</th>
                  <th>Vencido</th>
                  <th>Sin facturar</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((u) => (
                  <FilaDeUnidad
                    key={u.unidad}
                    u={u}
                    moneda={moneda}
                    href={hrefDeUnidad(u.unidad, false, "facturas")}
                    facturadoHasta={facturadoHastaDe.get(u.unidad)}
                  />
                ))}
              </tbody>
              {filas.length > 1 && (
                <tfoot>
                  <tr className="fila-total">
                    <FilaDeUnidad
                      u={total}
                      moneda={moneda}
                      celdas
                      href={hrefDeUnidad(total.unidad, true, "facturas")}
                    />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <span className="hint">
            Todas las barras estan en la misma escala, asi que se comparan
            entre si. Cobrado, en plazo y vencido salen de las facturas;
            &quot;sin facturar&quot; es lo que falta facturar de las salidas
            ya cargadas.
            {t && t.comisiones > 0 && (
              <>
                {" "}
                Los importes son netos: se facturaron{" "}
                <span className="cifra">{plata(moneda, t.facturado)}</span> y la
                comision se llevo{" "}
                <span className="cifra">{plata(moneda, t.comisiones)}</span>.
              </>
            )}
            {t && t.cobrado > 0 && (
              <>
                {" "}
                De lo cobrado entraron{" "}
                <span className="cifra">{plata(moneda, t.cobradoEnUSD)}</span> en
                dolares y{" "}
                <span className="cifra">{plata(moneda, t.cobradoEnARS)}</span> en
                pesos.
              </>
            )}
          </span>
        </div>
      ))}

      {!error && hayFiltros && facturas.length === 0 && todasLasFacturas.length > 0 && (
        <div className="empty-state">Ninguna factura coincide con estos filtros.</div>
      )}

      {!error && todasLasFacturas.length === 0 && (
        <div className="empty-state">
          Todavia no hay facturas cargadas. Se cargan desde la ficha de un
          proyecto, con <strong>Nueva factura</strong>, o{" "}
          <Link href="/facturacion/nueva">
            <strong>desde aca eligiendo el proyecto</strong>
          </Link>
          .
        </div>
      )}

      {/* A donde llegan las barras y la tabla de unidades: todo lo facturado,
          ya filtrado por la unidad que se toco. */}
      <div id="facturas" style={{ scrollMarginTop: 16 }} />
      {grupos.map((grupo) => (
        <div key={grupo.id} className="card">
          <div className="card-title">
            <span className={`badge ${grupo.color}`}>
              {grupo.label} ({grupo.items.length})
            </span>
          </div>
          <div className="table-wrap">
            <table className="tabla-lista">
              <thead>
                <tr>
                  <th>Nro</th>
                  <th>Proyecto</th>
                  <th>Cliente</th>
                  <th>Buque</th>
                  <th>Emision</th>
                  <th>Vencimiento</th>
                  <th>Neto</th>
                  <th>Cobro</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {grupo.items.map((f) => {
                  const dias = diasAlCobro(f);
                  return (
                    <tr key={f.id}>
                      <td className="text-mono cel-nro">
                        {f.nro_factura ?? <span className="text-muted">sin nro</span>}
                      </td>
                      <td className="cel-compania">
                        {f.proyecto}
                        {f.salida && (
                          <div className="text-muted cel-sub">
                            {[f.nro_operacion, f.salida].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </td>
                      <td>
                        {f.compania ?? "-"}
                        {f.cliente_final && (
                          <div className="text-muted cel-sub">para {f.cliente_final}</div>
                        )}
                      </td>
                      <td className="text-muted">{f.buque ?? "—"}</td>
                      <td className="text-mono">{fechaLegible(f.fecha_emision)}</td>
                      <td className="text-mono">
                        {f.vencimiento ? (
                          fechaLegible(f.vencimiento)
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="text-mono cel-valor">
                        {plataExacta(f.moneda, netoDeFactura(f))}
                        {Number(f.comision) > 0 && (
                          <div className="text-muted cel-sub">
                            {plataExacta(f.moneda, Number(f.importe))} bruto
                          </div>
                        )}
                      </td>
                      <td className="text-mono">
                        {f.cobro_fecha ? (
                          <>
                            {fechaLegible(f.cobro_fecha)}
                            <div className="text-muted cel-sub">
                              en {f.cobro_moneda}
                              {dias !== null && ` · ${dias} dias`}
                            </div>
                          </>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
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
        </div>
      ))}

      {/* Lo que falta facturar, partido en dos por la espera de los 90 dias:
          lo que ya se puede consultar y lo que todavia no. Mezclado esconde
          justo lo que hay que hacer hoy (0032). */}
      <div id="pendientes" style={{ scrollMarginTop: 16 }} />
      {listasParaConsultar.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span className="badge b-amber">
              Listo para consultar al cliente ({listasParaConsultar.length})
            </span>
            <span className="text-muted cifra">
              {plata(
                listasParaConsultar[0]?.pendiente.salida.moneda ?? "USD",
                listasParaConsultar.reduce((a, e) => a + e.pendiente.pendiente, 0)
              )}
            </span>
          </div>

          <TablaDePendientes items={listasParaConsultar} />

          <div className="fila-acciones mt16">
            {clientesParaConsultar.map((c) => (
              <Link
                key={c.id}
                href={`/facturacion/estado-de-cuenta/${c.id}`}
                className="btn btn-amarillo btn-sm"
              >
                Estado de cuenta · {c.nombre}
              </Link>
            ))}
          </div>
          <span className="hint">
            Pasaron los dias de espera, asi que se le puede preguntar al cliente
            si autoriza facturar. El estado de cuenta es lo que se le manda.
          </span>
        </div>
      )}

      {esperando.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span className="badge b-gray">
              Esperando para poder facturar ({esperando.length})
            </span>
            <span className="text-muted cifra">
              {plata(
                esperando[0]?.pendiente.salida.moneda ?? "USD",
                esperando.reduce((a, e) => a + e.pendiente.pendiente, 0)
              )}
            </span>
          </div>

          <TablaDePendientes items={esperando} />

          <span className="hint">
            El trabajo termino pero todavia no se cumplieron los dias que hay
            que esperar antes de consultarle al cliente.
          </span>
        </div>
      )}
    </div>
  );
}

// La tabla de salidas pendientes de facturar. Se usa dos veces —las que ya se
// pueden consultar y las que estan esperando— y la unica diferencia es la
// fecha desde la que se puede preguntar.
function TablaDePendientes({
  items,
}: {
  items: EsperaParaFacturar<Operacion>[];
}) {
  return (
    <div className="table-wrap">
      <table className="tabla-lista">
        <thead>
          <tr>
            <th>Nro</th>
            <th>Salida</th>
            <th>Buque</th>
            <th>Termino</th>
            <th>Se puede consultar</th>
            <th>Valor</th>
            <th>Facturado</th>
            <th>Falta facturar</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map(({ pendiente, habilitaEl, habilitado, faltan }) => {
            const o = pendiente.salida;
            return (
              <tr key={o.id}>
                <td className="text-mono cel-nro">{o.nro_operacion ?? "-"}</td>
                <td className="cel-compania">
                  <span className="cel-texto">{o.nombre}</span>
                </td>
                <td className="text-muted">{o.buque ?? "—"}</td>
                <td className="text-mono">{fechaLegible(o.fecha_fin)}</td>
                <td className="text-mono">
                  {habilitaEl === null ? (
                    <span className="text-muted">sin espera</span>
                  ) : (
                    <>
                      {fechaLegible(habilitaEl)}
                      {!habilitado && faltan !== null && (
                        <div className="text-muted cel-sub">
                          faltan {faltan} dias
                        </div>
                      )}
                    </>
                  )}
                </td>
                <td className="text-mono cel-valor">
                  {plataExacta(o.moneda, pendiente.valor)}
                </td>
                <td className="text-mono cel-valor">
                  {pendiente.facturado > 0 ? (
                    plataExacta(o.moneda, pendiente.facturado)
                  ) : (
                    <span className="text-muted">—</span>
                  )}
                </td>
                <td className="text-mono cel-valor">
                  <strong>{plataExacta(o.moneda, pendiente.pendiente)}</strong>
                </td>
                <td style={{ textAlign: "right" }}>
                  <Link
                    href={`/facturacion/nueva?proyecto=${o.proyecto_id}&operacion=${o.id}`}
                    className="btn btn-ghost btn-sm"
                  >
                    Facturar
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Una linea del resumen por unidad de negocio. Se usa para cada unidad y para
// el total, que es la misma fila con la regla navy encima: `celdas` dice que
// el <tr> ya lo pone quien llama, porque el total vive en el <tfoot>.
function FilaDeUnidad({
  u,
  moneda,
  celdas = false,
  href,
  facturadoHasta,
}: {
  u: UnidadDeNegocio;
  moneda: Moneda;
  celdas?: boolean;
  // A donde lleva el nombre: el listado de lo facturado de esa unidad.
  href: string;
  // Hasta que fecha se facturo, para lo que se factura por periodo.
  facturadoHasta?: string;
}) {
  const cero = (v: number, nodo: React.ReactNode) =>
    v === 0 ? <span className="text-muted">—</span> : nodo;

  const contenido = (
    <>
      <td>
        <Link href={href} className="fila-unidad-link">
          <strong>{u.unidad}</strong>
        </Link>
        {facturadoHasta && (
          <div className="text-muted cel-sub">
            Facturado hasta <span className="text-mono">{fechaLegible(facturadoHasta)}</span>
          </div>
        )}
      </td>
      <td className="text-mono">{u.salidas || <span className="text-muted">—</span>}</td>
      <td className="text-mono cel-valor">
        <strong>{cero(u.facturado, plata(moneda, u.facturado))}</strong>
        {u.facturas > 0 && (
          <div className="text-muted cel-sub">
            {u.facturas} {u.facturas === 1 ? "factura" : "facturas"}
          </div>
        )}
      </td>
      <td className="text-mono cel-valor">{cero(u.cobrado, plata(moneda, u.cobrado))}</td>
      <td className="text-mono">
        {u.facturado > 0 ? (
          `${(u.porcentajeCobrado * 100).toFixed(0)}%`
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className="text-mono cel-valor">{cero(u.enPlazo, plata(moneda, u.enPlazo))}</td>
      <td className="text-mono cel-valor">{cero(u.vencido, plata(moneda, u.vencido))}</td>
      <td className="text-mono cel-valor">
        {cero(u.sinFacturar, plata(moneda, u.sinFacturar))}
      </td>
    </>
  );

  return celdas ? contenido : <tr>{contenido}</tr>;
}

// Una unidad de negocio dibujada como barra apilada: los mismos cuatro
// estados del tablero, en el orden de ESTADOS_DE_COBRANZA, que no es
// decorativo —verde y rojo nunca quedan pegados, que es el par que no se
// distingue en deuteranopia—.
function barraDe(u: UnidadDeNegocio): BarraDeCobranza {
  const partes = [
    { estado: "cobrado" as const, monto: u.cobrado },
    { estado: "en_plazo" as const, monto: u.enPlazo },
    { estado: "sin_facturar" as const, monto: u.sinFacturar },
    { estado: "vencido" as const, monto: u.vencido },
  ];
  return {
    nombre: u.unidad,
    total: partes.reduce((a, p) => a + p.monto, 0),
    partes,
  };
}
