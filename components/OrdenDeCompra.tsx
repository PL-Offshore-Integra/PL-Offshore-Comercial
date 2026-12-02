import { guardarOrdenDeCompra } from "@/app/(app)/operaciones/actions";
import SubirAdjuntos from "@/components/SubirAdjuntos";
import { pesoLegible } from "@/lib/adjuntos";
import { fechaLegible } from "@/lib/fechas";
import { ETIQUETA_OC, type EstadoOC } from "@/lib/oc";

// La orden de compra del cliente para un hire statement. Numero, fecha de
// llegada y PDF. Cuando esta cargada, deja armado el borrador de mail para
// administracion: es un mailto, o sea que el mail se abre en el cliente de
// correo para que lo revise y lo envie quien lo prepara (no se manda solo ni
// se adjunta nada por su cuenta; el PDF se arrastra a mano).
export default function OrdenDeCompra({
  operacionId,
  proyectoId,
  estado,
  numero,
  recibidaEl,
  pdfs,
  usado,
  mail,
}: {
  operacionId: string;
  proyectoId: string;
  estado: EstadoOC | null;
  numero: string | null;
  recibidaEl: string | null;
  pdfs: { id: string; nombre: string; url: string | null; tamano: number | null; quitar: () => Promise<void> }[];
  usado: number;
  // Asunto y cuerpo del borrador, ya armados por la pagina.
  mail: { asunto: string; cuerpo: string } | null;
}) {
  const guardar = guardarOrdenDeCompra.bind(null, operacionId, proyectoId);
  const etiqueta = estado ? ETIQUETA_OC[estado] : null;
  const href =
    mail && numero
      ? `mailto:?subject=${encodeURIComponent(mail.asunto)}&body=${encodeURIComponent(mail.cuerpo)}`
      : null;

  return (
    <div className="card">
      <div className="card-title">
        <span>Orden de compra</span>
        {etiqueta ? (
          <span className={`badge ${etiqueta.color}`}>{etiqueta.label}</span>
        ) : (
          <span className="text-muted">Sin pendiente</span>
        )}
      </div>

      <form action={guardar} className="form-grid mb16">
        <div className="fg">
          <label htmlFor="oc_numero">Numero de OC</label>
          <input id="oc_numero" name="oc_numero" defaultValue={numero ?? ""} />
        </div>
        <div className="fg">
          <label htmlFor="oc_recibida_el">Recibida el</label>
          <input
            id="oc_recibida_el"
            name="oc_recibida_el"
            type="date"
            defaultValue={recibidaEl ?? ""}
          />
        </div>
        <div className="fg" style={{ alignSelf: "end" }}>
          <button type="submit" className="btn btn-amarillo btn-sm">
            Guardar OC
          </button>
        </div>
      </form>
      <div className="text-muted mb16">
        {numero
          ? `OC ${numero}${recibidaEl ? ` · recibida el ${fechaLegible(recibidaEl)}` : ""}. Dejando el numero vacio se borra.`
          : "Cuando llegue la OC del cliente, cargala aca: el statement queda como OC recibida."}
      </div>

      {pdfs.length > 0 && (
        <div className="table-wrap mb16">
          <table>
            <tbody>
              {pdfs.map((a) => (
                <tr key={a.id}>
                  <td>
                    {a.url ? (
                      <a href={a.url} target="_blank" rel="noreferrer">
                        {a.nombre}
                      </a>
                    ) : (
                      a.nombre
                    )}
                  </td>
                  <td className="text-mono">{pesoLegible(a.tamano)}</td>
                  <td style={{ textAlign: "right" }}>
                    <form action={a.quitar}>
                      <button type="submit" className="btn btn-danger btn-sm">
                        Borrar
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SubirAdjuntos
        entidad="operacion"
        id={operacionId}
        clase="oc"
        usado={usado}
        etiqueta="Subir PDF de la OC"
      />

      {href && (
        <div style={{ marginTop: 16 }}>
          <a href={href} className="btn btn-ghost btn-sm">
            Preparar mail a administracion
          </a>
          <span className="text-muted">
            {" "}
            Abre un borrador sin destinatario ni adjunto: lo revisas y lo envias vos.
          </span>
        </div>
      )}
    </div>
  );
}
