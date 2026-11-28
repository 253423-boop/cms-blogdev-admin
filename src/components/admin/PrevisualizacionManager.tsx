import React, { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  fetchPublicationPreviewHtml,
  listCategories,
  listPublications,
  listSites,
  type Categoria,
  type Publicacion,
  type Sitio,
} from "../../lib/api1";
import {
  formatDate,
  PREVIEW_CATEGORIES,
  PREVIEW_PUBLICATIONS,
  PREVIEW_SITES,
  PREVIEW_STANDARD_TEMPLATE,
  renderLocalPreviewHtml,
} from "./editorial/editorial-shared";
import "./editorial/editorial.css";

type ViewportMode = "desktop" | "tablet" | "mobile";
type FilterTab = "TODOS" | "BORRADOR" | "PUBLICADA" | "ARCHIVADA";

export function PrevisualizacionManager() {
  // Estado base de sitios y modo offline
  const [sites, setSites] = useState<Sitio[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [sitesLoading, setSitesLoading] = useState<boolean>(true);

  // Estado de publicaciones y taxonomía
  const [publications, setPublications] = useState<Publicacion[]>([]);
  const [categories, setCategories] = useState<Categoria[]>([]);
  const [contentLoading, setContentLoading] = useState<boolean>(true);
  const [generalError, setGeneralError] = useState<string | null>(null);

  // Filtros y selección
  const [activeTab, setActiveTab] = useState<FilterTab>("TODOS");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [showTechnicalTests, setShowTechnicalTests] = useState<boolean>(false);
  const [selectedPubId, setSelectedPubId] = useState<string>("");
  const [notFoundInUrl, setNotFoundInUrl] = useState<boolean>(false);

  // Renderizado de previsualización
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewLoading, setPreviewLoading] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isLocalFallback, setIsLocalFallback] = useState<boolean>(false);
  const [viewport, setViewport] = useState<ViewportMode>("desktop");
  const [copiedId, setCopiedId] = useState<boolean>(false);

  // 1. Cargar sitios en el montaje inicial
  useEffect(() => {
    let active = true;
    setSitesLoading(true);

    listSites()
      .then((res) => {
        if (!active) return;
        setSites(res.items);
        const editorialSite = res.items.find((s) => s.editorial_habilitado) ?? res.items[0];
        if (editorialSite) {
          setSelectedSiteId(editorialSite.sitio_id);
        }
      })
      .catch(() => {
        if (!active) return;
        setOfflineMode(true);
        setSites(PREVIEW_SITES);
        const editorialSite = PREVIEW_SITES.find((s) => s.editorial_habilitado) ?? PREVIEW_SITES[0];
        if (editorialSite) {
          setSelectedSiteId(editorialSite.sitio_id);
        }
      })
      .finally(() => {
        if (active) setSitesLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const currentSite = useMemo(() => sites.find((s) => s.sitio_id === selectedSiteId), [sites, selectedSiteId]);

  // 2. Cargar publicaciones y categorías cuando cambia el sitio seleccionado
  useEffect(() => {
    if (!selectedSiteId) return;

    let active = true;
    setContentLoading(true);
    setGeneralError(null);
    setNotFoundInUrl(false);

    if (offlineMode) {
      if (currentSite?.editorial_habilitado) {
        setPublications(PREVIEW_PUBLICATIONS);
        setCategories(PREVIEW_CATEGORIES);

        // Detectar ID inicial desde la URL si existe
        const urlParams = new URLSearchParams(window.location.search);
        const urlId = urlParams.get("id");
        if (urlId) {
          const match = PREVIEW_PUBLICATIONS.find((p) => p.publicacion_id === urlId);
          if (match) {
            setSelectedPubId(match.publicacion_id);
          } else {
            setNotFoundInUrl(true);
            setSelectedPubId(PREVIEW_PUBLICATIONS[0]?.publicacion_id ?? "");
          }
        } else {
          setSelectedPubId(PREVIEW_PUBLICATIONS[0]?.publicacion_id ?? "");
        }
      } else {
        setPublications([]);
        setCategories([]);
        setSelectedPubId("");
      }
      setContentLoading(false);
      return;
    }

    Promise.all([
      listPublications(selectedSiteId),
      listCategories(selectedSiteId),
    ])
      .then(([pubRes, catRes]) => {
        if (!active) return;
        setPublications(pubRes.items);
        setCategories(catRes.items);

        // Detectar ID inicial desde URL
        const urlParams = new URLSearchParams(window.location.search);
        const urlId = urlParams.get("id");
        if (urlId) {
          const match = pubRes.items.find((p) => p.publicacion_id === urlId);
          if (match) {
            setSelectedPubId(match.publicacion_id);
          } else {
            setNotFoundInUrl(true);
            setSelectedPubId(pubRes.items[0]?.publicacion_id ?? "");
          }
        } else if (pubRes.items.length > 0) {
          setSelectedPubId(pubRes.items[0].publicacion_id);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setOfflineMode(true);
        if (currentSite?.editorial_habilitado) {
          setPublications(PREVIEW_PUBLICATIONS);
          setCategories(PREVIEW_CATEGORIES);
          setSelectedPubId(PREVIEW_PUBLICATIONS[0]?.publicacion_id ?? "");
        }
        if (err instanceof ApiError && err.status === 401) {
          setGeneralError("Tu sesión ha expirado o no estás autenticado.");
        }
      })
      .finally(() => {
        if (active) setContentLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedSiteId, offlineMode, currentSite?.editorial_habilitado]);

  // Publicación actualmente seleccionada
  const selectedPublication = useMemo(
    () => publications.find((p) => p.publicacion_id === selectedPubId) ?? null,
    [publications, selectedPubId],
  );

  // Categoría de la publicación seleccionada
  const selectedCategory = useMemo(
    () => categories.find((c) => c.categoria_id === selectedPublication?.categoria_id),
    [categories, selectedPublication?.categoria_id],
  );

  // 3. Generar / solicitar la previsualización al cambiar la publicación seleccionada
  const loadPreviewHtml = (pub: Publicacion) => {
    setPreviewLoading(true);
    setPreviewError(null);

    if (offlineMode) {
      const html = renderLocalPreviewHtml(pub, PREVIEW_STANDARD_TEMPLATE);
      setPreviewHtml(html);
      setIsLocalFallback(true);
      setPreviewLoading(false);
      return;
    }

    fetchPublicationPreviewHtml(pub.publicacion_id)
      .then((html) => {
        setPreviewHtml(html);
        setIsLocalFallback(false);
        setPreviewLoading(false);
      })
      .catch((err: unknown) => {
        // En caso de fallo de red o backend en reposo, renderizar plantilla local
        if (err instanceof ApiError) {
          if (err.status === 401) {
            setPreviewError("Sesión expirada. Inicia sesión nuevamente para previsualizar.");
            setPreviewLoading(false);
            return;
          }
          if (err.status === 403) {
            setPreviewError("No tienes permisos suficientes para previsualizar este contenido.");
            setPreviewLoading(false);
            return;
          }
          if (err.status === 404) {
            setPreviewError("La publicación o borrador solicitado no existe en la base de datos.");
            setPreviewLoading(false);
            return;
          }
        }
        // Fallback local seguro (marcado explícitamente como contingencia simulada)
        setPreviewHtml(renderLocalPreviewHtml(pub, PREVIEW_STANDARD_TEMPLATE));
        setIsLocalFallback(true);
        setPreviewLoading(false);
      });
  };

  useEffect(() => {
    if (!selectedPublication) {
      setPreviewHtml("");
      return;
    }
    loadPreviewHtml(selectedPublication);
  }, [selectedPublication, offlineMode]);

  // Manejar cambio de selección y sincronizar URL query param
  const handleSelectPublication = (pubId: string) => {
    setSelectedPubId(pubId);
    setNotFoundInUrl(false);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("id", pubId);
        window.history.replaceState({}, "", url.toString());
      } catch {
        // Soporte para entornos de prueba o sandboxes con políticas de historial restringidas
      }
    }
  };

  const isTestPublication = (pub: Publicacion) =>
    (pub.slug && (pub.slug.startsWith("staging-") || pub.slug.startsWith("e2e-"))) ||
    (pub.titulo && (pub.titulo.toLowerCase().includes("staging") || pub.titulo.toLowerCase().includes("e2e")));

  const testCount = useMemo(() => publications.filter(isTestPublication).length, [publications]);

  // Filtrado de publicaciones para el selector
  const filteredPublications = useMemo(() => {
    return publications.filter((pub) => {
      // Ocultar pruebas técnicas a menos que se activen explícitamente
      if (!showTechnicalTests && isTestPublication(pub)) {
        return false;
      }
      // Filtro por tab
      if (activeTab !== "TODOS" && pub.estado !== activeTab) {
        return false;
      }
      // Filtro por búsqueda
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = (pub.titulo ?? "").toLowerCase().includes(q);
        const matchSlug = (pub.slug ?? "").toLowerCase().includes(q);
        return matchTitle || matchSlug;
      }
      return true;
    });
  }, [publications, activeTab, searchQuery, showTechnicalTests]);

  // Si la publicación seleccionada actual quedó excluida por el filtro, seleccionar la primera visible
  useEffect(() => {
    if (filteredPublications.length > 0) {
      const isCurrentVisible = filteredPublications.some((p) => p.publicacion_id === selectedPubId);
      if (!isCurrentVisible) {
        setSelectedPubId(filteredPublications[0].publicacion_id);
      }
    }
  }, [filteredPublications, selectedPubId]);

  // Conteo de publicaciones por estado
  const counts = useMemo(() => {
    const list = showTechnicalTests ? publications : publications.filter((p) => !isTestPublication(p));
    return {
      TODOS: list.length,
      BORRADOR: list.filter((p) => p.estado === "BORRADOR").length,
      PUBLICADA: list.filter((p) => p.estado === "PUBLICADA").length,
      ARCHIVADA: list.filter((p) => p.estado === "ARCHIVADA").length,
    };
  }, [publications, showTechnicalTests]);

  const handleCopyId = () => {
    if (!selectedPublication) return;
    navigator.clipboard?.writeText(selectedPublication.publicacion_id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const getEditorUrl = (pub: Publicacion) => {
    if (pub.estado === "BORRADOR") {
      return `/panel/borradores/?id=${pub.publicacion_id}`;
    }
    if (pub.estado === "ARCHIVADA") {
      return `/panel/publicaciones/?id=${pub.publicacion_id}&action=view`;
    }
    return `/panel/publicaciones/?id=${pub.publicacion_id}`;
  };

  const getEditorLabel = (pub: Publicacion) => {
    if (pub.estado === "BORRADOR") return "Editar en Borradores";
    if (pub.estado === "ARCHIVADA") return "Consultar en Publicaciones";
    return "Editar en Publicaciones";
  };

  return (
    <div className="previsualizacion-manager">
      {/* 1. Banner de demostración local / reposo */}
      {offlineMode && (
        <div
          role="status"
          style={{
            background: "#EFF6FF",
            border: "1px solid #BFDBFE",
            borderRadius: "var(--radius-control)",
            padding: "0.85rem 1.25rem",
            marginBottom: "1.25rem",
            color: "#1E40AF",
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
            fontSize: "0.875rem",
          }}
        >
          <span style={{ fontSize: "1.1rem" }} aria-hidden="true">
            ℹ️
          </span>
          <div>
            <strong>Modo de demostración local activo.</strong> La instancia backend en AWS EC2 se encuentra en reposo.
            Se muestra la previsualización editorial con datos simulados y tokens de la Plantilla Estándar sin alterar
            producción.
          </div>
        </div>
      )}

      {/* 2. Banner de publicación no encontrada en URL */}
      {notFoundInUrl && (
        <div
          role="alert"
          style={{
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            borderRadius: "var(--radius-control)",
            padding: "0.75rem 1rem",
            marginBottom: "1rem",
            color: "#991B1B",
            fontSize: "0.85rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>El identificador especificado en la URL no existe o fue eliminado. Mostrando primer artículo disponible.</span>
          <button
            type="button"
            className="btn btn--subtle btn--sm"
            onClick={() => setNotFoundInUrl(false)}
          >
            Entendido
          </button>
        </div>
      )}

      {/* 2.1. Banner de error de autenticación o general */}
      {generalError && (
        <div
          role="alert"
          style={{
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            borderRadius: "var(--radius-control)",
            padding: "0.75rem 1rem",
            marginBottom: "1rem",
            color: "#991B1B",
            fontSize: "0.85rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{generalError}</span>
          <button
            type="button"
            className="btn btn--subtle btn--sm"
            onClick={() => setGeneralError(null)}
          >
            Cerrar
          </button>
        </div>
      )}

      {/* 3. Selector de Sitio y Notificación de Landing */}
      <div className="card-surface" style={{ padding: "1.25rem", marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", fontWeight: 700 }}>
              Sitio Seleccionado
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: "0.25rem" }}>
              <select
                id="site-selector"
                value={selectedSiteId}
                onChange={(e) => setSelectedSiteId(e.target.value)}
                disabled={sitesLoading}
                className="pub-select"
                style={{ fontWeight: 600, minWidth: "220px" }}
              >
                {sites.map((site) => (
                  <option key={site.sitio_id} value={site.sitio_id}>
                    {site.nombre} ({site.editorial_habilitado ? "Editorial Activo" : "Estático - Editorial Deshabilitado"})
                  </option>
                ))}
              </select>

              {currentSite && (
                <span
                  style={{
                    padding: "0.2rem 0.6rem",
                    borderRadius: "999px",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    background: currentSite.editorial_habilitado ? "#DEF7EC" : "#F3F4F6",
                    color: currentSite.editorial_habilitado ? "#03543F" : "#6B7280",
                  }}
                >
                  {currentSite.editorial_habilitado ? "● BlogDev Activo" : "○ Edición Deshabilitada"}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.825rem", color: "var(--text-secondary)" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
              <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#4A234C" }} />
              Diseño: <strong>BlogDev</strong>
            </span>
            <span>•</span>
            <span>Vista: <strong>Fiel a producción</strong></span>
          </div>
        </div>

        {/* Notificación si el sitio no tiene editorial habilitado */}
        {currentSite && !currentSite.editorial_habilitado && (
          <div
            style={{
              marginTop: "1rem",
              padding: "0.75rem 1rem",
              background: "#F9FAFB",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-control)",
              fontSize: "0.85rem",
              color: "var(--text-muted)",
            }}
          >
            <strong>{currentSite.nombre}</strong> es un sitio estático cuya gestión editorial está deshabilitada en API 1.
            Para previsualizar publicaciones y borradores, selecciona el sitio <strong>BlogDev</strong>.
          </div>
        )}
      </div>

      {/* Si el sitio no tiene editorial, detenemos el renderizado del selector de artículos */}
      {currentSite?.editorial_habilitado && (
        <div className="preview-grid" style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: "1.25rem", alignItems: "start" }}>
          {/* PANEL IZQUIERDO: Selector y Búsqueda de Artículos */}
          <div className="card-surface" style={{ padding: "1.25rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
              <h2 style={{ fontSize: "1rem", fontWeight: 700, margin: 0, color: "var(--text-primary)" }}>
                Contenido Editorial
              </h2>
              <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                {filteredPublications.length} de {publications.length}
              </span>
            </div>

            {/* Pestañas de Filtrado por Estado */}
            <div
              role="tablist"
              aria-label="Filtro por estado editorial"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, 1fr)",
                gap: "0.35rem",
                marginBottom: "0.75rem",
                background: "var(--bg-secondary)",
                padding: "0.25rem",
                borderRadius: "var(--radius-control)",
              }}
            >
              {(["TODOS", "BORRADOR", "PUBLICADA", "ARCHIVADA"] as FilterTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  onClick={() => setActiveTab(tab)}
                  style={{
                    padding: "0.35rem 0.5rem",
                    border: 0,
                    borderRadius: "4px",
                    fontSize: "0.75rem",
                    fontWeight: activeTab === tab ? 700 : 500,
                    background: activeTab === tab ? "var(--bg-surface)" : "transparent",
                    color: activeTab === tab ? "var(--brand)" : "var(--text-secondary)",
                    cursor: "pointer",
                    boxShadow: activeTab === tab ? "0 1px 2px rgba(0,0,0,0.05)" : "none",
                    textAlign: "center",
                  }}
                >
                  {tab === "TODOS"
                    ? `Todos (${counts.TODOS})`
                    : tab === "BORRADOR"
                    ? `Borradores (${counts.BORRADOR})`
                    : tab === "PUBLICADA"
                    ? `Publicadas (${counts.PUBLICADA})`
                    : `Archivadas (${counts.ARCHIVADA})`}
                </button>
              ))}
            </div>

            {/* Campo de Búsqueda */}
            <div style={{ position: "relative", marginBottom: "0.6rem" }}>
              <input
                type="search"
                placeholder="Buscar artículo..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pub-search-input"
                style={{ width: "100%", fontSize: "0.825rem", padding: "0.45rem 0.65rem" }}
              />
            </div>

            {testCount > 0 && (
              <div style={{ marginBottom: "0.75rem", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.4rem", color: "var(--text-muted)" }}>
                <input
                  type="checkbox"
                  id="toggle-prev-test"
                  checked={showTechnicalTests}
                  onChange={(e) => setShowTechnicalTests(e.target.checked)}
                  style={{ accentColor: "var(--brand)", cursor: "pointer" }}
                />
                <label htmlFor="toggle-prev-test" style={{ cursor: "pointer" }}>
                  Mostrar pruebas técnicas ({testCount})
                </label>
              </div>
            )}

            {/* Lista de Selección */}
            <div
              style={{
                maxHeight: "480px",
                overflowY: "auto",
                border: "1px solid var(--border-subtle)",
                borderRadius: "var(--radius-control)",
              }}
            >
              {contentLoading ? (
                <div style={{ padding: "2rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
                  <div className="pub-spinner" style={{ margin: "0 auto 0.5rem" }} />
                  <p style={{ fontSize: "0.8rem", margin: 0 }}>Cargando catálogo...</p>
                </div>
              ) : filteredPublications.length === 0 ? (
                <div style={{ padding: "2rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
                  <p style={{ fontSize: "0.85rem", margin: "0 0 0.5rem" }}>No se encontraron contenidos.</p>
                  <small style={{ fontSize: "0.75rem" }}>Prueba modificando la búsqueda o pestaña.</small>
                </div>
              ) : (
                filteredPublications.map((pub) => {
                  const isSelected = pub.publicacion_id === selectedPubId;
                  const estadoBadgeColor =
                    pub.estado === "PUBLICADA"
                      ? { bg: "#DEF7EC", text: "#03543F" }
                      : pub.estado === "BORRADOR"
                      ? { bg: "#FEF3C7", text: "#92400E" }
                      : { bg: "#F3F4F6", text: "#374151" };

                  return (
                    <button
                      key={pub.publicacion_id}
                      type="button"
                      onClick={() => handleSelectPublication(pub.publicacion_id)}
                      style={{
                        display: "block",
                        width: "100%",
                        padding: "0.75rem 0.85rem",
                        textAlign: "left",
                        background: isSelected ? "var(--bg-brand-subtle)" : "var(--bg-surface)",
                        border: 0,
                        borderBottom: "1px solid var(--border-subtle)",
                        borderLeft: isSelected ? "3px solid var(--brand)" : "3px solid transparent",
                        cursor: "pointer",
                        transition: "background 0.15s ease",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.25rem" }}>
                        <span
                          style={{
                            padding: "0.15rem 0.45rem",
                            borderRadius: "4px",
                            fontSize: "0.675rem",
                            fontWeight: 700,
                            background: estadoBadgeColor.bg,
                            color: estadoBadgeColor.text,
                          }}
                        >
                          {pub.estado}
                        </span>
                        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>
                          v{pub.revision_publicacion}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: "0.85rem",
                          fontWeight: isSelected ? 700 : 500,
                          color: isSelected ? "var(--brand)" : "var(--text-primary)",
                          lineHeight: 1.3,
                          marginBottom: "0.25rem",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {pub.titulo || "Sin título"}
                      </div>
                      <div style={{ fontSize: "0.725rem", color: "var(--text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        /{pub.slug || "sin-slug"}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* PANEL DERECHO: Metadata Editorial + Previsualizador Sandboxed */}
          <div className="preview-main-column" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {selectedPublication ? (
              <>
                {/* Tarjeta de Metadatos del Contenido Seleccionado */}
                <div className="card-surface" style={{ padding: "1.25rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
                    <div style={{ flex: 1, minWidth: "280px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.4rem", flexWrap: "wrap" }}>
                        <span
                          style={{
                            padding: "0.2rem 0.6rem",
                            borderRadius: "999px",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            background:
                              selectedPublication.estado === "PUBLICADA"
                                ? "#DEF7EC"
                                : selectedPublication.estado === "BORRADOR"
                                ? "#FEF3C7"
                                : "#F3F4F6",
                            color:
                              selectedPublication.estado === "PUBLICADA"
                                ? "#03543F"
                                : selectedPublication.estado === "BORRADOR"
                                ? "#92400E"
                                : "#374151",
                          }}
                        >
                          {selectedPublication.estado}
                        </span>

                        <span style={{ fontSize: "0.75rem", background: "var(--bg-secondary)", padding: "0.2rem 0.5rem", borderRadius: "4px", color: "var(--text-secondary)", fontWeight: 600 }}>
                          Revisión: v{selectedPublication.revision_publicacion}
                        </span>

                        {selectedCategory && (
                          <span style={{ fontSize: "0.75rem", background: "var(--bg-secondary)", padding: "0.2rem 0.5rem", borderRadius: "4px", color: "var(--text-secondary)" }}>
                            📁 {selectedCategory.nombre}
                          </span>
                        )}

                        {(isLocalFallback || offlineMode) && (
                          <span
                            role="status"
                            data-testid="local-fallback-badge"
                            style={{
                              fontSize: "0.75rem",
                              background: "#FEF3C7",
                              color: "#92400E",
                              padding: "0.2rem 0.55rem",
                              borderRadius: "4px",
                              border: "1px solid #FCD34D",
                              fontWeight: 700,
                            }}
                          >
                            ⚠️ Previsualización simulada localmente
                          </span>
                        )}
                      </div>

                      <h1
                        style={{
                          fontFamily: "var(--font-serif)",
                          fontSize: "1.65rem",
                          margin: "0 0 0.5rem",
                          color: "var(--text-primary)",
                          lineHeight: 1.25,
                        }}
                      >
                        {selectedPublication.titulo || "Sin título"}
                      </h1>

                      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", fontSize: "0.775rem", color: "var(--text-muted)", flexWrap: "wrap" }}>
                        <span>
                          Ruta pública: <code>/{selectedPublication.slug || "sin-slug"}</code>
                        </span>
                        <span>•</span>
                        <span>
                          Actualizado: {formatDate(selectedPublication.actualizada_en || selectedPublication.creada_en)}
                        </span>
                        <span>•</span>
                        <button
                          type="button"
                          onClick={handleCopyId}
                          className="btn btn--subtle btn--sm"
                          style={{ padding: "0.15rem 0.4rem", fontSize: "0.7rem", height: "auto" }}
                          title="Copiar UUID"
                        >
                          {copiedId ? "UUID Copiado ✓" : `ID: ${selectedPublication.publicacion_id.substring(0, 8)}... 📋`}
                        </button>
                      </div>
                    </div>

                    {/* Botones de acción: Regresar al editor y refrescar */}
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                      <a
                        href={getEditorUrl(selectedPublication)}
                        className="btn btn--primary"
                        style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
                      >
                        <span>✏️</span>
                        <span>{getEditorLabel(selectedPublication)}</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => loadPreviewHtml(selectedPublication)}
                        disabled={previewLoading}
                        className="btn btn--outline"
                        title="Recargar previsualización desde API 1"
                      >
                        {previewLoading ? "Recargando..." : "↻ Recargar"}
                      </button>
                    </div>
                  </div>

                  {/* Aviso informativo de versión guardada */}
                  <div
                    style={{
                      marginTop: "1rem",
                      padding: "0.6rem 0.85rem",
                      background: "var(--bg-secondary)",
                      borderRadius: "var(--radius-control)",
                      fontSize: "0.775rem",
                      color: "var(--text-secondary)",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                    }}
                  >
                    <span>🔒</span>
                    <span>
                      <strong>Versión guardada:</strong> La previsualización refleja el estado persistido en el backend.
                      Los borradores con cambios sin guardar deben guardarse previamente en el editor.
                    </span>
                  </div>
                </div>

                {/* Barra de Controles de Pantalla (Viewport) */}
                <div
                  className="card-surface"
                  style={{
                    padding: "0.75rem 1.25rem",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: "0.75rem",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-secondary)" }}>
                      Dispositivo:
                    </span>
                    <div className="viewport-toggle" role="group" aria-label="Cambiar tamaño de pantalla">
                      <button
                        type="button"
                        className={`viewport-btn ${viewport === "desktop" ? "viewport-btn--active" : ""}`}
                        onClick={() => setViewport("desktop")}
                      >
                        🖥️ Escritorio (100%)
                      </button>
                      <button
                        type="button"
                        className={`viewport-btn ${viewport === "tablet" ? "viewport-btn--active" : ""}`}
                        onClick={() => setViewport("tablet")}
                      >
                        📱 Tableta (768px)
                      </button>
                      <button
                        type="button"
                        className={`viewport-btn ${viewport === "mobile" ? "viewport-btn--active" : ""}`}
                        onClick={() => setViewport("mobile")}
                      >
                        📱 Móvil (390px)
                      </button>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    <span>Ancho simulado: <strong>{viewport === "desktop" ? "100%" : viewport === "tablet" ? "768 px" : "390 px"}</strong></span>
                    <span>•</span>
                    <span style={{ color: "var(--brand)", fontWeight: 600 }}>● Vista previa en vivo</span>
                  </div>
                </div>

                {/* Marco de Simulación Browser / Canvas */}
                <div
                  className="preview-browser-frame"
                  style={{
                    background: "#EBE9ED",
                    border: "1px solid var(--border)",
                    borderRadius: "var(--radius-control)",
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                    minHeight: "560px",
                  }}
                >
                  {/* Barra de dirección simulada */}
                  <div
                    style={{
                      background: "#F4F3F6",
                      borderBottom: "1px solid var(--border)",
                      padding: "0.5rem 1rem",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.75rem",
                    }}
                  >
                    <div style={{ display: "flex", gap: "6px" }} aria-hidden="true">
                      <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#FF5F56", display: "inline-block" }} />
                      <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#FFBD2E", display: "inline-block" }} />
                      <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: "#27C93F", display: "inline-block" }} />
                    </div>

                    <div
                      style={{
                        flex: 1,
                        background: "#FFFFFF",
                        border: "1px solid var(--border-subtle)",
                        borderRadius: "4px",
                        padding: "0.25rem 0.65rem",
                        fontSize: "0.75rem",
                        fontFamily: "monospace",
                        color: "var(--text-secondary)",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.4rem",
                      }}
                    >
                      <span style={{ color: "var(--status-success)" }}>🔒</span>
                      <span>preview://blogdev/{selectedPublication.slug || "sin-slug"}</span>
                    </div>

                    <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600 }}>
                      Plantilla BlogDev
                    </span>
                  </div>

                  {/* Cuerpo de renderizado con iframe */}
                  <div
                    style={{
                      flex: 1,
                      padding: viewport === "desktop" ? "1.5rem" : "1.5rem 0.5rem",
                      display: "flex",
                      justifyContent: "center",
                      alignItems: "stretch",
                      background: "#F8F7F9",
                    }}
                  >
                    {previewLoading ? (
                      <div style={{ padding: "4rem 2rem", textAlign: "center", color: "var(--text-muted)", margin: "auto" }}>
                        <div className="pub-spinner" style={{ margin: "0 auto 0.75rem" }} />
                        <p style={{ fontSize: "0.9rem" }}>Generando render de previsualización...</p>
                      </div>
                    ) : previewError ? (
                      <div
                        style={{
                          margin: "auto",
                          padding: "2rem",
                          background: "#FEF2F2",
                          border: "1px solid #FECACA",
                          borderRadius: "var(--radius-control)",
                          maxWidth: "420px",
                          textAlign: "center",
                          color: "#991B1B",
                        }}
                      >
                        <p style={{ fontWeight: 600, margin: "0 0 0.5rem" }}>Error de Previsualización</p>
                        <p style={{ fontSize: "0.85rem", margin: "0 0 1rem" }}>{previewError}</p>
                        <button
                          type="button"
                          className="btn btn--outline"
                          onClick={() => loadPreviewHtml(selectedPublication)}
                        >
                          Reintentar carga
                        </button>
                      </div>
                    ) : (
                      <div
                        className={`preview-frame-container preview-frame-container--${viewport}`}
                        style={{
                          width: "100%",
                          maxWidth: viewport === "desktop" ? "100%" : viewport === "tablet" ? "768px" : "390px",
                          height: "640px",
                          transition: "max-width 0.25s ease",
                          boxShadow: "0 4px 16px rgba(0,0,0,0.06)",
                          borderRadius: "var(--radius-control)",
                          overflow: "hidden",
                          background: "#FFFFFF",
                        }}
                      >
                        <iframe
                          className="pub-preview-iframe"
                          srcDoc={previewHtml}
                          title={`Previsualización de ${selectedPublication.titulo}`}
                          sandbox="allow-same-origin"
                          style={{
                            width: "100%",
                            height: "100%",
                            border: 0,
                            display: "block",
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="card-surface" style={{ padding: "3rem 2rem", textAlign: "center", color: "var(--text-muted)" }}>
                <p style={{ fontSize: "1rem", fontWeight: 600, color: "var(--text-primary)", margin: "0 0 0.5rem" }}>
                  Sin publicación seleccionada
                </p>
                <p style={{ fontSize: "0.85rem", margin: 0 }}>
                  Selecciona una publicación o borrador del catálogo lateral para visualizar su renderizado oficial.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Estilos locales de soporte */}
      <style>{`
        .previsualizacion-manager {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }
        @media (max-width: 900px) {
          .preview-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
