"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { BotonPrivado, PrivadoProvider } from "./Privado";

type NavItem = { href: string; label: string };

// Una sola lista, sin titulos de grupo: con nueve pantallas los encabezados
// —Comercial, Maestros, Eventos, Resumen— ocupaban mas lugar que lo que
// ordenaban. El Dashboard primero, que es por donde se empieza a mirar.
const NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/oportunidades", label: "Oportunidades" },
  { href: "/proyectos", label: "Proyectos" },
  { href: "/facturacion", label: "Facturacion" },
  { href: "/mapa", label: "Mapa de trabajos" },
  { href: "/ocupacion", label: "Ocupacion de flota" },
  { href: "/track-record", label: "Track record" },
  { href: "/clientes", label: "Clientes" },
  { href: "/broker", label: "Broker PL" },
  { href: "/plantillas", label: "Plantillas de proyecto" },
  { href: "/zonas", label: "Zonas y puertos" },
  { href: "/calendario", label: "Calendario de Ferias" },
];

const SECCIONES: Record<string, { grupo: string; titulo: string; sub: string }> = {
  "/oportunidades": {
    grupo: "Comercial",
    titulo: "Oportunidades",
    sub: "Oportunidades comerciales de PL Offshore.",
  },
  "/proyectos": {
    grupo: "Comercial",
    titulo: "Proyectos",
    sub: "Los trabajos ganados, con sus salidas: lo firmado, lo ejecutado y el contrato.",
  },
  "/facturacion": {
    grupo: "Comercial",
    titulo: "Facturacion",
    sub: "Que se facturo, que se cobro, que esta vencido y que falta facturar.",
  },
  "/track-record": {
    grupo: "Comercial",
    titulo: "Track record",
    sub: "Lo que hizo la empresa: los trabajos historicos y los proyectos terminados.",
  },
  "/clientes": {
    grupo: "Maestros",
    titulo: "Clientes",
    sub: "El maestro de clientes: empresas, contactos y su historia comercial.",
  },
  "/plantillas": {
    grupo: "Maestros",
    titulo: "Plantillas de proyecto",
    sub: "El punto de partida de los trabajos que se repiten: cliente, buque y tarifas.",
  },
  "/mapa": {
    grupo: "Comercial",
    titulo: "Mapa de trabajos",
    sub: "Donde se harian los posibles, donde se esta trabajando y donde se trabajo.",
  },
  // El mapa dice donde; esto dice cuando. Van pegados en el menu por eso.
  "/ocupacion": {
    grupo: "Comercial",
    titulo: "Ocupacion de flota",
    sub: "Que buque esta tomado y hasta cuando, con lo firme y lo que se esta cotizando.",
  },
  "/zonas": {
    grupo: "Maestros",
    titulo: "Zonas y puertos",
    sub: "Cada lugar donde se trabaja, una vez, con sus coordenadas.",
  },
  // Broker es una linea de negocio y no un maestro: PL cobra comision por
  // colocar tonelaje de otros. Por eso son dos mitades en la misma seccion
  // —el tonelaje que se ofrece y la lista a la que se le ofrece— y no dos
  // renglones sueltos del menu.
  "/broker": {
    grupo: "Comercial",
    titulo: "Broker PL",
    sub: "Lo que se factura, lo que se reparte con los socios y lo que se les debe.",
  },
  "/broker/resultado": {
    grupo: "Comercial",
    titulo: "Broker PL · Resultado",
    sub: "El brokeraje devengado mes a mes y lo que se le debe a cada socio.",
  },
  "/broker/tonelaje": {
    grupo: "Comercial",
    titulo: "Broker PL · Tonelaje",
    sub: "La flota propia, lo que PL brokereo, y que hay en el mercado para ofrecer.",
  },
  "/broker/contactos": {
    grupo: "Comercial",
    titulo: "Broker PL · Mailing list",
    sub: "Armadores, brokers y operadores a los que se les ofrece tonelaje.",
  },
  "/calendario": {
    grupo: "Eventos",
    titulo: "Calendario de Ferias",
    sub: "Proximas ferias y conferencias del sector, y que empresa participa en cada una.",
  },
  "/dashboard": {
    grupo: "Resumen",
    titulo: "Dashboard",
    sub: "Oportunidades, proyectos y facturacion: en que anda cada cosa y cuanto.",
  },
};

