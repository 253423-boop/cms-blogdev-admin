import type { Sitio } from "../../lib/api1";

interface SiteDetailModalProps {
  isOpen: boolean;
  site: Sitio | null;
  onClose: () => void;
}

export function SiteDetailModal({ isOpen, site, onClose }: SiteDetailModalProps) {
  if (!isOpen || !site) return null;

  const isEditorial = site.editorial_habilitado;

  return (
    <div
      className="pub-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="site-detail-title"
    >
      <div className="pub-modal-card" style={{ maxWidth: "42rem", maxHeight: "90vh" }}>
        {/* Encabezado */}
        <header className="pub-modal-header">
          <div>
            <span
              className="pub-modal-badge"
              style={{
                background: isEditorial ? "var(--bg-brand-subtle)" : "#EFF6FF",
                color: isEditorial ? "var(--brand)" : "#1D4ED8",
              }}
            >
              {isEditorial ? "Sitio Editorial Dinámico" : "Sitio Estático Autónomo"}
            </span>
            <h2 id="site-detail-title" className="pub-modal-title" style={{ marginTop: "0.25rem" }}>
              {site.nombre}
            </h2>
          </div>
          <button
            type="button"
            className="pub-modal-close"
            onClick={onClose}
            aria-label="Cerrar detalles del sitio"
          >
            ✕
          </button>
        </header>

        {/* Cuerpo */}
        <div
          className="pub-modal-form"
          style={{ overflowY: "auto", padding: "1.5rem", gap: "1.5rem" }}
        >
          {/* Ficha de Información General */}
          <section>
            <h4
              style={{
                margin: "0 0 0.85rem",
                fontSize: "0.95rem",
                fontWeight: 700,
                color: "var(--text-primary)",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Información del Sitio
            </h4>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(13rem, 1fr))",
                gap: "1rem",
                background: "var(--bg-secondary)",
                padding: "1.25rem",
                borderRadius: "var(--radius-control)",
                border: "1px solid var(--border)",
              }}
            >
              <div>
                <span className="field-hint" style={{ display: "block" }}>
                  Nombre del sitio
                </span>
                <strong style={{ fontSize: "1rem", color: "var(--text-primary)" }}>
                  {site.nombre}
                </strong>
              </div>

              <div>
                <span className="field-hint" style={{ display: "block" }}>
                  Ruta
                </span>
                <span style={{ fontWeight: 600, color: "var(--brand)", fontSize: "0.9rem" }}>
                  /{site.slug}
                </span>
              </div>

              <div>
                <span className="field-hint" style={{ display: "block" }}>
                  URL Pública
                </span>
                {site.url_publica ? (
                  <a
                    href={site.url_publica}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      fontSize: "0.85rem",
                      color: "var(--brand)",
                      textDecoration: "underline",
                      wordBreak: "break-all",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.25rem",
                      fontWeight: 600,
                    }}
                  >
                    <span>{site.url_publica}</span>
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                      <polyline points="15 3 21 3 21 9" />
                      <line x1="10" y1="14" x2="21" y2="3" />
                    </svg>
                  </a>
                ) : (
                  <span style={{ fontSize: "0.85rem", color: "var(--text-muted)", fontStyle: "italic" }}>
                    No asignada
                  </span>
                )}
              </div>
            </div>

            {/* Opciones avanzadas colapsables */}
            <details
              className="editorial-advanced-details"
              style={{
                marginTop: "0.75rem",
                padding: "0.5rem 0.85rem",
                background: "var(--bg-surface)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-control)",
                fontSize: "0.825rem",
              }}
            >
              <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--text-muted)" }}>
                Detalles técnicos avanzados (UUID y versión)
              </summary>
              <div style={{ marginTop: "0.6rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                <div>
                  <span style={{ color: "var(--text-muted)" }}>Identificador (UUID): </span>
                  <code>{site.sitio_id}</code>
                </div>
                <div>
                  <span style={{ color: "var(--text-muted)" }}>Revisión actual de base de datos: </span>
                  <span className="pub-rev-badge">v{site.revision_actual}</span>
                </div>
              </div>
            </details>
          </section>

          {/* Estado Editorial y Reglas de Negocio */}
          <section>
            <h4
              style={{
                margin: "0 0 0.85rem",
                fontSize: "0.95rem",
                fontWeight: 700,
                color: "var(--text-primary)",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Capacidades Editoriales
            </h4>
            {isEditorial ? (
              <div
                className="pub-banner pub-banner--success"
                style={{
                  borderRadius: "var(--radius-control)",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: "0.5rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <strong>Gestión Editorial Habilitada (BlogDev)</strong>
                </div>
                <p style={{ margin: 0, fontSize: "0.825rem", lineHeight: 1.5 }}>
                  Este sitio permite administrar publicaciones, borradores y categorías. Cualquier
                  mutación incrementa automáticamente la revisión del sitio (actual: v
                  {site.revision_actual}), habilitando la compilación incremental en Astro SSG y su
                  posterior despliegue a Vercel.
                </p>
              </div>
            ) : (
              <div
                className="pub-banner pub-banner--info"
                style={{
                  borderRadius: "var(--radius-control)",
                  background: "#F8FAFC",
                  border: "1px solid #CBD5E1",
                  color: "#334155",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: "0.5rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <strong>Edición Editorial Deshabilitada (Landing Profesional)</strong>
                </div>
                <p style={{ margin: 0, fontSize: "0.825rem", lineHeight: 1.5 }}>
                  Este sitio está configurado como un portafolio profesional estático. Las peticiones
                  de mutación editorial son rechazadas por API 1 con código HTTP 403 (
                  <code>EDICION_DESHABILITADA</code>). Esto <strong>no significa</strong> que el sitio
                  esté inactivo o fuera de línea: su infraestructura, analítica de métricas y
                  despliegue en Vercel se encuentran totalmente operativos.
                </p>
              </div>
            )}
          </section>

          {/* Navegación e Integración con Módulos */}
          <section>
            <h4
              style={{
                margin: "0 0 0.85rem",
                fontSize: "0.95rem",
                fontWeight: 700,
                color: "var(--text-primary)",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              Módulos Vinculados
            </h4>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {isEditorial ? (
                <>
                  <a
                    href={`/panel/publicaciones/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                    className="site-module-link"
                  >
                    <div className="site-module-link__left">
                      <span className="site-module-link__title">Publicaciones</span>
                      <span className="site-module-link__desc">
                        Ver y administrar catálogo de artículos publicados
                      </span>
                    </div>
                    <span className="site-module-link__arrow">→</span>
                  </a>

                  <a
                    href={`/panel/borradores/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                    className="site-module-link"
                  >
                    <div className="site-module-link__left">
                      <span className="site-module-link__title">Borradores</span>
                      <span className="site-module-link__desc">
                        Revisar artículos preliminares y preparar publicación
                      </span>
                    </div>
                    <span className="site-module-link__arrow">→</span>
                  </a>

                  <a
                    href={`/panel/categorias/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                    className="site-module-link"
                  >
                    <div className="site-module-link__left">
                      <span className="site-module-link__title">Categorías</span>
                      <span className="site-module-link__desc">
                        Organizar la taxonomía editorial de contenidos
                      </span>
                    </div>
                    <span className="site-module-link__arrow">→</span>
                  </a>

                  <a
                    href={`/panel/plantilla/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                    className="site-module-link"
                  >
                    <div className="site-module-link__left">
                      <span className="site-module-link__title">Plantilla Estándar</span>
                      <span className="site-module-link__desc">
                        Configuración de tema visual y dimensiones de lectura
                      </span>
                    </div>
                    <span className="site-module-link__arrow">→</span>
                  </a>

                  <a
                    href={`/panel/previsualizacion/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                    className="site-module-link"
                  >
                    <div className="site-module-link__left">
                      <span className="site-module-link__title">Previsualización</span>
                      <span className="site-module-link__desc">
                        Vista preliminar en vivo de la experiencia de lectura
                      </span>
                    </div>
                    <span className="site-module-link__arrow">→</span>
                  </a>
                </>
              ) : (
                <div
                  style={{
                    padding: "0.85rem 1rem",
                    background: "var(--bg-secondary)",
                    borderRadius: "var(--radius-control)",
                    fontSize: "0.85rem",
                    color: "var(--text-secondary)",
                    border: "1px dashed var(--border)",
                  }}
                >
                  Los módulos editoriales (Publicaciones, Borradores, Categorías) están
                  deshabilitados para este sitio por su arquitectura estática.
                </div>
              )}

              {/* Módulos comunes a ambos sitios */}
              <a
                href={`/panel/metricas/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                className="site-module-link"
              >
                <div className="site-module-link__left">
                  <span className="site-module-link__title">Métricas y Analítica</span>
                  <span className="site-module-link__desc">
                    Tráfico de usuarios, sesiones y consultas de búsqueda (API 3)
                  </span>
                </div>
                <span className="site-module-link__arrow">→</span>
              </a>

              <a
                href={`/panel/despliegue/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                className="site-module-link"
              >
                <div className="site-module-link__left">
                  <span className="site-module-link__title">Construcción y Despliegue</span>
                  <span className="site-module-link__desc">
                    Generación SSG con Docker (API 2) y publicación en Vercel
                  </span>
                </div>
                <span className="site-module-link__arrow">→</span>
              </a>
            </div>
          </section>

          {/* Nota de Arquitectura */}
          <details
            className="editorial-advanced-details"
            style={{
              padding: "0.75rem 1rem",
              background: "#FAF9FB",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-control)",
              fontSize: "0.825rem",
              color: "var(--text-secondary)",
            }}
          >
            <summary style={{ cursor: "pointer", fontWeight: 600, color: "var(--text-muted)" }}>
              Información de protección y políticas del sitio
            </summary>
            <p style={{ margin: "0.5rem 0 0", lineHeight: 1.5 }}>
              La configuración de los sitios web se encuentra protegida para evitar modificaciones accidentales en los enlaces permanentes y garantizar la continuidad de tus publicaciones.
            </p>
          </details>
        </div>

        {/* Footer */}
        <footer className="pub-modal-footer">
          <div className="pub-modal-footer__left">
            <span>
              Sitio: <strong>{site.nombre}</strong>
            </span>
          </div>
          <div className="pub-modal-footer__right">
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              Cerrar detalles
            </button>
          </div>
        </footer>
      </div>

      <style>{`
        .site-module-link {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 0.85rem 1rem;
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-control);
          text-decoration: none;
          transition: all 0.15s ease;
        }
        .site-module-link:hover {
          border-color: var(--brand);
          background: var(--bg-brand-subtle);
          transform: translateX(2px);
        }
        .site-module-link__left {
          display: flex;
          flex-direction: column;
          gap: 0.15rem;
        }
        .site-module-link__title {
          font-size: 0.9rem;
          font-weight: 600;
          color: var(--text-primary);
        }
        .site-module-link__desc {
          font-size: 0.775rem;
          color: var(--text-secondary);
        }
        .site-module-link__arrow {
          font-size: 1.1rem;
          color: var(--brand);
          font-weight: 700;
        }
      `}</style>
    </div>
  );
}
