"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// El buque nuestro, elegido del maestro de centros de costo (0038).
//
// Solo ofrece los buques que le competen a Comercial: segmento "buque" y
// 'comercial' entre los modulos que lo ven. No es todo el maestro (no esta
// Administracion, ni Astillero, ni las camionetas).
//
// Viajan dos campos: `centro_costo_id`, que es lo que usa Finanzas para
// imputar costos, y `buque`, el nombre en texto, que se mantiene porque el
// resto del modulo todavia lo lee. El nombre sale del centro elegido.
//
// Los trabajos brokereados (MMA Majestic, Hulk II) tienen buque pero no centro
// de costo, y eso es legitimo: el buque no es nuestro. Para no borrarles el
// texto al editarlos, si el buque guardado no esta en la lista aparece como
// una opcion mas y se conserva.
type Centro = { id: string; nombre: string };

export default function BuquePicker({
  centroId,
  buque,
  label = "Buque",
  ayuda,
}: {
  centroId?: string | null;
  buque?: string | null;
  label?: string;
  ayuda?: string;
}) {
  const [centros, setCentros] = useState<Centro[] | null>(null);
  const [elegido, setElegido] = useState<string>(centroId ?? "");

  useEffect(() => {
    let vivo = true;
    createClient()
      .schema("public")
      .from("centros_costo")
      .select("id, nombre")
      .eq("segmento", "buque")
      .contains("visible_modulos", ["comercial"])
      .order("nombre")
      .then(({ data }) => {
        if (vivo) setCentros((data ?? []) as Centro[]);
      });
    return () => {
      vivo = false;
    };
  }, []);

  const lista = centros ?? [];
  const textoGuardado = (buque ?? "").trim();
  const sueltoSinCentro =
    textoGuardado !== "" &&
    !centroId &&
    !lista.some((c) => c.nombre.toLowerCase() === textoGuardado.toLowerCase());

  const centro = lista.find((c) => c.id === elegido);
  // El texto que viaja: el nombre del centro; si no hay centro, el texto que
  // ya tenia (los brokereados), o vacio si se eligio "sin buque".
  const nombre =
    centros === null
      ? textoGuardado
      : centro
        ? centro.nombre
        : elegido === "" && sueltoSinCentro
          ? textoGuardado
          : "";

  return (
    <div className="fg">
      <label>{label}</label>
      {/* Mientras carga la lista el desplegable no viaja: se mandan los valores que ya tenia. */}
      {centros === null && <input type="hidden" name="centro_costo_id" value={centroId ?? ""} />}
      <select
        name={centros === null ? undefined : "centro_costo_id"}
        value={elegido}
        onChange={(e) => setElegido(e.target.value)}
        disabled={centros === null}
      >
        <option value="">
          {centros === null
            ? "Cargando..."
            : sueltoSinCentro
              ? `${textoGuardado} (sin centro de costo)`
              : "Sin buque"}
        </option>
        {lista.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nombre}
          </option>
        ))}
      </select>
      <input type="hidden" name="buque" value={nombre} />
      {ayuda && <span className="hint">{ayuda}</span>}
    </div>
  );
}