function seccionFor(pathname: string) {
  if (SECCIONES[pathname]) return SECCIONES[pathname];
  if (pathname === "/proyectos/nuevo") {
    // El titulo no distingue los dos caminos —convertir una oportunidad o
    // cargar de cero— porque eso lo define el query string y este encabezado
    // se dibuja del lado del cliente. Lo aclara la propia pantalla.
    return {
      grupo: "Comercial",
      titulo: "Nuevo proyecto",
      sub: "Desde una oportunidad ganada, o desde cero si el trabajo no paso por una cotizacion.",
    };
  }
  // Las salidas viven dentro del proyecto:
  // /proyectos/<id>/operaciones/nueva y /proyectos/<id>/operaciones/<opId>.
  if (pathname.endsWith("/operaciones/nueva")) {
    return {
      grupo: "Comercial",
      titulo: "Nueva salida",
      sub: "El trabajo concreto, con sus fechas, su buque y su tarifa.",
    };
  }
  if (pathname.endsWith("/hire-statement/nuevo")) {
    return {
      grupo: "Comercial",
      titulo: "Nuevo hire statement",
      sub: "El hire y, si va, lo demas que se le cobra al cliente.",
    };
  }
  if (pathname.endsWith("/hire-statement")) {
    return {
      grupo: "Comercial",
      titulo: "Hire statement",
      sub: "El documento listo para sacar en PDF.",
    };
  }
  if (pathname.endsWith("/calculo")) {
    return {
      grupo: "Comercial",
      titulo: "Calculo de la salida",
      sub: "El documento que se le manda al cliente para que de el OK.",
    };
  }
  if (pathname.includes("/operaciones/")) {
    return { grupo: "Comercial", titulo: "Salida", sub: "" };
  }
  if (pathname.startsWith("/proyectos/")) {
    return { grupo: "Comercial", titulo: "Proyecto", sub: "" };
  }
  if (pathname === "/plantillas/nueva") {
    return {
      grupo: "Maestros",
      titulo: "Nueva plantilla",
      sub: "Lo que se repite en cada proyecto de este tipo.",
    };
  }
  if (pathname.startsWith("/plantillas/")) {
    return { grupo: "Maestros", titulo: "Plantilla", sub: "" };
  }
  if (pathname === "/facturacion/por-mes") {
    return {
      grupo: "Comercial",
      titulo: "Facturacion por buque y mes",
      sub: "Cuanto produjo cada buque mes a mes, y cuanto de eso entro.",
    };
  }
  if (pathname === "/facturacion/nueva") {
    return {
      grupo: "Comercial",
      titulo: "Nueva factura",
      sub: "Cuelga de un proyecto, y puede facturar una salida puntual o un periodo.",
    };
  }
  if (pathname.includes("/estado-de-cuenta/")) {
    return {
      grupo: "Comercial",
      titulo: "Estado de cuenta",
      sub: "Lo que esta en condiciones de facturarse, para mandarselo al cliente.",
    };
  }
  if (pathname.startsWith("/facturacion/")) {
    return { grupo: "Comercial", titulo: "Factura", sub: "" };
  }
  if (pathname === "/zonas/nueva") {
    return {
      grupo: "Maestros",
      titulo: "Nueva zona",
      sub: "Un lugar del maestro: como se llama y donde queda.",
    };
  }
  if (pathname.startsWith("/zonas/")) {
    return { grupo: "Maestros", titulo: "Zona", sub: "" };
  }
  if (pathname === "/broker/tonelaje/nuevo") {
    return {
      grupo: "Comercial",
      titulo: "Nuevo buque",
      sub: "Una ficha del maestro. Se puede cargar incompleta: lo que el papel no diga queda vacio.",
    };
  }
  if (pathname.startsWith("/broker/tonelaje/")) {
    return { grupo: "Comercial", titulo: "Buque", sub: "" };
  }
  if (pathname === "/broker/contactos/nuevo") {
    return {
      grupo: "Comercial",
      titulo: "Nuevo contacto",
      sub: "Alguien mas para la lista. El mail es lo unico que hace falta.",
    };
  }
  if (pathname.startsWith("/broker/contactos/")) {
    return { grupo: "Comercial", titulo: "Contacto", sub: "" };
  }
  if (pathname === "/oportunidades/nueva") {
    return {
      grupo: "Comercial",
      titulo: "Nueva oportunidad",
      sub: "Nace en curso; se marca adjudicada o cancelada desde el listado.",
    };
  }
  if (pathname.startsWith("/oportunidades/")) {
    return { grupo: "Comercial", titulo: "Editar oportunidad", sub: "" };
  }
  const base = "/" + pathname.split("/")[1];
  return SECCIONES[base] ?? { grupo: "Comercial", titulo: "Comercial", sub: "" };
}

