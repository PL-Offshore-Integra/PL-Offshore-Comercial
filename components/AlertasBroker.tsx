import Link from "next/link";
import { fechaLegible } from "@/lib/fechas";
import { alertasDeBroker, type ProyectoBroker } from "@/lib/alertaBroker";

const usd = (v: number) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD" }).format(v);
const corta = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`;
const diasTxt = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

// Los avisos de facturacion del broker: uno por buque que lo necesite. Es el
// mismo en el Dashboard de Broker y en Facturacion. Con `conBoton`, cada aviso
// lleva un acceso directo a facturar ese proyecto.
export default function AlertasBroker({
  proyectos,
  hoy,
  conBoton = false,
}: {
  proyectos: ProyectoBroker[];
  hoy: string;
  conBoton?: boolean;
}) {
  const alertas = alertasDeBroker(proyectos, hoy);
  if (alertas.length === 0) return null;

  return (
    <>
      {alertas.map((a) => {
        const p = a.proyecto;
        return (
          <div key={p.id} className={`info-box ${a.nivel === "rojo" ? "danger" : "warn"} mb16`}>
            <div className="flex-between">
              <div>
                <strong>
                  {p.nro.replace("-2026", "")} · {p.nombre.replace("Broker FIT · ", "")}:
                </strong>{" "}
                {p.mesVencido
                  ? `ya se puede ${p.pideOC ? "pedir la OC y " : ""}facturar el periodo ${fechaLegible(a.sugeridoDesde)} → ${fechaLegible(a.sugeridoHasta)}.`
                  : a.sinCubrir > 0
                  ? `faltan facturar ${diasTxt(a.sinCubrir)}. Lo facturado llega hasta el ${fechaLegible(p.hasta)} y hoy es ${fechaLegible(hoy)}.`
                  : a.sinCubrir === 0
                    ? `lo facturado llega justo hasta hoy (${fechaLegible(p.hasta)}). Manana ya queda sin cubrir.`
                    : `lo facturado llega hasta el ${fechaLegible(p.hasta)}: quedan ${diasTxt(-a.sinCubrir)} de cobertura.`}
                <div className="hint" style={{ marginTop: 4 }}>
                  Seria facturar el periodo {corta(a.sugeridoDesde)} → {corta(a.sugeridoHasta)} ({a.sugeridoDias} dias)
                  {a.sugeridoImporte !== null && ` por ${usd(a.sugeridoImporte)}`}. Es una sugerencia por
                  continuidad; las fechas las confirmas vos.
                </div>
              </div>
              {conBoton && (
                <Link
                  href={`/facturacion/nueva?proyecto=${p.id}&desde=${a.sugeridoDesde}&hasta=${a.sugeridoHasta}${
                    a.sugeridoImporte !== null ? `&importe=${a.sugeridoImporte}` : ""
                  }`}
                  className="btn btn-amarillo btn-sm"
                >
                  Facturar
                </Link>
              )}
            </div>
          </div>
        );
      })}
    </>
  );
}
