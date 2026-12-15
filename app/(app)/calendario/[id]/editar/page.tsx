import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonGuardar } from "@/components/BotonGuardar";
import { createClient } from "@/lib/supabase/server";
import type { Evento } from "@/lib/types";
import { updateEvento } from "../../actions";

export default async function EditarEventoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("eventos").select("*").eq("id", id).single();
  if (!data) notFound();
  const e = data as Evento;

  const update = updateEvento.bind(null, e.id);

  return (
    <div className="card" style={{ maxWidth: 640 }}>
      <div className="card-title">Editar evento</div>
      <form action={update}>
        <div className="form-grid">
          <div className="fg">
            <label>Fecha</label>
            <input type="date" name="fecha" defaultValue={e.fecha ? e.fecha.slice(0, 10) : ""} />
            <div className="hint">Dejala vacia si todavia no se anuncio la fecha.</div>
          </div>
          <div className="fg">
            <label>Evento</label>
            <input name="evento" defaultValue={e.evento} required />
          </div>
          <div className="fg">
            <label>Lugar</label>
            <input name="lugar" defaultValue={e.lugar ?? ""} />
          </div>
          <div className="fg">
            <label>Referencias (URL)</label>
            <input name="referencias" defaultValue={e.referencias ?? ""} />
          </div>
        </div>
        <div className="flex-gap mb16">
          <label className="flex-gap" style={{ fontSize: 14 }}>
            <input
              type="checkbox"
              name="participa_terra_mare"
              defaultChecked={e.participa_terra_mare}
            />{" "}
            Terra Mare
          </label>
          <label className="flex-gap" style={{ fontSize: 14 }}>
            <input
              type="checkbox"
              name="participa_clean_sea"
              defaultChecked={e.participa_clean_sea}
            />{" "}
            Clean Sea
          </label>
          <label className="flex-gap" style={{ fontSize: 14 }}>
            <input
              type="checkbox"
              name="participa_parana_logistica"
              defaultChecked={e.participa_parana_logistica}
            />{" "}
            Parana Logistica
          </label>
        </div>
        <div className="flex-gap">
          <BotonGuardar />
          <Link href="/calendario" className="btn">
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}
