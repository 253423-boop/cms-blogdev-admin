import { useEffect, useState } from "react";
import { ApiError, listSites, type Sitio } from "../../lib/api1";
import { PREVIEW_SITES } from "./editorial/editorial-shared";
import { SiteDetailModal } from "./SiteDetailModal";
import "./editorial/editorial.css";

export function SitiosManager() {
  const [sites, setSites] = useState<Sitio[]>([]);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSite, setSelectedSite] = useState<Sitio | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const searchParams = new URLSearchParams(window.location.search);
    const detailTarget = searchParams.get("detail") || searchParams.get("sitio_id");

    listSites()
      .then((res) => {
        if (!active) return;
        setSites(res.items);
        if (detailTarget) {
          const match = res.items.find(
            (s) => s.sitio_id === detailTarget || s.slug === detailTarget
          );
          if (match) setSelectedSite(match);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setOfflineMode(true);
        setSites(PREVIEW_SITES);
        if (detailTarget) {
          const match = PREVIEW_SITES.find(
            (s) => s.sitio_id === detailTarget || s.slug === detailTarget
          );
          if (match) setSelectedSite(match);
        }
        if (err instanceof ApiError && err.code !== "CONEXION_NO_DISPONIBLE") {
          setError(err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleCopyId = (id: string) => {
    navigator.clipboard?.writeText(id).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="pub-module">
      {/* Banner de previsualización local (EC2 apagada) */}
      {offlineMode && (
        <div className="pub-banner pub-banner--info" role="status">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <div>
            <strong>Modo de demostración local activo.</strong> La instancia backend en AWS EC2 se
            encuentra en reposo. Se muestra la topología de sitios en modo consulta sin alterar el
            entorno de producción.
          </div>
        </div>
      )}

      {/* Banner de error si la sesión falló o hubo problema */}
      {error && !offlineMode && (
        <div className="pub-banner pub-banner--error" role="alert">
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
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="pub-banner__close"
            onClick={() => setError(null)}
            aria-label="Cerrar alerta"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header Card: Resumen de Infraestructura Multi-Sitio */}
      <section className="dashboard-card pub-header-card">
        <div className="pub-header-card__top">
          <div>
            <span className="pub-selector-label">Topología de Infraestructura</span>
            <h2
              style={{
                fontFamily: "var(--font-serif)",
                fontSize: "1.6rem",
                margin: "0.25rem 0 0.15rem",
                color: "var(--text-primary)",
              }}
            >
              Sitios Configurados en API 1
            </h2>
            <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--text-secondary)" }}>
              CMS BlogDev administra dos proyectos independientes con arquitecturas diferenciadas.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span
              style={{
                fontSize: "0.85rem",
                color: "var(--text-secondary)",
                background: "var(--bg-secondary)",
                padding: "0.35rem 0.75rem",
                borderRadius: "var(--radius-control)",
                border: "1px solid var(--border)",
              }}
            >
              Total registrados: <strong>{sites.length} sitios</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Grilla de Sitios */}
      {loading ? (
        <div
          className="dashboard-card"
          style={{ textAlign: "center", padding: "3.5rem 1rem", color: "var(--text-muted)" }}
        >
          Cargando sitios configurados en API 1...
        </div>
      ) : sites.length === 0 ? (
        <div
          className="dashboard-card"
          style={{ textAlign: "center", padding: "3.5rem 1rem", color: "var(--text-secondary)" }}
        >
          No se encontraron sitios registrados en el sistema.
        </div>
      ) : (
        <div
          className="sitios-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(22rem, 1fr))",
            gap: "1.5rem",
          }}
        >
          {sites.map((site) => {
            const isEditorial = site.editorial_habilitado;
            return (
              <article
                key={site.sitio_id}
                className="dashboard-card site-card"
                style={{
                  padding: "1.75rem",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "1.25rem",
                  transition: "border-color 0.15s ease",
                }}
              >
                {/* Encabezado de la Tarjeta */}
                <header
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "1rem",
                  }}
                >
                  <div>
                    {isEditorial ? (
                      <span className="pub-status-pill pub-status-pill--publicada">
                        <span className="status-dot" aria-hidden="true" />
                        <span>Editorial Habilitada</span>
                      </span>
                    ) : (
                      <span
                        className="pub-status-pill"
                        style={{
                          background: "#EFF6FF",
                          color: "#1E40AF",
                        }}
                      >
                        <span
                          className="status-dot"
                          style={{ background: "#3B82F6" }}
                          aria-hidden="true"
                        />
                        <span>Sitio Estático • Edición Deshabilitada</span>
                      </span>
                    )}

                    <h3
                      style={{
                        margin: "0.75rem 0 0.15rem",
                        fontFamily: "var(--font-serif)",
                        fontSize: "1.65rem",
                        color: "var(--text-primary)",
                        lineHeight: 1.2,
                      }}
                    >
                      {site.nombre}
                    </h3>
                    <span
                      style={{
                        fontFamily: "monospace",
                        color: "var(--brand)",
                        fontWeight: 600,
                        fontSize: "0.85rem",
                      }}
                    >
                      /{site.slug}
                    </span>
                  </div>

                  <span className="pub-rev-badge" title="Revisión actual del sitio">
                    v{site.revision_actual}
                  </span>
                </header>

                {/* Cuerpo de la Tarjeta (Datos Reales API 1) */}
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {/* UUID (Detalles técnicos colapsables) */}
                  <details
                    style={{
                      background: "var(--bg-secondary)",
                      padding: "0.45rem 0.75rem",
                      borderRadius: "6px",
                      border: "1px solid var(--border)",
                      cursor: "pointer",
                    }}
                  >
                    <summary style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--text-muted)", marginBottom: "0.25rem" }}>
                      Identificador técnico (ID)
                    </summary>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "0.5rem",
                        marginTop: "0.25rem",
                        cursor: "default",
                      }}
                    >
                      <code
                        style={{
                          fontSize: "0.75rem",
                          color: "var(--text-primary)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={site.sitio_id}
                      >
                        {site.sitio_id}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyId(site.sitio_id)}
                        style={{
                          background: "none",
                          border: 0,
                          cursor: "pointer",
                          padding: "0.15rem 0.35rem",
                          fontSize: "0.75rem",
                          color: copiedId === site.sitio_id ? "var(--status-success)" : "var(--brand)",
                          fontWeight: 600,
                        }}
                        title="Copiar ID al portapapeles"
                        aria-label={`Copiar ID de ${site.nombre}`}
                      >
                        {copiedId === site.sitio_id ? "✓ Copiado" : "Copiar"}
                      </button>
                    </div>
                  </details>

                  {/* URL Pública */}
                  <div style={{ fontSize: "0.85rem" }}>
                    <span style={{ color: "var(--text-muted)", fontSize: "0.775rem", display: "block" }}>
                      URL Pública:
                    </span>
                    {site.url_publica ? (
                      <a
                        href={site.url_publica}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          color: "var(--brand)",
                          fontWeight: 500,
                          textDecoration: "underline",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.25rem",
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
                      <span style={{ color: "var(--text-muted)", fontStyle: "italic" }}>
                        No configurada en backend
                      </span>
                    )}
                  </div>

                  {/* Descripción (si existe) */}
                  {site.descripcion && (
                    <p
                      style={{
                        margin: "0.25rem 0 0",
                        fontSize: "0.85rem",
                        color: "var(--text-secondary)",
                        lineHeight: 1.45,
                      }}
                    >
                      {site.descripcion}
                    </p>
                  )}

                  {/* Matriz de Capacidades */}
                  <div style={{ marginTop: "0.25rem" }}>
                    <span
                      style={{
                        fontSize: "0.725rem",
                        fontWeight: 700,
                        color: "var(--text-muted)",
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        display: "block",
                        marginBottom: "0.35rem",
                      }}
                    >
                      Módulos Disponibles:
                    </span>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem" }}>
                      {isEditorial ? (
                        <>
                          <span className="pub-cat-tag">Publicaciones</span>
                          <span className="pub-cat-tag">Borradores</span>
                          <span className="pub-cat-tag">Categorías</span>
                          <span className="pub-cat-tag">Plantilla</span>
                          <span className="pub-cat-tag">Métricas</span>
                          <span className="pub-cat-tag">Despliegue</span>
                        </>
                      ) : (
                        <>
                          <span className="pub-cat-tag">Métricas</span>
                          <span className="pub-cat-tag">Despliegue</span>
                          <span
                            className="pub-cat-tag"
                            style={{
                              background: "transparent",
                              border: "1px dashed var(--border)",
                              color: "var(--text-muted)",
                            }}
                          >
                            Sin gestión editorial
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Acciones de la Tarjeta */}
                <footer
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.6rem",
                    paddingTop: "1rem",
                    borderTop: "1px solid var(--border)",
                    marginTop: "auto",
                  }}
                >
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => setSelectedSite(site)}
                    style={{ width: "100%", justifyContent: "center" }}
                  >
                    Ver detalles del sitio
                  </button>

                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    {isEditorial && (
                      <a
                        href={`/panel/publicaciones/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                        className="btn btn--secondary"
                        style={{ flex: 1, justifyContent: "center", fontSize: "0.8rem" }}
                      >
                        Publicaciones
                      </a>
                    )}
                    <a
                      href={`/panel/metricas/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                      className="btn btn--secondary"
                      style={{ flex: 1, justifyContent: "center", fontSize: "0.8rem" }}
                    >
                      Métricas
                    </a>
                    <a
                      href={`/panel/despliegue/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
                      className="btn btn--secondary"
                      style={{ flex: 1, justifyContent: "center", fontSize: "0.8rem" }}
                    >
                      Despliegue
                    </a>
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      )}

      {/* Nota Técnica de Arquitectura (Solo Consulta) */}
      <section
        className="dashboard-card"
        style={{
          padding: "1.25rem 1.5rem",
          background: "#FAF9FB",
          border: "1px solid var(--border)",
          display: "flex",
          gap: "1rem",
          alignItems: "flex-start",
        }}
      >
        <div
          style={{
            width: "2rem",
            height: "2rem",
            borderRadius: "50%",
            background: "var(--bg-brand-subtle)",
            color: "var(--brand)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            marginTop: "0.15rem",
          }}
          aria-hidden="true"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </div>
        <div>
          <h4
            style={{
              margin: "0 0 0.35rem",
              fontSize: "0.95rem",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            Especificación de API 1: Aprovisionamiento Protegido
          </h4>
          <p
            style={{
              margin: 0,
              fontSize: "0.85rem",
              color: "var(--text-secondary)",
              lineHeight: 1.5,
            }}
          >
            El backend de CMS BlogDev opera en modo consulta para los sitios web. La creación,
            edición de nombres/slugs y eliminación de sitios se encuentra protegida a nivel de base
            de datos para garantizar la integridad referencial de publicaciones, plantillas y órdenes
            de despliegue. No existen formularios de modificación en este módulo por diseño estricto
            de seguridad.
          </p>
        </div>
      </section>

      {/* Modal de Detalle Completo */}
      <SiteDetailModal
        isOpen={Boolean(selectedSite)}
        site={selectedSite}
        onClose={() => setSelectedSite(null)}
      />
    </div>
  );
}
