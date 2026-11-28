import { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  listCategories,
  listPublications,
  listSites,
  publishPublication,
  type Categoria,
  type Publicacion,
  type Sitio,
} from "../../lib/api1";
import {
  formatDate,
  PREVIEW_CATEGORIES,
  PREVIEW_PUBLICATIONS,
  PREVIEW_SITES,
} from "./editorial/editorial-shared";
import { PublicationFormModal } from "./editorial/PublicationFormModal";
import { PublicationPreviewModal } from "./editorial/PublicationPreviewModal";
import { PublicationPublishModal } from "./editorial/PublicationPublishModal";
import "./editorial/editorial.css";

export function BorradoresManager() {
  const [sites, setSites] = useState<Sitio[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [categories, setCategories] = useState<Categoria[]>([]);
  const [drafts, setDrafts] = useState<Publicacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Filtros
  const [categoryFilter, setCategoryFilter] = useState<string>("TODAS");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Modales
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState<Publicacion | null>(null);
  const [previewDraft, setPreviewDraft] = useState<Publicacion | null>(null);
  const [publishCandidate, setPublishCandidate] = useState<Publicacion | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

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

  const currentSite = useMemo(() => sites.find((s) => s.sitio_id === selectedSiteId), [sites, selectedSiteId]);

  // 2. Cargar borradores y categorías del sitio
  const loadSiteDrafts = async (siteId: string) => {
    if (!siteId) return;
    setLoading(true);
    setGeneralError(null);
    setCurrentPage(1);

    if (offlineMode) {
      if (siteId === PREVIEW_SITES[0].sitio_id) {
        setCategories(PREVIEW_CATEGORIES);
        // Exclusivamente borradores
        setDrafts(PREVIEW_PUBLICATIONS.filter((p) => p.estado === "BORRADOR"));
      } else {
        setCategories([]);
        setDrafts([]);
      }
      setLoading(false);
      return;
    }

    try {
      const [catRes, pubRes] = await Promise.all([
        listCategories(siteId),
        listPublications(siteId, { estado: "BORRADOR" }),
      ]);
      setCategories(catRes.items);
      // Garantizar que únicamente se muestren publicaciones en estado BORRADOR
      setDrafts(pubRes.items.filter((p) => p.estado === "BORRADOR"));
    } catch (err: unknown) {
      if (err instanceof ApiError && err.code === "CONEXION_NO_DISPONIBLE") {
        setOfflineMode(true);
        setCategories(PREVIEW_CATEGORIES);
        setDrafts(PREVIEW_PUBLICATIONS.filter((p) => p.estado === "BORRADOR"));
      } else {
        const msg = err instanceof ApiError ? err.message : "No fue posible cargar los borradores.";
        setGeneralError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedSiteId) {
      loadSiteDrafts(selectedSiteId);
    }
  }, [selectedSiteId, offlineMode]);

  // Manejo de éxito tras crear o editar
  const handleFormSuccess = (saved: Publicacion, message: string) => {
    setActionSuccess(message);
    if (offlineMode) {
      setDrafts((prev) => {
        const idx = prev.findIndex((p) => p.publicacion_id === saved.publicacion_id);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = saved;
          return updated;
        }
        return [saved, ...prev];
      });
      return;
    }
    if (currentSite) {
      loadSiteDrafts(currentSite.sitio_id);
    }
  };

  // Confirmar publicación
  const handleConfirmPublish = async (pub: Publicacion) => {
    if (!currentSite) return;
    setIsPublishing(true);
    try {
      if (offlineMode) {
        // En simulación local: se retira de borradores
        setDrafts((prev) => prev.filter((p) => p.publicacion_id !== pub.publicacion_id));
        setActionSuccess(
          `El borrador "${pub.titulo || 'Sin título'}" ha sido publicado con éxito. Ahora está disponible en el módulo de Publicaciones como PUBLICADA (Simulación local).`
        );
        setPublishCandidate(null);
        return;
      }

      await publishPublication(pub.publicacion_id, pub.revision_publicacion);
      setActionSuccess(
        `El borrador "${pub.titulo || 'Sin título'}" ha sido publicado con éxito (estado editorial: PUBLICADA). El pipeline automático ha iniciado la compilación (Astro SSG) y su despliegue a Vercel.`
      );
      setPublishCandidate(null);
      await loadSiteDrafts(currentSite.sitio_id);
    } catch (err: unknown) {
      alert(err instanceof ApiError ? err.message : "Error al publicar el borrador.");
    } finally {
      setIsPublishing(false);
    }
  };

  // Filtrado de borradores
  const filteredDrafts = useMemo(() => {
    return drafts.filter((d) => {
      if (categoryFilter !== "TODAS" && d.categoria_id !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const titleMatch = (d.titulo ?? "").toLowerCase().includes(q);
        const slugMatch = (d.slug ?? "").toLowerCase().includes(q);
        if (!titleMatch && !slugMatch) return false;
      }
      return true;
    });
  }, [drafts, categoryFilter, searchQuery]);

  // Paginación
  const totalPages = Math.max(1, Math.ceil(filteredDrafts.length / pageSize));
  const paginatedDrafts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredDrafts.slice(start, start + pageSize);
  }, [filteredDrafts, currentPage, pageSize]);

  const getCategoryName = (catId?: string | null) => {
    if (!catId) return "Sin categoría";
    const cat = categories.find((c) => c.categoria_id === catId);
    return cat ? cat.nombre : "Sin categoría";
  };

  return (
    <div className="pub-module">
      {/* AVISO DE MODO DEMOSTRACIÓN / OFFLINE */}
      {offlineMode && (
        <div className="pub-banner pub-banner--info" role="status">
          <div className="pub-banner__icon" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
          </div>
          <div className="pub-banner__content">
            <strong>Modo previsualización local:</strong> El servidor backend (AWS EC2) se encuentra en reposo. Mostrando bandeja de borradores simulada para inspección visual y pruebas seguras sin modificar producción.
          </div>
        </div>
      )}

      {/* MENSAJE DE ÉXITO TRAS MUTACIÓN O PUBLICACIÓN */}
      {actionSuccess && (
        <div className="pub-banner pub-banner--success" role="alert">
          <div className="pub-banner__content">{actionSuccess}</div>
          <button type="button" className="pub-banner__close" onClick={() => setActionSuccess(null)}>
            ✕
          </button>
        </div>
      )}

      {/* CABECERA Y SELECTOR DE SITIO */}
      <div className="pub-header-card card-surface">
        <div className="pub-header-card__top">
          <div className="pub-site-selector">
            <span className="pub-selector-label">Sitio activo:</span>
            <div className="pub-site-tabs" role="tablist">
              {sites.map((site) => (
                <button
                  key={site.sitio_id}
                  type="button"
                  role="tab"
                  aria-selected={selectedSiteId === site.sitio_id}
                  className={`pub-site-tab ${selectedSiteId === site.sitio_id ? "pub-site-tab--active" : ""}`}
                  onClick={() => setSelectedSiteId(site.sitio_id)}
                >
                  <span className="pub-site-tab__name">{site.nombre}</span>
                  <span className={`pub-site-tab__badge ${site.editorial_habilitado ? "badge--active" : "badge--disabled"}`}>
                    {site.editorial_habilitado ? "Editorial" : "Estático"}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="pub-header-actions">
            <button
              type="button"
              className="btn btn--primary"
              disabled={!currentSite?.editorial_habilitado}
              title={
                !currentSite?.editorial_habilitado
                  ? "La edición editorial no está habilitada para este sitio."
                  : "Crear un nuevo borrador de artículo"
              }
              onClick={() => setCreateModalOpen(true)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Nuevo borrador
            </button>
          </div>
        </div>

        {/* AVISO PARA SITIO ESTÁTICO */}
        {currentSite && !currentSite.editorial_habilitado && (
          <div className="pub-site-notice">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>
              <strong>Editorial inactivo en {currentSite.nombre}:</strong> Este sitio se gestiona exclusivamente a través de plantillas estáticas de portafolio. La bandeja de borradores está inhabilitada para este dominio.
            </span>
          </div>
        )}
      </div>

      {/* BARRA DE HERRAMIENTAS Y BÚSQUEDA */}
      <div className="pub-toolbar card-surface">
        <div className="drafts-counter-badge">
          <span className="drafts-count-val">{filteredDrafts.length}</span>
          <span className="drafts-count-label">
            {filteredDrafts.length === 1 ? "borrador en preparación" : "borradores en preparación"}
          </span>
        </div>

        <div className="pub-secondary-filters">
          <div className="pub-search-wrapper">
            <svg className="pub-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              className="pub-search-input"
              placeholder="Buscar borrador por título o slug..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
            />
            {searchQuery && (
              <button type="button" className="pub-search-clear" onClick={() => setSearchQuery("")} title="Limpiar búsqueda">
                ✕
              </button>
            )}
          </div>

          <div className="pub-category-filter">
            <select
              aria-label="Filtrar por categoría"
              className="pub-select"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setCurrentPage(1);
              }}
            >
              <option value="TODAS">Todas las categorías</option>
              {categories.map((c) => (
                <option key={c.categoria_id} value={c.categoria_id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* ERROR GENERAL */}
      {generalError && (
        <div className="pub-banner pub-banner--error" role="alert">
          <p><strong>Error:</strong> {generalError}</p>
          <button type="button" className="btn btn--subtle" onClick={() => selectedSiteId && loadSiteDrafts(selectedSiteId)}>
            Reintentar carga
          </button>
        </div>
      )}

      {/* TABLA EXCLUSIVA DE BORRADORES */}
      <div className="pub-table-card card-surface">
        {loading ? (
          <div className="pub-loading-state">
            <div className="pub-spinner" aria-hidden="true" />
            <p>Cargando borradores...</p>
          </div>
        ) : paginatedDrafts.length === 0 ? (
          <div className="pub-empty-state">
            <div className="pub-empty-icon" aria-hidden="true">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
            </div>
            <h3>No hay borradores pendientes</h3>
            <p>
              {drafts.length === 0
                ? "Tienes todas tus publicaciones al día. Puedes crear un nuevo borrador cuando quieras."
                : "No se encontraron borradores con los filtros seleccionados."}
            </p>
            {currentSite?.editorial_habilitado && drafts.length === 0 && (
              <button type="button" className="btn btn--primary" onClick={() => setCreateModalOpen(true)}>
                Nuevo borrador
              </button>
            )}
          </div>
        ) : (
          <div className="pub-table-wrapper">
            <table className="pub-table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "46%" }}>Título del borrador</th>
                  <th scope="col" style={{ width: "22%" }}>Categoría</th>
                  <th scope="col" style={{ width: "18%" }}>Última modificación</th>
                  <th scope="col" style={{ width: "14%", textAlign: "right" }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {paginatedDrafts.map((draft) => (
                  <tr key={draft.publicacion_id} className="pub-row pub-row--borrador">
                    <td className="pub-col-title">
                      <div className="pub-title-box">
                        <button
                          type="button"
                          className="pub-title-btn"
                          onClick={() => setEditingDraft(draft)}
                          title="Continuar editando este borrador"
                        >
                          {draft.titulo || <span className="text-muted">Borrador preliminar sin título</span>}
                        </button>
                        <span className="pub-slug-text">/{draft.slug || "slug-pendiente"}</span>
                      </div>
                    </td>

                    <td className="pub-col-cat">
                      <span className="pub-cat-tag">{getCategoryName(draft.categoria_id)}</span>
                    </td>

                    <td className="pub-col-date">
                      <span className="pub-date-text">{formatDate(draft.actualizada_en || draft.creada_en)}</span>
                    </td>

                    <td className="pub-col-actions">
                      <div className="pub-actions-group">
                        <button
                          type="button"
                          className="pub-action-btn"
                          title="Previsualizar borrador"
                          aria-label={`Previsualizar ${draft.titulo || 'borrador'}`}
                          onClick={() => setPreviewDraft(draft)}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        </button>

                        <button
                          type="button"
                          className="pub-action-btn pub-action-btn--edit"
                          title="Continuar editando borrador"
                          aria-label={`Editar ${draft.titulo || 'borrador'}`}
                          onClick={() => setEditingDraft(draft)}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                        </button>

                        <button
                          type="button"
                          className="pub-action-btn pub-action-btn--publish"
                          title="Publicar en internet"
                          aria-label={`Publicar ${draft.titulo || 'borrador'}`}
                          onClick={() => setPublishCandidate(draft)}
                        >
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M5 12h14" />
                            <path d="M12 5l7 7-7 7" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINACIÓN */}
        {filteredDrafts.length > pageSize && (
          <div className="pub-pagination">
            <span className="pub-pagination-info">
              Mostrando {(currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, filteredDrafts.length)} de {filteredDrafts.length} borradores
            </span>
            <div className="pub-pagination-btns">
              <button
                type="button"
                className="btn btn--outline"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                Anterior
              </button>
              <span className="pub-page-number">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                className="btn btn--outline"
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* FORMULARIO REUTILIZADO PARA CREAR Y EDITAR BORRADORES */}
      <PublicationFormModal
        isOpen={createModalOpen}
        mode="create"
        site={currentSite}
        categories={categories}
        offlineMode={offlineMode}
        titleOverride="Nuevo borrador"
        onClose={() => setCreateModalOpen(false)}
        onSuccess={handleFormSuccess}
        onOpenPreview={(p) => setPreviewDraft(p)}
      />

      <PublicationFormModal
        isOpen={Boolean(editingDraft)}
        mode="edit"
        site={currentSite}
        categories={categories}
        publication={editingDraft}
        offlineMode={offlineMode}
        titleOverride={`Editar borrador: ${editingDraft?.titulo || 'Sin título'}`}
        onClose={() => setEditingDraft(null)}
        onSuccess={handleFormSuccess}
        onOpenPreview={(p) => setPreviewDraft(p)}
      />

      {/* PREVISUALIZACIÓN PRIVADA */}
      <PublicationPreviewModal
        publication={previewDraft}
        offlineMode={offlineMode}
        onClose={() => setPreviewDraft(null)}
      />

      {/* CONFIRMACIÓN DE PUBLICACIÓN */}
      <PublicationPublishModal
        publication={publishCandidate}
        categories={categories}
        isSaving={isPublishing}
        onClose={() => setPublishCandidate(null)}
        onConfirmPublish={handleConfirmPublish}
      />
    </div>
  );
}
