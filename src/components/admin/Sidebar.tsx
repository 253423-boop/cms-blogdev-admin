import { useState } from "react";
import { ApiError, clearAuthenticationState, logout } from "../../lib/api1";

const items = [
  ["Inicio", "/panel/"], ["Sitios", "/panel/sitios/"], ["Publicaciones", "/panel/publicaciones/"],
  ["Borradores", "/panel/borradores/"], ["Categorias", "/panel/categorias/"], ["Plantilla", "/panel/plantilla/"],
  ["Previsualizacion", "/panel/previsualizacion/"], ["Metricas", "/panel/metricas/"], ["Publicacion y despliegue", "/panel/despliegue/"],
] as const;

export function Sidebar({ currentPath }: { currentPath: string }) {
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

  return <aside className={`sidebar ${open ? "sidebar--open" : ""}`}>
    <button className="sidebar__toggle" type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Alternar navegacion">Menu</button>
    <a className="sidebar__brand" href="/panel/">BLOG<span>DEV</span><small>Administracion</small></a>
    <nav aria-label="Navegacion del panel">{items.map(([label, href]) => <a className={currentPath === href ? "active" : ""} href={href} key={href}>{label}</a>)}</nav>
    <div className="sidebar__session"><button className="sidebar__exit" type="button" onClick={endSession} disabled={loggingOut}>{loggingOut ? "Cerrando sesión..." : "Cerrar sesión"}</button>{logoutError && <p role="alert">{logoutError}</p>}</div>
  </aside>;
}
