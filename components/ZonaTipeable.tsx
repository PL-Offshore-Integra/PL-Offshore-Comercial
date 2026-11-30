"use client";

import { useMemo, useRef, useState } from "react";
import { etiquetaTipoZona, TIPOS_ZONA, type TipoZona, type Zona } from "@/lib/types";

// La zona de una salida: se escribe, y mientras se escribe aparecen las
// opciones que coinciden. No se obliga a elegir de la lista.
//
// Si el lugar no esta, el ultimo renglon de la lista ofrece crearlo, como el
// "Crear Proveedor" de Xubio: abre un cuadro donde se confirma el nombre y se
// dice que es. Ahi no se escribe nada en la base —el servidor crea el lugar al
// guardar la salida (resolverZona)—, asi que abandonar el formulario no deja
// zonas sueltas.
//
// Se hace a mano y no con <datalist> porque el desplegable del navegador no
// aparece solo al tipear.

// Sin tildes ni mayusculas: "ALFA", "alfa" y "Alfá" son la misma busqueda.
const limpio = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

export default function ZonaTipeable({
  zonas,
  zonaId,
  label,
  ayuda,
}: {
  zonas: Zona[];
  zonaId?: string | null;
  label: string;
  ayuda?: string;
}) {
  const [texto, setTexto] = useState(zonas.find((z) => z.id === zonaId)?.nombre ?? "");
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(-1);

  // Lo que se decidio en el cuadro de "Crear zona": que es el lugar nuevo.
  // Viaja al servidor junto con el nombre.
  const [tipoNuevo, setTipoNuevo] = useState<TipoZona | null>(null);
  const cuadro = useRef<HTMLDialogElement>(null);
  const [nombreCuadro, setNombreCuadro] = useState("");
  const [tipoCuadro, setTipoCuadro] = useState<TipoZona>("puerto");

  // Las que contienen lo escrito, con las que EMPIEZAN igual primero: al
  // escribir "al" interesa Alfa antes que Valparaiso.
  const opciones = useMemo(() => {
    const q = limpio(texto);
    if (!q) return zonas.slice(0, 8);
    const coinciden = zonas.filter((z) => limpio(z.nombre).includes(q));
    coinciden.sort((a, b) => {
      const ea = limpio(a.nombre).startsWith(q) ? 0 : 1;
      const eb = limpio(b.nombre).startsWith(q) ? 0 : 1;
      return ea - eb || a.nombre.localeCompare(b.nombre, "es");
    });
    return coinciden.slice(0, 8);
  }, [texto, zonas]);

  // Lo escrito es exactamente una de las existentes: no hay nada que crear.
  const existe = zonas.some((z) => limpio(z.nombre) === limpio(texto));
  const puedeCrear = texto.trim() !== "" && !existe;

  const elegir = (z: Zona) => {
    setTexto(z.nombre);
    setTipoNuevo(null);
    setAbierto(false);
    setActivo(-1);
  };

  const abrirCuadro = () => {
    setNombreCuadro(texto.trim());
    setTipoCuadro(tipoNuevo ?? "puerto");
    setAbierto(false);
    cuadro.current?.showModal();
  };

  const confirmarCuadro = () => {
    const nombre = nombreCuadro.trim();
    if (!nombre) return;
    // Si el nombre ya existe en el maestro no hay nada que crear: se elige.
    const ya = zonas.find((z) => limpio(z.nombre) === limpio(nombre));
    setTexto(ya ? ya.nombre : nombre);
    setTipoNuevo(ya ? null : tipoCuadro);
    cuadro.current?.close();
  };

  // Hay una fila mas, la de crear, cuando lo escrito no existe.
  const filas = opciones.length + (puedeCrear ? 1 : 0);
  const filaCrear = opciones.length;

  return (
    <div className="fg" style={{ position: "relative" }}>
      <label>{label}</label>
      <input
        name="zona_texto"
        value={texto}
        autoComplete="off"
        placeholder="Zona Alfa"
        onChange={(e) => {
          setTexto(e.target.value);
          setTipoNuevo(null);
          setAbierto(true);
          setActivo(-1);
        }}
        onFocus={() => setAbierto(true)}
        // Un retraso corto para que el clic en una opcion llegue antes de que
        // el blur la cierre.
        onBlur={() => setTimeout(() => setAbierto(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setAbierto(true);
            setActivo((i) => Math.min(i + 1, filas - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActivo((i) => Math.max(i - 1, 0));
          } else if (e.key === "Enter" && abierto && activo >= 0) {
            // Elegir una opcion no debe enviar el formulario.
            e.preventDefault();
            if (puedeCrear && activo === filaCrear) abrirCuadro();
            else if (opciones[activo]) elegir(opciones[activo]);
          } else if (e.key === "Escape") {
            setAbierto(false);
          }
        }}
      />
      {tipoNuevo && <input type="hidden" name="zona_nueva_tipo" value={tipoNuevo} />}

      {abierto && filas > 0 && !(opciones.length === 1 && existe) && (
        <ul className="zona-opciones" role="listbox">
          {opciones.map((z, i) => (
            <li
              key={z.id}
              role="option"
              aria-selected={i === activo}
              className={i === activo ? "activa" : undefined}
              onMouseDown={(e) => {
                e.preventDefault();
                elegir(z);
              }}
              onMouseEnter={() => setActivo(i)}
            >
              <span>{z.nombre}</span>
              <span className="text-muted">{etiquetaTipoZona(z.tipo)}</span>
            </li>
          ))}
          {puedeCrear && (
            <li
              role="option"
              aria-selected={activo === filaCrear}
              className={`zona-crear${activo === filaCrear ? " activa" : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                abrirCuadro();
              }}
              onMouseEnter={() => setActivo(filaCrear)}
            >
              <span>
                Crear zona * <strong>&quot;{texto.trim()}&quot;</strong>
              </span>
            </li>
          )}
        </ul>
      )}

      <span className="hint">
        {puedeCrear
          ? tipoNuevo
            ? `Se crea como "${etiquetaTipoZona(tipoNuevo)}", sin coordenadas, al guardar.`
            : "No esta en el maestro. Elegi 'Crear zona' o se crea sin coordenadas al guardar."
          : (ayuda ?? "Escribila o elegila de las sugeridas.")}
      </span>

      {/* El cuadro de alta. Sin <form> propio: ya estamos adentro del
          formulario de la salida y un form anidado no es valido. Los campos no
          llevan `name`, asi que no viajan; lo que se decide vuelve por el
          estado de arriba. */}
      <dialog
        ref={cuadro}
        className="modal"
        onKeyDown={(e) => {
          // Enter en el cuadro no tiene que enviar la salida que esta atras.
          if (e.key === "Enter") {
            e.preventDefault();
            confirmarCuadro();
          }
        }}
      >
        <div className="modal-titulo">Nueva zona</div>
        <div className="fg mb16">
          <label>Nombre</label>
          <input
            value={nombreCuadro}
            onChange={(e) => setNombreCuadro(e.target.value)}
            autoFocus
          />
        </div>
        <div className="fg mb16">
          <label>Que es</label>
          <select
            value={tipoCuadro}
            onChange={(e) => setTipoCuadro(e.target.value as TipoZona)}
          >
            {TIPOS_ZONA.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <span className="hint">
            Queda sin coordenadas. Sirve igual para agrupar y filtrar; para el
            mapa, la posicion se carga despues en Zonas.
          </span>
        </div>
        <div className="modal-pie">
          <button type="button" className="btn btn-ghost" onClick={() => cuadro.current?.close()}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" onClick={confirmarCuadro}>
            Crear zona
          </button>
        </div>
      </dialog>
    </div>
  );
}