export default function Shell({
  userEmail,
  children,
}: {
  userEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const seccion = seccionFor(pathname);
  const inicial = (userEmail || "C").replace(/@.*$/, "").slice(0, 2).toUpperCase();

  // En pantalla chica la navegacion se acuesta y hay que deslizarla: con once
  // secciones no entran todas. Al cambiar de pantalla se corre sola para que
  // la actual quede a la vista, que es lo que evita que uno crea que la
  // navegacion se movio de lugar.
  //
  // Solo cuando esta acostada de verdad: si no desborda, `scrollIntoView`
  // no tiene nada que hacer y evitamos que toque el scroll de la pagina.
  const refNav = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const nav = refNav.current;
    if (!nav) return;

    // La cuenta va a mano y no con `scrollIntoView`. Las dos cosas se
    // midieron en el navegador y las dos fallaban:
    //
    //   `scrollIntoView({behavior:"smooth"})` dejaba el item cortado a la
    //   derecha, porque la animacion arranca antes de que terminen de cargar
    //   las tipografias y los anchos todavia cambian.
    //
    //   Preguntar `scrollWidth > clientWidth` afuera, una sola vez, no
    //   centraba nada: en el primer frame la tira todavia no desborda y el
    //   guardia se saltaba el centrado entero.
    //
    // Por eso la pregunta esta adentro —se evalua cuando toca correr— y se
    // corre dos veces: en el frame siguiente y de nuevo cuando las
    // tipografias estan listas.
    const centrar = () => {
      // Si no desborda es el sidebar vertical de siempre: nada que correr.
      if (nav.scrollWidth <= nav.clientWidth) return;
      const activo = nav.querySelector<HTMLElement>(".ni.active");
      if (!activo) return;
      nav.scrollLeft = activo.offsetLeft - (nav.clientWidth - activo.offsetWidth) / 2;
    };

    const id = requestAnimationFrame(centrar);
    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready.then(centrar).catch(() => {});
    }
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <PrivadoProvider>
      <header className="appbar">
        <img src="/integra-isotipo-white.svg" alt="INTEGRA" className="appbar-iso" />
        <span className="appbar-div" />
        <span className="appbar-instance">PL Offshore</span>
        <div className="appbar-tools">
          {/* Primero el boton de tapar y despues el usuario: en el telefono el
              mail se esconde y este tiene que quedar igual a mano. */}
          <BotonPrivado />
          <span className="appbar-avatar">{inicial}</span>
          <span className="appbar-user">{userEmail}</span>
          <button className="appbar-link" onClick={handleLogout}>
            Cerrar sesion
          </button>
        </div>
      </header>

      <div className="shell">
        <nav className="sidebar">
          {/* El logo lleva al Dashboard, que es la pantalla de inicio. Es lo
              que uno espera de un logo arriba a la izquierda. */}
          <Link href="/dashboard" className="sidebar-header">
            <img src="/PL.png" alt="PL Offshore" className="sidebar-logo-img" />
            <div>
              <div className="sidebar-logo-main">Comercial</div>
              <div className="sidebar-logo-sub">PL Offshore</div>
            </div>
          </Link>

          {/* Numeros en Saira 900 en lugar de iconos. El design system no
              define iconografia y la ausencia es deliberada: la marca
              sustituye iconos por numeracion, tipografia y color. La
              alternativa que contempla —Lucide con stroke 1.5— la tiene que
              aprobar Marketing Corporativo, asi que no se usa.

              La numeracion corre sobre todo el menu: es un indice de
              secciones. */}
          <div className="sidebar-nav" ref={refNav}>
            {NAV.map((item, i) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`ni ${active ? "active" : ""}`}
                >
                  <span className="ni-num">{String(i + 1).padStart(2, "0")}</span>
                  <span className="ni-label">{item.label}</span>
                </Link>
              );
            })}
          </div>

          <div className="sidebar-foot">
            <div className="sidebar-foot-meta">
              <div>COMERCIAL v1.0</div>
              <div>POWERED BY INTEGRA</div>
            </div>
          </div>
        </nav>

        <div className="main">
          <div className="pagehead">
            <div className="crumb">
              <span>Comercial</span>
              <span>/</span>
              <span className="crumb-current">{seccion.titulo}</span>
            </div>
            <div className="pagehead-row">
              <div>
                <h1>{seccion.titulo}</h1>
                {seccion.sub && <p>{seccion.sub}</p>}
              </div>
              {pathname === "/oportunidades" && (
                <div className="pagehead-actions">
                  {/* Amarillo sobre navy, como el CTA principal del sitio. */}
                  <Link href="/oportunidades/nueva" className="btn btn-amarillo">
                    Nueva oportunidad
                  </Link>
                </div>
              )}
              {pathname === "/proyectos" && (
                <div className="pagehead-actions">
                  <Link href="/proyectos/nuevo" className="btn btn-amarillo">
                    Nuevo proyecto
                  </Link>
                </div>
              )}
              {pathname === "/plantillas" && (
                <div className="pagehead-actions">
                  <Link href="/plantillas/nueva" className="btn btn-amarillo">
                    Nueva plantilla
                  </Link>
                </div>
              )}
              {pathname === "/facturacion" && (
                <div className="pagehead-actions">
                  <Link href="/facturacion/por-mes" className="btn btn-ghost">
                    Por buque y mes
                  </Link>
                  <Link href="/facturacion/nueva" className="btn btn-amarillo">
                    Nueva factura
                  </Link>
                </div>
              )}
              {pathname === "/zonas" && (
                <div className="pagehead-actions">
                  <Link href="/zonas/nueva" className="btn btn-amarillo">
                    Nueva zona
                  </Link>
                </div>
              )}
              {pathname === "/broker/tonelaje" && (
                <div className="pagehead-actions">
                  <Link href="/broker/tonelaje/nuevo" className="btn btn-amarillo">
                    Nuevo buque
                  </Link>
                </div>
              )}
              {pathname === "/broker/contactos" && (
                <div className="pagehead-actions">
                  <Link href="/broker/contactos/nuevo" className="btn btn-amarillo">
                    Nuevo contacto
                  </Link>
                </div>
              )}
            </div>
          </div>

          <div className="content">{children}</div>
        </div>
      </div>
    </PrivadoProvider>
  );
}
