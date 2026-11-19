import { useState } from "react";
import { ApiError, clearAuthenticationState, logout } from "../../lib/api1";

interface NavItem {
  label: string;
  href: string;
  icon: (active: boolean) => React.ReactNode;
}

interface NavSection {
  title?: string;
  items: NavItem[];
}

const navSections: NavSection[] = [
  {
    items: [
      {
        label: "Inicio",
        href: "/panel/",
        icon: () => (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="7" height="9" />
            <rect x="14" y="3" width="7" height="5" />
            <rect x="14" y="12" width="7" height="9" />
            <rect x="3" y="16" width="7" height="5" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "CONTENIDO",
    items: [
      {
        label: "Publicaciones",
        href: "/panel/publicaciones/",
        icon: () => (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
        ),
      },
      {
        label: "Borradores",
        href: "/panel/borradores/",
        icon: () => (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
        ),
      },
      {
        label: "Categorías",
        href: "/panel/categorias/",
        icon: () => (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
            <line x1="7" y1="7" x2="7.01" y2="7" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "SITIO",
    items: [
      {
        label: "Sitios",
        href: "/panel/sitios/",
        icon: () => (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
          </svg>
        ),
      },
      {
        label: "Plantilla",
        href: "/panel/plantilla/",
        icon: () => (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <line x1="3" y1="9" x2="21" y2="9" />
            <line x1="9" y1="21" x2="9" y2="9" />
          </svg>
        ),
      },
      {
        label: "Previsualización",
        href: "/panel/previsualizacion/",
        icon: () => (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        ),
      },
    ],
  },
  {
    title: "RENDIMIENTO",
    items: [
      {
        label: "Métricas",
        href: "/panel/metricas/",
        icon: () => (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="20" x2="18" y2="10" />
            <line x1="12" y1="20" x2="12" y2="4" />
            <line x1="6" y1="20" x2="6" y2="14" />
          </svg>
        ),
      },
      {
        label: "Despliegue",
        href: "/panel/despliegue/",
        icon: () => (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
          </svg>
        ),
      },
    ],
  },
];

interface SidebarProps {
  currentPath: string;
}

export function Sidebar({ currentPath }: SidebarProps) {
  const [open, setOpen] = useState(false);
  const [logoutError, setLogoutError] = useState<string>();
  const [loggingOut, setLoggingOut] = useState(false);

  async function endSession() {
    setLoggingOut(true);
    setLogoutError(undefined);
    try {
      await logout();
      window.location.assign("/login/");
    } catch (caught) {
      const error = caught instanceof ApiError ? caught : undefined;
      if (error?.status === 401) {
        clearAuthenticationState();
        window.location.assign("/login/?reason=sesion");
        return;
      }
      setLogoutError(error?.message ?? "No fue posible cerrar la sesión.");
    } finally {
      setLoggingOut(false);
    }
  }

  // Normalizar ruta para comparacion activa (ej. /panel y /panel/)
  const isMatch = (itemHref: string) => {
    if (itemHref === "/panel/") {
      return currentPath === "/panel" || currentPath === "/panel/";
    }
    return currentPath === itemHref || currentPath === itemHref.replace(/\/$/, "");
  };

  return (
    <aside className={`sidebar ${open ? "sidebar--open" : ""}`}>
      {/* Botón móvil para alternar menú */}
      <button
        className="sidebar__toggle"
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Alternar navegación móvil"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {open ? (
            <>
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </>
          ) : (
            <>
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </>
          )}
        </svg>
      </button>

      {/* Cabecera con Logotipo geométrico */}
      <div className="sidebar__brand-container">
        <a className="sidebar__brand" href="/panel/">
          <div className="sidebar__brand-logo">
            <svg width="26" height="26" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#4A234C" />
              <path d="M10 9H17.5C19.9853 9 22 11.0147 22 13.5C22 15.9853 19.9853 18 17.5 18H10V9Z" stroke="#FFFFFF" strokeWidth="2.2" strokeLinejoin="round" />
              <path d="M10 18H18.5C20.9853 18 23 20.0147 23 22.5C23 24.9853 20.9853 27 18.5 27H10V18Z" stroke="#FFFFFF" strokeWidth="2.2" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="sidebar__brand-info">
            <span className="sidebar__brand-title">BlogDev</span>
            <span className="sidebar__brand-badge">CMS</span>
          </div>
        </a>
      </div>

      {/* Navegación por Secciones */}
      <nav className="sidebar__nav" aria-label="Navegación del panel">
        {navSections.map((section, idx) => (
          <div className="sidebar__section" key={section.title ?? `section-${idx}`}>
            {section.title && <p className="sidebar__section-title">{section.title}</p>}
            <ul className="sidebar__list">
              {section.items.map((item) => {
                const active = isMatch(item.href);
                return (
                  <li key={item.href}>
                    <a className={`sidebar__link ${active ? "sidebar__link--active" : ""}`} href={item.href}>
                      <span className="sidebar__link-icon">{item.icon(active)}</span>
                      <span className="sidebar__link-text">{item.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Footer con Perfil y Salida */}
      <div className="sidebar__footer">
        <div className="sidebar__user-profile">
          <div className="sidebar__user-avatar" aria-hidden="true">
            <span>IM</span>
          </div>
          <div className="sidebar__user-meta">
            <span className="sidebar__user-name">Mi perfil</span>
            <span className="sidebar__user-role">Administradora</span>
          </div>
        </div>

        <button
          className="sidebar__exit"
          type="button"
          onClick={endSession}
          disabled={loggingOut}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span>{loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}</span>
        </button>

        {logoutError && (
          <p className="sidebar__error" role="alert">
            {logoutError}
          </p>
        )}
      </div>
    </aside>
  );
}
