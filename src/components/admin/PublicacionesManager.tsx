import { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  archivePublication,
  listCategories,
  listPublications,
  listSites,
  publishPublication,
  type Categoria,
  type Publicacion,
  type PublicacionEstado,
  type Sitio,
} from "../../lib/api1";
import {
  formatDate,
  PREVIEW_CATEGORIES,
  PREVIEW_PUBLICATIONS,
  PREVIEW_SITES,
  sanitizeEditorialHtml,
} from "./editorial/editorial-shared";
import { PublicationEditor } from "./editorial/PublicationEditor";
import { PublicationPreviewModal } from "./editorial/PublicationPreviewModal";
import { PublicationPublishModal } from "./editorial/PublicationPublishModal";
import "./editorial/editorial.css";

export function PublicacionesManager() {
  const [sites, setSites] = useState<Sitio[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [categories, setCategories] = useState<Categoria[]>([]);
  const [publications, setPublications] = useState<Publicacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Filtros y búsqueda
  const [statusFilter, setStatusFilter] = useState<"TODAS" | PublicacionEstado>("TODAS");
  const [categoryFilter, setCategoryFilter] = useState<string>("TODAS");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [showTestPosts, setShowTestPosts] = useState(false);
  const pageSize = 10;

  // Estados de Modales
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingPub, setEditingPub] = useState<Publicacion | null>(null);
  const [viewingPub, setViewingPub] = useState<Publicacion | null>(null);
  const [publishModalPub, setPublishModalPub] = useState<Publicacion | null>(null);
  const [archiveModalPub, setArchiveModalPub] = useState<Publicacion | null>(null);
  const [previewPub, setPreviewPub] = useState<Publicacion | null>(null);
  const [isSavingAction, setIsSavingAction] = useState(false);

  const isTestPost = (slug?: string | null) => {
    if (!slug) return false;
    return slug.startsWith("staging-") || slug.startsWith("e2e-");
  };

  const testPostsCount = useMemo(() => {
    return publications.filter((p) => isTestPost(p.slug)).length;
  }, [publications]);

  // 1. Cargar sitios iniciales
  useEffect(() => {
    let active = true;
    const searchParams = new URLSearchParams(window.location.search);
    const urlSiteId = searchParams.get("sitio_id");
    const autoNew = searchParams.get("action") === "new";
    const urlQuery = searchParams.get("q");
    if (urlQuery) {
      setSearchQuery(urlQuery);
    }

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

  // 2. Cargar publicaciones y categorías cada vez que cambia el sitio seleccionado
  const loadSiteData = async (siteId: string) => {
    if (!siteId) return;
    setLoading(true);
    setGeneralError(null);
    setCurrentPage(1);

    if (offlineMode) {
      if (siteId === PREVIEW_SITES[0].sitio_id) {
        setCategories(PREVIEW_CATEGORIES);
        setPublications(PREVIEW_PUBLICATIONS);
        const searchParams = new URLSearchParams(window.location.search);
        const actionParam = searchParams.get("action");
        if (actionParam === "archive") {
          const pubToArchive = PREVIEW_PUBLICATIONS.find((p) => p.estado === "PUBLICADA");
          if (pubToArchive) setArchiveModalPub(pubToArchive);
        } else if (actionParam === "view") {
          const pubToView = PREVIEW_PUBLICATIONS.find((p) => p.estado === "ARCHIVADA");
          if (pubToView) setViewingPub(pubToView);
        }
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
        const msg = err instanceof ApiError ? err.message : "No fue posible cargar los datos del sitio.";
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

  // Manejo de éxito tras crear o editar
  const handleFormSuccess = (saved: Publicacion, message: string) => {
    setActionSuccess(message);
    if (offlineMode) {
      setPublications((prev) => {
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
      loadSiteData(currentSite.sitio_id);
    }
  };

  // Confirmar publicación
  const handleConfirmPublish = async (pub: Publicacion) => {
    if (!currentSite) return;
    setIsSavingAction(true);
    try {
      if (offlineMode) {
        setPublications(
          publications.map((p) =>
            p.publicacion_id === pub.publicacion_id
              ? {
                  ...p,
                  estado: "PUBLICADA",
                  revision_publicacion: p.revision_publicacion + 1,
                  actualizada_en: new Date().toISOString(),
                }
              : p
          )
        );
        setActionSuccess(`La publicación "${pub.titulo || 'Sin título'}" ahora está PUBLICADA (Simulación local).`);
        setPublishModalPub(null);
        return;
      }

      await publishPublication(pub.publicacion_id, pub.revision_publicacion);
      setActionSuccess(
        `La publicación "${pub.titulo || 'Sin título'}" ha sido PUBLICADA con éxito. El pipeline automático ha programado la compilación (Astro SSG) y despliegue a Vercel.`
      );
      setPublishModalPub(null);
      await loadSiteData(currentSite.sitio_id);
    } catch (err: unknown) {
      alert(err instanceof ApiError ? err.message : "Error al publicar.");
    } finally {
      setIsSavingAction(false);
    }
  };

  // Confirmar archivado terminal (Acción permanente)
  const handleConfirmArchive = async () => {
    if (!archiveModalPub || !currentSite) return;
    setIsSavingAction(true);
    try {
      if (offlineMode) {
        setPublications(
          publications.map((p) =>
            p.publicacion_id === archiveModalPub.publicacion_id
              ? {
                  ...p,
                  estado: "ARCHIVADA",
                  revision_publicacion: p.revision_publicacion + 1,
                  actualizada_en: new Date().toISOString(),
                }
              : p
          )
        );
        setActionSuccess(`La publicación "${archiveModalPub.titulo || 'Sin título'}" ha sido archivada permanentemente (Simulación local).`);
        setArchiveModalPub(null);
        return;
      }

      await archivePublication(archiveModalPub.publicacion_id, archiveModalPub.revision_publicacion);
      setActionSuccess(
        `La publicación "${archiveModalPub.titulo || 'Sin título'}" ha sido archivada permanentemente. El pipeline automático ha programado la compilación y despliegue del sitio actualizado.`
      );
      setArchiveModalPub(null);
      await loadSiteData(currentSite.sitio_id);
    } catch (err: unknown) {
      alert(err instanceof ApiError ? err.message : "Error al archivar la publicación.");
    } finally {
      setIsSavingAction(false);
    }
  };

  // Filtrado de publicaciones
  const filteredPublications = useMemo(() => {
    return publications.filter((pub) => {
      if (!showTestPosts && isTestPost(pub.slug)) return false;
      if (statusFilter !== "TODAS" && pub.estado !== statusFilter) return false;
      if (categoryFilter !== "TODAS" && pub.categoria_id !== categoryFilter) return false;
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const titleMatch = (pub.titulo ?? "").toLowerCase().includes(query);
        const slugMatch = (pub.slug ?? "").toLowerCase().includes(query);
        if (!titleMatch && !slugMatch) return false;
      }
      return true;
    });
  }, [publications, showTestPosts, statusFilter, categoryFilter, searchQuery]);

  // Paginación
  const totalPages = Math.max(1, Math.ceil(filteredPublications.length / pageSize));
  const paginatedPublications = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredPublications.slice(start, start + pageSize);
  }, [filteredPublications, currentPage, pageSize]);

  // Contadores por estado (calculados sobre publicaciones visibles sin contaminar con pruebas técnicas)
  const visibleBasePublications = useMemo(() => {
    return showTestPosts ? publications : publications.filter((p) => !isTestPost(p.slug));
  }, [publications, showTestPosts]);

  const statusCounts = useMemo(() => {
    return {
      TODAS: visibleBasePublications.length,
      BORRADOR: visibleBasePublications.filter((p) => p.estado === "BORRADOR").length,
      PUBLICADA: visibleBasePublications.filter((p) => p.estado === "PUBLICADA").length,
      ARCHIVADA: visibleBasePublications.filter((p) => p.estado === "ARCHIVADA").length,
    };
  }, [visibleBasePublications]);

  const getCategoryName = (catId?: string | null) => {
    if (!catId) return "Sin categoría";
    const cat = categories.find((c) => c.categoria_id === catId);
    return cat ? cat.nombre : "Sin categoría";
  };

  if (createModalOpen) {
    return (
      <PublicationEditor
        site={currentSite}
        categories={categories}
        offlineMode={offlineMode}
        onBack={() => setCreateModalOpen(false)}
        onSuccess={(saved, msg) => {
          setCreateModalOpen(false);
          handleFormSuccess(saved, msg);
        }}
      />
    );
  }

  if (editingPub) {
    return (
      <PublicationEditor
        publication={editingPub}
        site={currentSite}
        categories={categories}
        offlineMode={offlineMode}
        onBack={() => setEditingPub(null)}
        onSuccess={(saved, msg) => {
          setEditingPub(null);
          handleFormSuccess(saved, msg);
        }}
      />
    );
  }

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
            <strong>Modo previsualización local:</strong> El servidor backend (AWS EC2) se encuentra en reposo. Mostrando datos editoriales simulados para inspección visual y pruebas seguras sin modificar producción.
          </div>
        </div>
      )}

      {/* MENSAJE DE ÉXITO TEMPORAL */}
      {actionSuccess && (
        <div className="pub-banner pub-banner--success" role="alert">
          <div className="pub-banner__content">{actionSuccess}</div>
          <button type="button" className="pub-banner__close" onClick={() => setActionSuccess(null)}>
            ✕
          </button>
        </div>
      )}

      {/* ENCABEZADO Y CONTROLES DEL SITIO */}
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
                  ? "La edición de publicaciones no está habilitada para este sitio."
                  : "Crear una nueva publicación"
              }
              onClick={() => setCreateModalOpen(true)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Nueva publicación
            </button>
          </div>
        </div>

        {/* ADVERTENCIA SI EL SITIO TIENE EDITORIAL DESHABILITADO */}
        {currentSite && !currentSite.editorial_habilitado && (
          <div className="pub-site-notice">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>
              <strong>Editorial inactivo en {currentSite.nombre}:</strong> Este sitio funciona como portafolio personal y su contenido se compila a partir de plantillas estáticas. La creación y edición de artículos está restringida para este dominio.
            </span>
          </div>
        )}
      </div>

      {/* BARRA DE FILTROS Y BÚSQUEDA */}
      <div className="pub-toolbar card-surface">
        <div className="pub-status-filters" role="group" aria-label="Filtrar por estado">
          {(["TODAS", "BORRADOR", "PUBLICADA", "ARCHIVADA"] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`pub-filter-btn ${statusFilter === st ? "pub-filter-btn--active" : ""}`}
              onClick={() => {
                setStatusFilter(st);
                setCurrentPage(1);
              }}
            >
              {st === "TODAS" ? "Todas" : st === "BORRADOR" ? "Borradores" : st === "PUBLICADA" ? "Publicadas" : "Archivadas"}
              <span className="pub-filter-count">{statusCounts[st]}</span>
            </button>
          ))}

          {testPostsCount > 0 && (
            <button
              type="button"
              className={`pub-filter-btn ${showTestPosts ? "pub-filter-btn--active" : ""}`}
              onClick={() => {
                setShowTestPosts(!showTestPosts);
                setCurrentPage(1);
              }}
              title={showTestPosts ? "Ocultar pruebas de staging" : "Mostrar pruebas de staging"}
              style={{ fontSize: "0.8rem", border: "1px dashed var(--border)" }}
            >
              <span>{showTestPosts ? "☑" : "☐"} Pruebas técnicas ({testPostsCount})</span>
            </button>
          )}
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
              placeholder="Buscar publicación..."
              aria-label="Buscar publicación"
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

      {/* ERROR GENERAL DE CARGA */}
      {generalError && (
        <div className="pub-banner pub-banner--error" role="alert">
          <p><strong>Error:</strong> {generalError}</p>
          <button type="button" className="btn btn--subtle" onClick={() => selectedSiteId && loadSiteData(selectedSiteId)}>
            Reintentar carga
          </button>
        </div>
      )}

      {/* TABLA PRINCIPAL DE PUBLICACIONES */}
      <div className="pub-table-card card-surface">
        {loading ? (
          <div className="pub-loading-state">
            <div className="pub-spinner" aria-hidden="true" />
            <p>Cargando publicaciones...</p>
          </div>
        ) : paginatedPublications.length === 0 ? (
          <div className="pub-empty-state">
            <div className="pub-empty-icon" aria-hidden="true">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
            </div>
            <h3>No se encontraron publicaciones</h3>
            <p>
              {publications.length === 0
                ? "Este sitio no tiene artículos registrados aún."
                : "No hay publicaciones que coincidan con los filtros seleccionados."}
            </p>
            {currentSite?.editorial_habilitado && publications.length === 0 && (
              <button type="button" className="btn btn--primary" onClick={() => setCreateModalOpen(true)}>
                Redactar primer borrador
              </button>
            )}
          </div>
        ) : (
          <div className="pub-table-wrapper">
            <table className="pub-table">
              <thead>
                <tr>
                  <th scope="col" style={{ width: "42%" }}>Título</th>
                  <th scope="col" style={{ width: "18%" }}>Categoría</th>
                  <th scope="col" style={{ width: "16%" }}>Fecha</th>
                  <th scope="col" style={{ width: "14%" }}>Estado</th>
                  <th scope="col" style={{ width: "10%", textAlign: "right" }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {paginatedPublications.map((pub) => {
                  const isDraft = pub.estado === "BORRADOR";
                  const isPublished = pub.estado === "PUBLICADA";
                  const isArchived = pub.estado === "ARCHIVADA";

                  return (
                    <tr key={pub.publicacion_id} className={`pub-row pub-row--${pub.estado.toLowerCase()}`}>
                      <td className="pub-col-title">
                        <div className="pub-title-box">
                          <button
                            type="button"
                            className="pub-title-btn"
                            onClick={() => (isArchived ? setViewingPub(pub) : setEditingPub(pub))}
                            title={isArchived ? "Ver detalles de publicación archivada" : "Editar publicación"}
                          >
                            {pub.titulo || <span className="text-muted">Sin título asignado</span>}
                          </button>
                          <span className="pub-slug-text">/{pub.slug || "sin-slug"}</span>
                        </div>
                      </td>

                      <td className="pub-col-cat">
                        <span className="pub-cat-tag">{getCategoryName(pub.categoria_id)}</span>
                      </td>

                      <td className="pub-col-date">
                        <span className="pub-date-text">{formatDate(pub.actualizada_en || pub.creada_en)}</span>
                      </td>

                      <td className="pub-col-status">
                        <span className={`pub-status-pill pub-status-pill--${pub.estado.toLowerCase()}`}>
                          <span className="status-dot" aria-hidden="true" />
                          {isDraft ? "Borrador" : isPublished ? "Publicada" : "Archivada"}
                        </span>
                        {isPublished && !isTestPost(pub.slug) && (
                          <a
                            href={`https://blogdev-ivanna.vercel.app/${pub.slug}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", fontSize: "0.725rem", color: "var(--brand)", marginTop: "0.25rem", textDecoration: "none", fontWeight: 600 }}
                            title="Ver artículo publicado en internet"
                          >
                            <span>En línea</span>
                            <span aria-hidden="true">↗</span>
                          </a>
                        )}
                      </td>

                      <td className="pub-col-actions">
                        <div className="pub-actions-group">
                          {/* PREVISUALIZAR */}
                          <button
                            type="button"
                            className="pub-action-btn"
                            title="Previsualizar artículo"
                            onClick={() => setPreviewPub(pub)}
                          >
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          </button>

                          {/* ACCIONES SEGÚN ESTADO Y REGLAS DE API 1 */}
                          {isDraft && (
                            <>
                              <button
                                type="button"
                                className="pub-action-btn pub-action-btn--edit"
                                title="Editar borrador"
                                onClick={() => setEditingPub(pub)}
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                className="pub-action-btn pub-action-btn--publish"
                                title="Publicar borrador"
                                onClick={() => setPublishModalPub(pub)}
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M5 12h14" />
                                  <path d="M12 5l7 7-7 7" />
                                </svg>
                              </button>
                            </>
                          )}

                          {isPublished && (
                            <>
                              <button
                                type="button"
                                className="pub-action-btn pub-action-btn--edit"
                                title="Editar contenido (Slug protegido)"
                                onClick={() => setEditingPub(pub)}
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                className="pub-action-btn pub-action-btn--archive"
                                title="Archivar definitivamente"
                                onClick={() => setArchiveModalPub(pub)}
                              >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                  <polyline points="21 8 21 21 3 21 3 8" />
                                  <rect x="1" y="3" width="22" height="5" />
                                  <line x1="10" y1="12" x2="14" y2="12" />
                                </svg>
                              </button>
                            </>
                          )}

                          {/* REGLA TERMINAL: Publicación archivada no permite edición ni restauración */}
                          {isArchived && (
                            <button
                              type="button"
                              className="pub-action-btn pub-action-btn--view"
                              title="Ver detalles (Estado terminal - Solo lectura)"
                              onClick={() => setViewingPub(pub)}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="12" cy="12" r="10" />
                                <line x1="12" y1="16" x2="12" y2="12" />
                                <line x1="12" y1="8" x2="12.01" y2="8" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* PAGINACIÓN */}
        {filteredPublications.length > pageSize && (
          <div className="pub-pagination">
            <span className="pub-pagination-info">
              Mostrando {(currentPage - 1) * pageSize + 1}–
              {Math.min(currentPage * pageSize, filteredPublications.length)} de {filteredPublications.length} artículos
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

      {/* MODAL REUTILIZADO DE PREVISUALIZACIÓN */}
      <PublicationPreviewModal
        publication={previewPub}
        offlineMode={offlineMode}
        onClose={() => setPreviewPub(null)}
      />

      {/* MODAL REUTILIZADO DE CONFIRMACIÓN DE PUBLICACIÓN */}
      <PublicationPublishModal
        publication={publishModalPub}
        categories={categories}
        isSaving={isSavingAction}
        onClose={() => setPublishModalPub(null)}
        onConfirmPublish={handleConfirmPublish}
      />

      {/* MODAL DE ARCHIVADO TERMINAL (ACCIÓN PERMANENTE) */}
      {archiveModalPub && (
        <div className="pub-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="archive-modal-title">
          <div className="pub-alert-dialog card-surface pub-alert-dialog--warning">
            <div className="archive-warning-badge">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </div>
            <h3 id="archive-modal-title">Archivar publicación definitivamente</h3>
            <p className="archive-callout">
              <strong>ADVERTENCIA TÉCNICA:</strong> Esta acción es <u>permanente e irreversible</u>. Según las reglas del CMS BlogDev y API 1, una publicación en estado <code>ARCHIVADA</code> nunca podrá editarse, publicarse ni restaurarse nuevamente.
            </p>
            <p>
              ¿Estás seguro de que deseas archivar <strong>"{archiveModalPub.titulo || 'Sin título'}"</strong>?
            </p>

            <div className="pub-alert-dialog__actions">
              <button type="button" className="btn btn--outline" onClick={() => setArchiveModalPub(null)}>
                Cancelar y conservar
              </button>
              <button
                type="button"
                className="btn btn--danger"
                disabled={isSavingAction}
                onClick={handleConfirmArchive}
              >
                {isSavingAction ? "Archivando..." : "Sí, archivar permanentemente"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE VER DETALLES (SOLO LECTURA PARA ARCHIVADAS) */}
      {viewingPub && (
        <div className="pub-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="view-modal-title">
          <div className="pub-modal-card">
            <header className="pub-modal-header">
              <div>
                <span className="pub-modal-badge badge--archived">
                  {viewingPub.estado === "ARCHIVADA" ? "Estado Terminal • Archivada" : `Estado: ${viewingPub.estado}`}
                </span>
                <h3 id="view-modal-title" className="pub-modal-title">
                  {viewingPub.titulo || "Sin título"}
                </h3>
              </div>
              <button type="button" className="pub-modal-close" onClick={() => setViewingPub(null)}>
                ✕
              </button>
            </header>

            <div className="pub-modal-body">
              {viewingPub.estado === "ARCHIVADA" && (
                <div className="terminal-state-banner">
                  🔒 <strong>Publicación Archivada:</strong> Este artículo se encuentra en su estado final. No es posible editar su contenido ni restaurarlo a borrador.
                </div>
              )}

              <div className="pub-details-meta">
                <div className="meta-item">
                  <span className="meta-label">Slug:</span>
                  <code>/{viewingPub.slug || "sin-slug"}</code>
                </div>
                <div className="meta-item">
                  <span className="meta-label">Categoría:</span>
                  <span>{getCategoryName(viewingPub.categoria_id)}</span>
                </div>
                <div className="meta-item">
                  <span className="meta-label">Revisión:</span>
                  <span>v.{viewingPub.revision_publicacion}</span>
                </div>
                <div className="meta-item">
                  <span className="meta-label">Creado:</span>
                  <span>{formatDate(viewingPub.creada_en)}</span>
                </div>
                <div className="meta-item">
                  <span className="meta-label">Última actualización:</span>
                  <span>{formatDate(viewingPub.actualizada_en)}</span>
                </div>
              </div>

              <div className="pub-details-content">
                <h4>Contenido registrado</h4>
                <div
                  className="pub-rendered-view"
                  dangerouslySetInnerHTML={{ __html: sanitizeEditorialHtml(viewingPub.contenido ?? "<p>Sin contenido.</p>") }}
                />
              </div>
            </div>

            <footer className="pub-modal-footer">
              <div className="pub-modal-footer__left">
                <code>ID: {viewingPub.publicacion_id}</code>
              </div>
              <button type="button" className="btn btn--outline" onClick={() => setViewingPub(null)}>
                Cerrar
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
