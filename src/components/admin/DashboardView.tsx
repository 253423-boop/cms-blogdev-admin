import { useEffect, useState } from "react";
import {
  getSession,
  fetchActivities,
  fetchSiteMetrics,
  listSites,
  listPublications,
  listCategories,
  type AdminSession,
  type ActividadItem,
} from "../../lib/api1";

interface DashboardViewProps {
  initialDateString: string;
}

export const OFFICIAL_BLOGDEV_UUID = "32ccad9c-7664-49b9-9b74-c06c6cca03e7";

export function DashboardView({ initialDateString }: DashboardViewProps) {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [deployModalOpen, setDeployModalOpen] = useState(false);
  const [activities, setActivities] = useState<ActividadItem[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);

  // KPIs dinámicos reales desde API 1
  const [publishedCount, setPublishedCount] = useState<number | null>(null);
  const [draftsCount, setDraftsCount] = useState<number | null>(null);
  const [categoriesCount, setCategoriesCount] = useState<number | null>(null);
  const [monthlyVisits, setMonthlyVisits] = useState<number | null>(null);
  const [countsLoading, setCountsLoading] = useState(true);
  const [countsError, setCountsError] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    setActivitiesLoading(true);
    setCountsLoading(true);

    getSession()
      .then((sess) => {
        if (mounted) setSession(sess);
      })
      .catch(() => {
        // Servidor en reposo o sin respuesta; no bloqueamos la interfaz
      });

    fetchActivities({ limit: 8 })
      .then((res) => {
        if (mounted) {
          setActivities(res.items);
          setActivitiesLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (mounted) {
          setActivitiesLoading(false);
          const msg = err instanceof Error ? err.message : "Servidor en reposo";
          setActivitiesError(msg);
        }
      });

    // Resolución dinámica del sitio activo BlogDev y carga de conteos reales
    listSites()
      .then(async (sitesRes) => {
        if (!mounted) return;
        const items = sitesRes.items || [];
        const found =
          items.find(
            (s) =>
              s.slug === "blogdev" ||
              s.sitio_id === OFFICIAL_BLOGDEV_UUID ||
              s.editorial_habilitado
          ) ??
          items[0] ??
          null;

        

        if (!found) {
          setCountsLoading(false);
          setCountsError("No se encontraron sitios activos");
          return;
        }

        const siteId = found.sitio_id;

        // Consultas en paralelo para publicaciones, categorías y métricas reales
        const [pubRes, catRes, metricsRes] = await Promise.allSettled([
          listPublications(siteId),
          listCategories(siteId),
          fetchSiteMetrics(siteId),
        ]);

        if (!mounted) return;

        let hasAnyData = false;

        // Procesar publicaciones y borradores reales (excluyendo registros técnicos de prueba)
        if (pubRes.status === "fulfilled") {
          hasAnyData = true;
          const pubs = (pubRes.value.items || []).filter((p) => {
            const t = (p.titulo || "").toLowerCase();
            const s = (p.slug || "").toLowerCase();
            return (
              !t.includes("staging") &&
              !t.includes("e2e") &&
              !t.includes("prueba") &&
              !s.includes("staging") &&
              !s.includes("e2e")
            );
          });
          const published = pubs.filter((p) => p.estado === "PUBLICADA").length;
          const drafts = pubs.filter((p) => p.estado === "BORRADOR").length;
          setPublishedCount(published);
          setDraftsCount(drafts);
        } else {
          setPublishedCount(null);
          setDraftsCount(null);
        }

        // Procesar categorías reales
        if (catRes.status === "fulfilled") {
          hasAnyData = true;
          setCategoriesCount((catRes.value.items || []).length);
        } else {
          setCategoriesCount(null);
        }

        // Procesar visitas de métricas reales
        if (metricsRes.status === "fulfilled") {
          const metricas = metricsRes.value.metricas || [];
          const totalViews = metricas.reduce((acc, m) => acc + (m.page_views ?? 0), 0);
          setMonthlyVisits(totalViews);
        } else {
          setMonthlyVisits(null);
        }

        if (!hasAnyData) {
          setCountsError("Servidor en reposo");
        } else {
          setCountsError(null);
        }

        setCountsLoading(false);
      })
      .catch(() => {
        if (!mounted) return;
        setCountsLoading(false);
        setPublishedCount(null);
        setDraftsCount(null);
        setCategoriesCount(null);
        setMonthlyVisits(null);
        setCountsError("Servidor en reposo");
        setOfflineNotice(
          "El backend en AWS EC2 se encuentra en reposo. Los indicadores se actualizarán cuando el servicio esté activo."
        );
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Mapeo amigable de acciones en español
  const formatAction = (action?: string) => {
    if (!action) return "Operación editorial";
    const map: Record<string, string> = {
      BORRADOR_CREADO: "Borrador creado",
      BORRADOR_ACTUALIZADO: "Borrador editado",
      PUBLICACION_CREADA: "Artículo creado",
      PUBLICACION_ACTUALIZADA: "Artículo editado",
      PUBLICACION_PUBLICADA: "Artículo publicado",
      PUBLICACION_ARCHIVADA: "Artículo archivado",
      CATEGORIA_CREADA: "Categoría creada",
      CATEGORIA_ACTUALIZADA: "Categoría editada",
      CATEGORIA_ELIMINADA: "Categoría eliminada",
      PLANTILLA_ACTUALIZADA: "Plantilla actualizada",
      CONSTRUCCION_SOLICITADA: "Compilación SSG",
      DESPLIEGUE_SOLICITADO: "Despliegue Vercel",
    };
    return map[action] || action.replace(/_/g, " ").toLowerCase();
  };

  // Formato relativo de tiempo en español
  const formatRelativeTime = (isoString: string) => {
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffSecs = Math.floor(diffMs / 1000);
      const diffMins = Math.floor(diffSecs / 60);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffSecs < 60) return "Hace un momento";
      if (diffMins < 60) return `Hace ${diffMins} min`;
      if (diffHours < 24) return `Hace ${diffHours} h`;
      if (diffDays === 1) return "Ayer";
      if (diffDays < 7) return `Hace ${diffDays} días`;
      return date.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
    } catch {
      return isoString;
    }
  };

  // Extraer nombre de usuario de forma dinámica desde la sesión activa
  const getUserDisplayName = () => {
    if (!session?.email) return null;
    const localPart = session.email.split("@")[0];
    const nameOnly = localPart.split(/[._-]/)[0];
    if (!nameOnly) return null;
    return nameOnly.charAt(0).toUpperCase() + nameOnly.slice(1);
  };

  const displayName = getUserDisplayName();

  return (
    <div className="dashboard-content">
      {/* 1. SECCIÓN DE BIENVENIDA */}
      <section className="dashboard-welcome">
        <div className="welcome-header">
          <time className="welcome-date" dateTime={new Date().toISOString().split("T")[0]}>
            {initialDateString}
          </time>
          <h1 className="welcome-title">
            {displayName ? `Bienvenida, ${displayName}` : "Bienvenida al CMS"}
          </h1>
          <p className="welcome-desc">Gestiona el contenido de tus sitios web.</p>
        </div>
        {offlineNotice && (
          <div
            role="status"
            className="dashboard-offline-banner"
            style={{
              background: "#F8FAFC",
              border: "1px solid #CBD5E1",
              borderRadius: "var(--radius-control)",
              padding: "0.75rem 1rem",
              marginTop: "1rem",
              color: "#475569",
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              fontSize: "0.8125rem",
            }}
          >
            <span aria-hidden="true">ℹ️</span>
            <span>{offlineNotice}</span>
          </div>
        )}
      </section>

      {/* 2. BANDA DE 4 INDICADORES (Superficie blanca compartida con divisores verticales finos) */}
      <section className="kpi-strip" aria-label="Indicadores clave">
        {/* KPI 1: Publicaciones */}
        <div className="kpi-cell" data-testid="kpi-publicaciones">
          <div className="kpi-cell__header">
            <span className="kpi-label">Publicaciones</span>
            <span className="kpi-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
            </span>
          </div>
          <div className="kpi-cell__value-wrapper">
            <span className="kpi-value" data-testid="kpi-publicaciones-valor">
              {countsLoading ? "…" : publishedCount !== null ? publishedCount : "—"}
            </span>
          </div>
          <div className="kpi-cell__footer">
            <span className="kpi-status-tag">
              {countsLoading
                ? "Consultando API..."
                : countsError
                ? "Servidor en reposo"
                : "Artículos publicados"}
            </span>
          </div>
        </div>

        {/* KPI 2: Borradores */}
        <div className="kpi-cell" data-testid="kpi-borradores">
          <div className="kpi-cell__header">
            <span className="kpi-label">Borradores</span>
            <span className="kpi-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
            </span>
          </div>
          <div className="kpi-cell__value-wrapper">
            <span className="kpi-value" data-testid="kpi-borradores-valor">
              {countsLoading ? "…" : draftsCount !== null ? draftsCount : "—"}
            </span>
          </div>
          <div className="kpi-cell__footer">
            <span className="kpi-status-tag">
              {countsLoading
                ? "Consultando API..."
                : countsError
                ? "Servidor en reposo"
                : "Borradores guardados"}
            </span>
          </div>
        </div>

        {/* KPI 3: Categorías */}
        <div className="kpi-cell" data-testid="kpi-categorias">
          <div className="kpi-cell__header">
            <span className="kpi-label">Categorías</span>
            <span className="kpi-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                <line x1="7" y1="7" x2="7.01" y2="7" />
              </svg>
            </span>
          </div>
          <div className="kpi-cell__value-wrapper">
            <span className="kpi-value" data-testid="kpi-categorias-valor">
              {countsLoading ? "…" : categoriesCount !== null ? categoriesCount : "—"}
            </span>
          </div>
          <div className="kpi-cell__footer">
            <span className="kpi-status-tag">
              {countsLoading
                ? "Consultando API..."
                : countsError
                ? "Servidor en reposo"
                : "Temas y categorías"}
            </span>
          </div>
        </div>

        {/* KPI 4: Visitas (30 días) */}
        <div className="kpi-cell kpi-cell--last" data-testid="kpi-visitas">
          <div className="kpi-cell__header">
            <span className="kpi-label">Visitas (30 días)</span>
            <span className="kpi-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="20" x2="18" y2="10" />
                <line x1="12" y1="20" x2="12" y2="4" />
                <line x1="6" y1="20" x2="6" y2="14" />
              </svg>
            </span>
          </div>
          <div className="kpi-cell__value-wrapper">
            <span className="kpi-value" data-testid="kpi-visitas-valor">
              {countsLoading ? "…" : monthlyVisits !== null ? monthlyVisits.toLocaleString("es-MX") : "—"}
            </span>
          </div>
          <div className="kpi-cell__footer">
            <span className="kpi-status-tag">
              {countsLoading
                ? "Consultando API..."
                : monthlyVisits !== null
                ? "Visitas del sitio"
                : "Servidor en reposo"}
            </span>
          </div>
        </div>
      </section>

      {/* 3. DISTRIBUCIÓN CENTRAL (Última actividad + Acciones rápidas) */}
      <section className="dashboard-grid-layout">
        {/* Columna Principal Izquierda: Última actividad */}
        <div className="activity-card">
          <header className="activity-card__header">
            <div>
              <h2 className="activity-card__title">Última actividad</h2>
            </div>
          </header>

          <div className="activity-card__body">
            {/* Cabecera conceptual de la tabla */}
            <div className="activity-table-head" aria-hidden="true">
              <span>Acción / Elemento</span>
              <span>Sitio</span>
              <span>Estado</span>
              <span>Fecha</span>
            </div>

            {activitiesLoading ? (
              <div className="activity-loading-state">
                <div className="activity-spinner" aria-hidden="true" />
                <span>Cargando actividad reciente...</span>
              </div>
            ) : activities.filter((item) => !item.tipo_accion.startsWith("CONSTRUCCION_") && !item.tipo_accion.startsWith("DESPLIEGUE_")).length > 0 ? (
              <div className="activity-table-body" role="table" aria-label="Historial de eventos">
                {activities
                  .filter((item) => !item.tipo_accion.startsWith("CONSTRUCCION_") && !item.tipo_accion.startsWith("DESPLIEGUE_"))
                  .map((item) => (
                  <div key={item.actividad_id} className="activity-table-row" role="row">
                    <div className="activity-col-main" role="cell">
                      <span className="activity-action-label">{formatAction(item.tipo_accion)}</span>
                      <span className="activity-resource-name" title={item.recurso_nombre || undefined}>
                        {item.recurso_nombre || "—"}
                      </span>
                    </div>
                    <div className="activity-col-site" role="cell">
                      <span className="activity-site-tag">
                        {item.sitio_nombre || (item.sitio_id ? "Sitio" : "Global")}
                      </span>
                    </div>
                    <div className="activity-col-status" role="cell">
                      <span className={`activity-status-badge activity-status-badge--${item.estado_resultado.toLowerCase()}`}>
                        {item.estado_resultado === "EXITO" ? "Éxito" : item.estado_resultado === "PENDIENTE" ? "Pendiente" : "Fallido"}
                      </span>
                    </div>
                    <div className="activity-col-date" role="cell">
                      <time dateTime={item.creado_en} title={new Date(item.creado_en).toLocaleString("es-MX")}>
                        {formatRelativeTime(item.creado_en)}
                      </time>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="activity-empty-state">
                <div className="activity-empty-icon" aria-hidden="true">
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <h3 className="activity-empty-title">Todavía no hay actividad para mostrar</h3>
                <p className="activity-empty-desc">
                  {activitiesError
                    ? "Servidor en reposo. El historial de auditoría se sincronizará automáticamente cuando el backend esté activo."
                    : "Las operaciones editoriales, creación de borradores y órdenes de publicación aparecerán aquí automáticamente."}
                </p>
                <div className="activity-empty-badge">
                  <span>{activitiesError ? "Servidor en reposo" : "Auditoría en tiempo real activa"}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Columna Lateral Derecha: Acciones rápidas */}
        <aside className="quick-actions-card" aria-label="Acciones rápidas">
          <header className="quick-actions-card__header">
            <h2 className="quick-actions-card__title">Acciones rápidas</h2>
          </header>

          <div className="quick-actions-card__list">
            {/* 1. Nueva publicación */}
            <a className="qa-btn qa-btn--primary" href="/panel/publicaciones/?action=new" aria-label="Redactar publicación">
              <span className="qa-btn__icon-box qa-btn__icon-box--primary" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
              </span>
              <div className="qa-btn__text">
                <span className="qa-btn__title">Nueva publicación</span>
                <span className="qa-btn__desc">Crear y redactar artículo</span>
              </div>
            </a>

            {/* 2. Ver borradores */}
            <a className="qa-btn qa-btn--secondary" href="/panel/borradores/" aria-label="Ver mis borradores">
              <span className="qa-btn__icon-box" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                </svg>
              </span>
              <div className="qa-btn__text">
                <span className="qa-btn__title">Ver borradores</span>
                <span className="qa-btn__desc">Artículos en preparación</span>
              </div>
            </a>

            {/* 3. Nueva categoría */}
            <a className="qa-btn qa-btn--secondary" href="/panel/categorias/?action=new">
              <span className="qa-btn__icon-box" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                  <line x1="7" y1="7" x2="7.01" y2="7" />
                </svg>
              </span>
              <div className="qa-btn__text">
                <span className="qa-btn__title">Nueva categoría</span>
                <span className="qa-btn__desc">Organizar temas</span>
              </div>
            </a>

            {/* 4. Visitar BlogDev */}
            <a
              className="qa-btn qa-btn--secondary"
              href="https://blogdev-ivanna.vercel.app/"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="qa-btn__icon-box" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="2" y1="12" x2="22" y2="12" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
              </span>
              <div className="qa-btn__text">
                <span className="qa-btn__title">Visitar BlogDev</span>
                <span className="qa-btn__desc">Abrir sitio en producción ↗</span>
              </div>
            </a>
          </div>
        </aside>
      </section>

      {/* MODAL DE CONFIRMACIÓN DE DESPLIEGUE SEGURO */}
      {deployModalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="deploy-modal-title">
          <div className="modal-card">
            <div className="modal-header">
              <span className="modal-badge">Confirmación de entrega</span>
              <h3 id="deploy-modal-title" className="modal-title">¿Ir al módulo de despliegue?</h3>
            </div>
            <div className="modal-body">
              <p>
                Para ejecutar una compilación estática (Astro SSG) y desplegar en Vercel, serás redirigido al panel de despliegue donde podrás verificar la revisión del sitio y confirmar la orden de forma controlada.
              </p>
              <div className="modal-note">
                <strong>Condición técnica:</strong> Requiere que la instancia AWS EC2 y el generador API 2 estén en ejecución.
              </div>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => setDeployModalOpen(false)}
              >
                Cancelar
              </button>
              <a
                className="btn btn--primary"
                href="/panel/despliegue/"
              >
                Abrir panel de despliegue
              </a>
            </div>
          </div>
        </div>
      )}

      {/* ESTILOS ESPECÍFICOS DEL DASHBOARD */}
      <style>{`
        .dashboard-content {
          display: flex;
          flex-direction: column;
          gap: 2rem;
        }

        /* 1. Bienvenida */
        .dashboard-welcome {
          margin-bottom: 0.25rem;
        }

        .welcome-date {
          display: inline-block;
          font-size: 0.8125rem;
          font-weight: 600;
          color: var(--brand);
          letter-spacing: 0.04em;
          text-transform: capitalize;
          margin-bottom: 0.35rem;
        }

        .welcome-title {
          margin: 0;
          font-family: var(--font-serif);
          font-size: clamp(2.35rem, 3.8vw, 3.5rem);
          font-weight: 400;
          letter-spacing: -0.025em;
          line-height: 1.1;
          color: var(--text-primary);
        }

        .welcome-desc {
          margin: 0.45rem 0 0;
          color: var(--text-secondary);
          font-size: 0.95rem;
          line-height: 1.5;
        }

        /* 2. Banda de 4 Indicadores en Superficie Blanca Única */
        .kpi-strip {
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-card);
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          box-shadow: var(--shadow-subtle);
          overflow: hidden;
        }

        .kpi-cell {
          padding: 1.35rem 1.5rem;
          border-right: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          min-height: 7.25rem;
          transition: background 0.15s ease;
        }

        .kpi-cell:hover {
          background: #FAFAFC;
        }

        .kpi-cell--last {
          border-right: none;
        }

        .kpi-cell__header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.5rem;
        }

        .kpi-label {
          font-size: 0.8125rem;
          font-weight: 600;
          color: var(--text-secondary);
        }

        .kpi-icon {
          color: var(--text-muted);
          display: flex;
          align-items: center;
        }

        .kpi-cell__value-wrapper {
          margin: 0.45rem 0 0.35rem;
        }

        .kpi-value {
          font-family: var(--font-sans);
          font-size: 1.85rem;
          font-weight: 600;
          color: var(--text-primary);
          letter-spacing: -0.02em;
          line-height: 1;
        }

        .kpi-cell__footer {
          display: flex;
          align-items: center;
        }

        .kpi-status-tag {
          font-size: 0.6875rem;
          font-weight: 500;
          color: var(--text-muted);
          letter-spacing: 0.02em;
        }

        /* 3. Distribución Central */
        .dashboard-grid-layout {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 21.5rem;
          gap: 1.5rem;
          align-items: start;
        }

        /* Columna Izquierda: Última actividad */
        .activity-card {
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-card);
          box-shadow: var(--shadow-subtle);
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }

        .activity-card__header {
          padding: 1.25rem 1.5rem;
          border-bottom: 1px solid var(--border);
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 1rem;
        }

        .activity-card__title {
          margin: 0;
          font-family: var(--font-serif);
          font-size: 1.5rem;
          font-weight: 400;
          color: var(--text-primary);
          line-height: 1.2;
        }

        .activity-card__subtitle {
          margin: 0.25rem 0 0;
          font-size: 0.8125rem;
          color: var(--text-secondary);
        }

        .activity-card__tag {
          padding: 0.2rem 0.55rem;
          border-radius: var(--radius-badge);
          background: var(--bg-secondary);
          border: 1px solid var(--border);
          font-size: 0.6875rem;
          font-weight: 600;
          color: var(--text-secondary);
          letter-spacing: 0.04em;
        }

        .activity-table-head {
          display: grid;
          grid-template-columns: 2fr 1fr 1fr 1fr;
          padding: 0.65rem 1.5rem;
          background: var(--bg-secondary);
          border-bottom: 1px solid var(--border);
          font-size: 0.6875rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.07em;
          color: var(--text-muted);
        }

        /* Filas de la tabla de actividad */
        .activity-table-body {
          display: flex;
          flex-direction: column;
        }

        .activity-table-row {
          display: grid;
          grid-template-columns: 2fr 1fr 1fr 1fr;
          padding: 0.85rem 1.5rem;
          border-bottom: 1px solid var(--border);
          align-items: center;
          transition: background 0.12s ease;
        }

        .activity-table-row:last-child {
          border-bottom: none;
        }

        .activity-table-row:hover {
          background: #FAFAFC;
        }

        .activity-col-main {
          display: flex;
          flex-direction: column;
          gap: 0.15rem;
          min-width: 0;
          padding-right: 0.75rem;
        }

        .activity-action-label {
          font-size: 0.8125rem;
          font-weight: 600;
          color: var(--text-primary);
        }

        .activity-resource-name {
          font-size: 0.75rem;
          color: var(--text-secondary);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .activity-col-site {
          display: flex;
          align-items: center;
        }

        .activity-site-tag {
          font-size: 0.75rem;
          color: var(--text-secondary);
          background: var(--bg-secondary);
          padding: 0.15rem 0.5rem;
          border-radius: var(--radius-badge);
          border: 1px solid var(--border);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 9rem;
        }

        .activity-col-status {
          display: flex;
          align-items: center;
        }

        .activity-status-badge {
          font-size: 0.6875rem;
          font-weight: 600;
          letter-spacing: 0.02em;
          padding: 0.18rem 0.5rem;
          border-radius: var(--radius-badge);
          display: inline-flex;
          align-items: center;
        }

        .activity-status-badge--exito {
          background: #EEF8F1;
          color: #1B7F3C;
          border: 1px solid #D1EEDB;
        }

        .activity-status-badge--pendiente {
          background: #FFF8EB;
          color: #B56200;
          border: 1px solid #FFE4B8;
        }

        .activity-status-badge--fallido {
          background: #FDF2F2;
          color: #B91C1C;
          border: 1px solid #F8D7DA;
        }

        .activity-col-date {
          font-size: 0.75rem;
          color: var(--text-muted);
          text-align: right;
        }

        .activity-loading-state {
          padding: 3rem 2rem;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.75rem;
          color: var(--text-secondary);
          font-size: 0.85rem;
        }

        .activity-spinner {
          width: 1.5rem;
          height: 1.5rem;
          border: 2px solid var(--border);
          border-top-color: var(--brand);
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        }

        @keyframes spin {
          to { transform: rotate(360deg); }
        }

        .activity-empty-state {
          padding: 3.5rem 2rem;
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
        }

        .activity-empty-icon {
          width: 3.25rem;
          height: 3.25rem;
          border-radius: 50%;
          background: var(--bg-secondary);
          border: 1px solid var(--border);
          color: var(--brand);
          display: flex;
          align-items: center;
          justify-content: center;
          margin-bottom: 1rem;
        }

        .activity-empty-title {
          margin: 0 0 0.35rem;
          font-size: 0.95rem;
          font-weight: 600;
          color: var(--text-primary);
        }

        .activity-empty-desc {
          margin: 0 auto 1.25rem;
          max-width: 26rem;
          font-size: 0.84rem;
          color: var(--text-secondary);
          line-height: 1.5;
        }

        .activity-empty-badge {
          display: inline-flex;
          padding: 0.3rem 0.75rem;
          border-radius: var(--radius-badge);
          background: var(--bg-brand-subtle);
          border: 1px solid #E9D5E9;
          font-size: 0.75rem;
          font-weight: 600;
          color: var(--brand);
        }

        /* Columna Derecha: Acciones Rápidas */
        .quick-actions-card {
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-card);
          box-shadow: var(--shadow-subtle);
          padding: 1.25rem;
        }

        .quick-actions-card__header {
          margin-bottom: 1rem;
        }

        .quick-actions-card__title {
          margin: 0;
          font-family: var(--font-serif);
          font-size: 1.35rem;
          font-weight: 400;
          color: var(--text-primary);
          line-height: 1.2;
        }

        .quick-actions-card__subtitle {
          margin: 0.2rem 0 0;
          font-size: 0.8125rem;
          color: var(--text-secondary);
        }

        .quick-actions-card__list {
          display: flex;
          flex-direction: column;
          gap: 0.65rem;
        }

        .qa-btn {
          display: flex;
          align-items: center;
          gap: 0.85rem;
          padding: 0.75rem 0.95rem;
          border-radius: var(--radius-control);
          text-decoration: none;
          cursor: pointer;
          transition: all 0.15s ease;
          width: 100%;
          text-align: left;
          border: 1px solid transparent;
        }

        .qa-btn__icon-box {
          width: 2rem;
          height: 2rem;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          transition: transform 0.15s ease;
        }

        .qa-btn:hover .qa-btn__icon-box {
          transform: scale(1.05);
        }

        .qa-btn__text {
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        .qa-btn__title {
          font-size: 0.875rem;
          font-weight: 600;
          line-height: 1.25;
        }

        .qa-btn__desc {
          font-size: 0.75rem;
          line-height: 1.2;
          margin-top: 0.15rem;
        }

        /* 1. Botón Principal Berenjena */
        .qa-btn--primary {
          background: var(--brand);
          color: var(--text-on-brand);
          border-color: transparent;
        }

        .qa-btn--primary .qa-btn__icon-box--primary {
          background: rgba(255, 255, 255, 0.16);
          color: #FFFFFF;
        }

        .qa-btn--primary .qa-btn__desc {
          color: rgba(255, 255, 255, 0.75);
        }

        .qa-btn--primary:hover {
          background: var(--brand-hover);
        }

        /* 2, 3, 4. Botones Secundarios Blancos con Bordes Finos */
        .qa-btn--secondary {
          background: var(--bg-surface);
          border-color: var(--border);
          color: var(--text-primary);
        }

        .qa-btn--secondary .qa-btn__icon-box {
          background: var(--bg-secondary);
          color: var(--brand);
          border: 1px solid var(--border);
        }

        .qa-btn--secondary .qa-btn__desc {
          color: var(--text-secondary);
        }

        .qa-btn--secondary:hover {
          background: var(--bg-secondary);
          border-color: #D6D2DB;
        }

        /* Modal de Confirmación */
        .modal-backdrop {
          position: fixed;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(24, 21, 26, 0.4);
          backdrop-filter: blur(2px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1.5rem;
          z-index: 100;
        }

        .modal-card {
          width: min(100%, 30rem);
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-card);
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1);
          padding: 1.75rem;
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
          animation: modalAppear 0.18s cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes modalAppear {
          from { opacity: 0; transform: scale(0.96) translateY(4px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }

        .modal-header {
          display: flex;
          flex-direction: column;
          gap: 0.35rem;
        }

        .modal-badge {
          font-size: 0.6875rem;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--brand);
        }

        .modal-title {
          margin: 0;
          font-family: var(--font-serif);
          font-size: 1.65rem;
          font-weight: 400;
          color: var(--text-primary);
        }

        .modal-body {
          font-size: 0.88rem;
          color: var(--text-secondary);
          line-height: 1.5;
        }

        .modal-body p {
          margin: 0 0 0.75rem;
        }

        .modal-note {
          padding: 0.75rem;
          border-radius: var(--radius-control);
          background: var(--bg-secondary);
          border: 1px solid var(--border);
          font-size: 0.8125rem;
          color: var(--text-primary);
        }

        .modal-actions {
          display: flex;
          justify-content: flex-end;
          gap: 0.75rem;
        }

        /* Responsive */
        @media (max-width: 960px) {
          .kpi-strip {
            grid-template-columns: repeat(2, 1fr);
          }

          .kpi-cell:nth-child(2) {
            border-right: none;
          }

          .kpi-cell:nth-child(1),
          .kpi-cell:nth-child(2) {
            border-bottom: 1px solid var(--border);
          }

          .dashboard-grid-layout {
            grid-template-columns: 1fr;
          }

          .activity-table-head {
            grid-template-columns: 1.5fr 1fr;
          }

          .activity-table-head span:nth-child(n+3) {
            display: none;
          }

          .activity-table-row {
            grid-template-columns: 1.5fr 1fr;
            gap: 0.5rem;
          }

          .activity-table-row .activity-col-status,
          .activity-table-row .activity-col-date {
            display: none;
          }
        }

        @media (max-width: 540px) {
          .kpi-strip {
            grid-template-columns: 1fr;
          }

          .kpi-cell {
            border-right: none;
            border-bottom: 1px solid var(--border);
          }

          .kpi-cell--last {
            border-bottom: none;
          }
        }
      `}</style>
    </div>
  );
}
