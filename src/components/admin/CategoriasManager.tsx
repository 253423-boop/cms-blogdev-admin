import { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  listCategories,
  listPublications,
  listSites,
  type Categoria,
  type Publicacion,
  type Sitio,
} from "../../lib/api1";
import {
  PREVIEW_CATEGORIES,
  PREVIEW_PUBLICATIONS,
  PREVIEW_SITES,
} from "./editorial/editorial-shared";
import { CategoryDeleteModal } from "./editorial/CategoryDeleteModal";
import { CategoryFormModal } from "./editorial/CategoryFormModal";
import "./editorial/editorial.css";

export function CategoriasManager() {
  const [sites, setSites] = useState<Sitio[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [categories, setCategories] = useState<Categoria[]>([]);
  const [publications, setPublications] = useState<Publicacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Filtro de búsqueda
  const [searchQuery, setSearchQuery] = useState("");

  // Modales
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Categoria | null>(null);
  const [deletingCategory, setDeletingCategory] = useState<Categoria | null>(null);

  // 1. Cargar sitios iniciales
  useEffect(() => {
    let active = true;
    const searchParams = new URLSearchParams(window.location.search);
    const urlSiteId = searchParams.get("sitio_id");
    const autoNew = searchParams.get("action") === "new";

    listSites()
      .then((res) => {
        if (!active) return;
        setSites(res.items);
        const target = res.items.find((s) => s.sitio_id === urlSiteId) ?? res.items[0];
        if (target) {
          setSelectedSiteId(target.sitio_id);
        }
        if (autoNew && target?.editorial_habilitado) {
          setCreateModalOpen(true);
        }
      })
      .catch(() => {
        if (!active) return;
        setOfflineMode(true);
        setSites(PREVIEW_SITES);
        const target = PREVIEW_SITES.find((s) => s.sitio_id === urlSiteId) ?? PREVIEW_SITES[0];
        setSelectedSiteId(target.sitio_id);
        if (autoNew && target.editorial_habilitado) {
          setCreateModalOpen(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const currentSite = useMemo(
    () => sites.find((s) => s.sitio_id === selectedSiteId),
    [sites, selectedSiteId]
  );

  // 2. Cargar categorías y publicaciones para el sitio seleccionado
  const loadSiteData = async (siteId: string) => {
    if (!siteId) return;
    setLoading(true);
    setGeneralError(null);

    if (offlineMode) {
      if (siteId === PREVIEW_SITES[0].sitio_id) {
        setCategories(PREVIEW_CATEGORIES);
        setPublications(PREVIEW_PUBLICATIONS);
      } else {
        setCategories([]);
        setPublications([]);
      }
      setLoading(false);
      return;
    }

    try {
      const [catRes, pubRes] = await Promise.all([
        listCategories(siteId),
        listPublications(siteId),
      ]);
      setCategories(catRes.items);
      setPublications(pubRes.items);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === "CONEXION_NO_DISPONIBLE") {
        setOfflineMode(true);
        setCategories(PREVIEW_CATEGORIES);
        setPublications(PREVIEW_PUBLICATIONS);
      } else {
        const msg =
          err instanceof ApiError ? err.message : "No fue posible cargar las categorías del sitio.";
        setGeneralError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedSiteId) {
      loadSiteData(selectedSiteId);
    }
  }, [selectedSiteId, offlineMode]);

  const isTestPost = (slug?: string | null) => {
    if (!slug) return false;
    return slug.startsWith("staging-") || slug.startsWith("e2e-");
  };

  // Mapa de conteo de publicaciones por categoría (excluyendo pruebas técnicas automatizadas)
  const publicationCountMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of publications) {
      if (p.categoria_id && !isTestPost(p.slug)) {
        map[p.categoria_id] = (map[p.categoria_id] || 0) + 1;
      }
    }
    return map;
  }, [publications]);

  // Filtro reactivo de búsqueda
  const filteredCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.nombre.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q) ||
        (c.descripcion && c.descripcion.toLowerCase().includes(q))
    );
  }, [categories, searchQuery]);

  // Manejadores de guardado y eliminación
  const handleCategorySaved = (savedCategory: Categoria, isEdit: boolean) => {
    if (isEdit) {
      setCategories((prev) =>
        prev.map((c) => (c.categoria_id === savedCategory.categoria_id ? savedCategory : c))
      );
      setActionSuccess(`Categoría «${savedCategory.nombre}» actualizada exitosamente.`);
    } else {
      setCategories((prev) => [savedCategory, ...prev]);
      setActionSuccess(`Categoría «${savedCategory.nombre}» creada exitosamente.`);
    }
  };

  const handleCategoryDeleted = (categoryId: string) => {
    const deleted = categories.find((c) => c.categoria_id === categoryId);
    setCategories((prev) => prev.filter((c) => c.categoria_id !== categoryId));
    setActionSuccess(`Categoría «${deleted?.nombre ?? "seleccionada"}» eliminada permanentemente.`);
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
            encuentra en reposo. Se muestran las categorías de demostración sin alterar la base de
            datos de producción.
          </div>
        </div>
      )}

      {/* Banner de éxito de acciones */}
      {actionSuccess && (
        <div className="pub-banner pub-banner--success" role="status">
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
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            className="pub-banner__close"
            onClick={() => setActionSuccess(null)}
            aria-label="Cerrar notificación"
          >
            ✕
          </button>
        </div>
      )}

      {/* Banner de error general */}
      {generalError && (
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
            <span>{generalError}</span>
          </div>
          <button
            type="button"
            className="pub-banner__close"
            onClick={() => setGeneralError(null)}
            aria-label="Cerrar alerta"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header Card: Selector de sitio y Acción Principal */}
      <section className="dashboard-card pub-header-card">
        <div className="pub-header-card__top">
          <div className="pub-site-selector">
            <span className="pub-selector-label">Sitio:</span>
            <div className="pub-site-tabs" role="tablist" aria-label="Seleccionar sitio">
              {sites.map((site) => {
                const isActive = site.sitio_id === selectedSiteId;
                return (
                  <button
                    key={site.sitio_id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    className={`pub-site-tab ${isActive ? "pub-site-tab--active" : ""}`}
                    onClick={() => {
                      setSelectedSiteId(site.sitio_id);
                      setSearchQuery("");
                    }}
                  >
                    <span>{site.nombre}</span>
                    {site.sitio_id === selectedSiteId && (
                      <span className="pub-site-tab__badge">{categories.length}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pub-header-card__actions">
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => setCreateModalOpen(true)}
              disabled={loading || !currentSite?.editorial_habilitado}
              title={
                !currentSite?.editorial_habilitado
                  ? "La edición está deshabilitada para este sitio."
                  : undefined
              }
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Nueva categoría</span>
            </button>
          </div>
        </div>

        {/* Aviso de Edición Deshabilitada para Landing */}
        {currentSite && !currentSite.editorial_habilitado && (
          <div
            className="pub-banner pub-banner--info"
            style={{
              background: "#F8FAFC",
              border: "1px solid #E2E8F0",
              color: "#475569",
              marginTop: "0.25rem",
            }}
          >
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
            <div>
              <strong>Edición editorial deshabilitada:</strong> El sitio «{currentSite.nombre}» es un
              portafolio profesional estático y no admite administración dinámica de taxonomías.
            </div>
          </div>
        )}
      </section>

      {/* Toolbar: Búsqueda y conteo */}
      <section
        className="dashboard-card pub-filters-card"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
          padding: "1rem 1.5rem",
        }}
      >
        <div className="pub-search-wrapper">
          <svg
            className="pub-search-icon"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            className="pub-search-input"
            placeholder="Buscar categoría..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Buscar categoría"
          />
          {searchQuery && (
            <button
              type="button"
              className="pub-search-clear"
              onClick={() => setSearchQuery("")}
              aria-label="Limpiar búsqueda"
            >
              ✕
            </button>
          )}
        </div>

        <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
          {filteredCategories.length === categories.length ? (
            <span>
              Total: <strong>{categories.length}</strong> categorías registradas
            </span>
          ) : (
            <span>
              Mostrando <strong>{filteredCategories.length}</strong> de{" "}
              <strong>{categories.length}</strong> categorías
            </span>
          )}
        </div>
      </section>

      {/* Tabla de categorías */}
      <section className="dashboard-card pub-table-card">
        <div className="pub-table-wrapper">
          <table className="pub-table" aria-label="Catálogo de Categorías">
            <thead>
              <tr>
                <th style={{ width: "32%" }}>Categoría</th>
                <th style={{ width: "42%" }}>Descripción</th>
                <th style={{ width: "16%" }}>Publicaciones</th>
                <th style={{ width: "10%", textAlign: "right" }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", padding: "3rem" }}>
                    <div style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
                      Cargando categorías...
                    </div>
                  </td>
                </tr>
              ) : filteredCategories.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", padding: "3.5rem 1rem" }}>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: "0.75rem",
                      }}
                    >
                      <svg
                        width="40"
                        height="40"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{ color: "var(--text-muted)" }}
                        aria-hidden="true"
                      >
                        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                        <line x1="7" y1="7" x2="7.01" y2="7" />
                      </svg>
                      <p
                        style={{
                          margin: 0,
                          fontSize: "0.95rem",
                          fontWeight: 500,
                          color: "var(--text-primary)",
                        }}
                      >
                        {searchQuery
                          ? `No se encontraron categorías que coincidan con «${searchQuery}».`
                          : "No hay categorías registradas en este sitio."}
                      </p>
                      {currentSite?.editorial_habilitado && !searchQuery && (
                        <button
                          type="button"
                          className="btn btn--secondary"
                          style={{ marginTop: "0.5rem" }}
                          onClick={() => setCreateModalOpen(true)}
                        >
                          Crear la primera categoría
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredCategories.map((cat) => {
                  const associatedCount = publicationCountMap[cat.categoria_id] || 0;
                  return (
                    <tr key={cat.categoria_id} className="pub-row">
                      {/* Categoría: Nombre y slug */}
                      <td>
                        <div className="pub-title-box">
                          {currentSite?.editorial_habilitado ? (
                            <button
                              type="button"
                              className="pub-title-btn"
                              onClick={() => setEditingCategory(cat)}
                              title="Editar categoría"
                            >
                              {cat.nombre}
                            </button>
                          ) : (
                            <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                              {cat.nombre}
                            </span>
                          )}
                          <span className="pub-slug-text">/{cat.slug}</span>
                        </div>
                      </td>

                      {/* Descripción */}
                      <td>
                        {cat.descripcion ? (
                          <span
                            style={{
                              fontSize: "0.85rem",
                              color: "var(--text-secondary)",
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                              lineHeight: 1.4,
                            }}
                          >
                            {cat.descripcion}
                          </span>
                        ) : (
                          <span
                            style={{
                              fontSize: "0.825rem",
                              color: "var(--text-muted)",
                              fontStyle: "italic",
                            }}
                          >
                            Sin descripción
                          </span>
                        )}
                      </td>

                      {/* Publicaciones asociadas */}
                      <td>
                        <span
                          className="pub-cat-tag"
                          style={{
                            fontWeight: 600,
                            color: associatedCount > 0 ? "var(--brand)" : "var(--text-muted)",
                            background:
                              associatedCount > 0
                                ? "var(--bg-brand-subtle)"
                                : "var(--bg-secondary)",
                          }}
                        >
                          {associatedCount === 1
                            ? "1 publicación"
                            : `${associatedCount} publicaciones`}
                        </span>
                      </td>

                      {/* Acciones */}
                      <td style={{ textAlign: "right" }}>
                        <div className="pub-actions-group">
                          {currentSite?.editorial_habilitado && (
                            <>
                              <button
                                type="button"
                                className="pub-action-btn pub-action-btn--edit"
                                onClick={() => setEditingCategory(cat)}
                                title="Editar categoría"
                                aria-label={`Editar categoría ${cat.nombre}`}
                              >
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <path d="M12 20h9" />
                                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                                </svg>
                              </button>

                              <button
                                type="button"
                                className="pub-action-btn pub-action-btn--delete"
                                onClick={() => setDeletingCategory(cat)}
                                disabled={associatedCount > 0}
                                title={
                                  associatedCount > 0
                                    ? `No se puede eliminar: tiene ${associatedCount} publicación(es) vinculada(s)`
                                    : "Eliminar categoría"
                                }
                                aria-label={`Eliminar categoría ${cat.nombre}`}
                                style={{
                                  opacity: associatedCount > 0 ? 0.35 : 1,
                                  cursor: associatedCount > 0 ? "not-allowed" : "pointer",
                                }}
                              >
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  aria-hidden="true"
                                >
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                </svg>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal de Creación */}
      <CategoryFormModal
        isOpen={createModalOpen}
        mode="create"
        siteId={selectedSiteId}
        onClose={() => setCreateModalOpen(false)}
        onSaved={handleCategorySaved}
        offlineMode={offlineMode}
      />

      {/* Modal de Edición */}
      <CategoryFormModal
        isOpen={Boolean(editingCategory)}
        mode="edit"
        siteId={selectedSiteId}
        category={editingCategory}
        onClose={() => setEditingCategory(null)}
        onSaved={handleCategorySaved}
        offlineMode={offlineMode}
      />

      {/* Modal de Eliminación con Control de Integridad Referencial */}
      <CategoryDeleteModal
        isOpen={Boolean(deletingCategory)}
        category={deletingCategory}
        associatedCount={
          deletingCategory ? publicationCountMap[deletingCategory.categoria_id] || 0 : 0
        }
        onClose={() => setDeletingCategory(null)}
        onDeleted={handleCategoryDeleted}
        offlineMode={offlineMode}
      />
    </div>
  );
}
