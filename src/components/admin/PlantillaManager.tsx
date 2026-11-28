import { useEffect, useMemo, useState, type SyntheticEvent } from "react";
import {
  ApiError,
  getStandardTemplate,
  listPublications,
  listSites,
  updateStandardTemplate,
  type Plantilla,
  type PlantillaEstructura,
  type Publicacion,
  type Sitio,
} from "../../lib/api1";
import {
  PREVIEW_PUBLICATIONS,
  PREVIEW_SITES,
  PREVIEW_STANDARD_TEMPLATE,
} from "./editorial/editorial-shared";
import "./editorial/editorial.css";

const COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

const PRESET_COLORS = [
  { name: "Púrpura BlogDev", hex: "#4A234C" },
  { name: "Rosa Acento", hex: "#A86F7A" },
  { name: "Azul Medianoche", hex: "#1E3A8A" },
  { name: "Verde Salvia", hex: "#2D5A47" },
  { name: "Grafito Editorial", hex: "#262626" },
];

export function PlantillaManager() {
  const [template, setTemplate] = useState<Plantilla | null>(null);
  const [sites, setSites] = useState<Sitio[]>([]);
  const [publications, setPublications] = useState<Publicacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [offlineMode, setOfflineMode] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isConflict, setIsConflict] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [affectedSiteRevisions, setAffectedSiteRevisions] = useState<number[]>([]);

  // Formulario editable
  const [colorPrincipal, setColorPrincipal] = useState<string>("#4A234C");
  const [anchoContenidoPx, setAnchoContenidoPx] = useState<number>(760);
  const [isSaving, setIsSaving] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  // 1. Cargar datos iniciales
  const loadData = async () => {
    setLoading(true);
    setGeneralError(null);
    setIsConflict(false);

    try {
      const [tplRes, sitesRes] = await Promise.all([
        getStandardTemplate(),
        listSites(),
      ]);
      setTemplate(tplRes);
      setSites(sitesRes.items);
      setColorPrincipal(tplRes.estructura.tema.color_principal);
      setAnchoContenidoPx(tplRes.estructura.tema.ancho_contenido_px);

      // Cargar publicaciones de BlogDev para conteo
      const blogdev = sitesRes.items.find((s) => s.editorial_habilitado) ?? sitesRes.items[0];
      if (blogdev) {
        const pubRes = await listPublications(blogdev.sitio_id);
        setPublications(pubRes.items);
      }
    } catch (err: unknown) {
      setOfflineMode(true);
      setTemplate(PREVIEW_STANDARD_TEMPLATE);
      setSites(PREVIEW_SITES);
      setPublications(PREVIEW_PUBLICATIONS);
      setColorPrincipal(PREVIEW_STANDARD_TEMPLATE.estructura.tema.color_principal);
      setAnchoContenidoPx(PREVIEW_STANDARD_TEMPLATE.estructura.tema.ancho_contenido_px);
      if (err instanceof ApiError && err.code !== "CONEXION_NO_DISPONIBLE") {
        setGeneralError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Detección de cambios no guardados
  const isDirty = useMemo(() => {
    if (!template) return false;
    const origTheme = template.estructura.tema;
    return (
      colorPrincipal.toLowerCase() !== origTheme.color_principal.toLowerCase() ||
      anchoContenidoPx !== origTheme.ancho_contenido_px
    );
  }, [template, colorPrincipal, anchoContenidoPx]);

  // Validaciones
  const colorValid = COLOR_REGEX.test(colorPrincipal.trim());
  const anchoValid =
    Number.isInteger(anchoContenidoPx) && anchoContenidoPx >= 600 && anchoContenidoPx <= 1000;
  const formValid = colorValid && anchoValid;

  // Manejo de reinicio de valores
  const handleReset = () => {
    if (!template) return;
    setColorPrincipal(template.estructura.tema.color_principal);
    setAnchoContenidoPx(template.estructura.tema.ancho_contenido_px);
    setShowDiscardConfirm(false);
  };

  const handleCopyId = () => {
    if (!template) return;
    navigator.clipboard?.writeText(template.plantilla_id).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  // Guardado de configuración en API 1
  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (!template || !formValid || isSaving) return;

    setGeneralError(null);
    setIsConflict(false);
    setActionSuccess(null);
    setIsSaving(true);

    const cleanColor = colorPrincipal.trim();
    const cleanWidth = Number(anchoContenidoPx);

    const updatedStructure: PlantillaEstructura = {
      secciones: ["titulo", "contenido"],
      tema: {
        color_principal: cleanColor,
        ancho_contenido_px: cleanWidth,
      },
    };

    try {
      if (offlineMode) {
        // Simulación en memoria para desarrollo local
        const nextRev = template.revision_plantilla + 1;
        const updatedMock: Plantilla = {
          ...template,
          estructura: updatedStructure,
          revision_plantilla: nextRev,
        };
        setTemplate(updatedMock);
        setAffectedSiteRevisions([15]);
        setActionSuccess(
          `Plantilla Estándar actualizada exitosamente a la revisión v${nextRev}. Se generaron nuevas revisiones para BlogDev. Recuerda que para impactar en producción debes ejecutar una compilación y despliegue.`
        );
        return;
      }

      const res = await updateStandardTemplate({
        revision_esperada: template.revision_plantilla,
        estructura: updatedStructure,
      });

      setTemplate(res.plantilla);
      setAffectedSiteRevisions(res.revisiones_sitio_afectadas.map((r) => r.revision_sitio));
      setActionSuccess(
        `Plantilla Estándar actualizada exitosamente a la revisión v${res.plantilla.revision_plantilla}. Se generaron nuevas revisiones de sitio. Para aplicar los cambios a la URL pública, realiza la compilación SSG en el módulo de Despliegue.`
      );
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === "REVISION_OBSOLETA") {
          setIsConflict(true);
          setGeneralError(
            "Conflicto de concurrencia: la plantilla fue modificada por otro usuario o proceso. Recarga los datos antes de continuar."
          );
        } else if (err.code === "DESPLIEGUE_EN_CURSO") {
          setGeneralError(
            "No se puede modificar la plantilla mientras existe un despliegue en curso en uno de los sitios vinculados."
          );
        } else if (err.code === "VALIDACION_INVALIDA") {
          setGeneralError(
            "Los valores ingresados no son válidos (el color debe ser hexadecimal #RRGGBB y el ancho entre 600 y 1000 px)."
          );
        } else {
          setGeneralError(err.message);
        }
      } else {
        setGeneralError("Ocurrió un error inesperado al guardar la plantilla.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="pub-module">
        <div
          className="dashboard-card"
          style={{ textAlign: "center", padding: "3.5rem 1rem", color: "var(--text-muted)" }}
        >
          Cargando configuración de la plantilla Estándar desde API 1...
        </div>
      </div>
    );
  }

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
            encuentra en reposo. Se muestra la configuración de la plantilla Estándar en modo
            demostración sin alterar la base de datos de producción.
          </div>
        </div>
      )}

      {/* Banner de éxito */}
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
            <div>
              <span>{actionSuccess}</span>
              {affectedSiteRevisions.length > 0 && (
                <div style={{ fontSize: "0.775rem", marginTop: "0.2rem", opacity: 0.9 }}>
                  Revisiones de sitio generadas: {affectedSiteRevisions.map((r) => `Rev. ${r}`).join(", ")}
                </div>
              )}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <a
              href="/panel/despliegue/"
              className="btn btn--secondary"
              style={{ fontSize: "0.75rem", padding: "0.25rem 0.6rem" }}
            >
              Ir a Despliegue →
            </a>
            <button
              type="button"
              className="pub-banner__close"
              onClick={() => setActionSuccess(null)}
              aria-label="Cerrar notificación"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Banner de error general / conflicto */}
      {generalError && (
        <div
          className={`pub-banner ${isConflict ? "pub-form-alert--conflict" : "pub-banner--error"}`}
          role="alert"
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
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{generalError}</span>
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {isConflict && (
              <button
                type="button"
                className="btn btn--secondary"
                style={{ fontSize: "0.75rem", padding: "0.25rem 0.6rem" }}
                onClick={loadData}
              >
                Recargar datos
              </button>
            )}
            <button
              type="button"
              className="pub-banner__close"
              onClick={() => setGeneralError(null)}
              aria-label="Cerrar alerta"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Header Card: Identificación de la Plantilla Única */}
      <section className="dashboard-card pub-header-card">
        <div className="pub-header-card__top">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
              <span className="pub-selector-label">Diseño Editorial y Layouts</span>
              <span
                className="pub-status-pill pub-status-pill--publicada"
                style={{ fontSize: "0.72rem" }}
              >
                <span className="status-dot" aria-hidden="true" />
                <span>Plantilla Única del Sistema</span>
              </span>
            </div>
            <h2
              style={{
                fontFamily: "var(--font-serif)",
                fontSize: "1.75rem",
                margin: "0.35rem 0 0.15rem",
                color: "var(--text-primary)",
              }}
            >
              Plantilla {template?.nombre ?? "Estándar"}
            </h2>
            <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--text-secondary)" }}>
              Personalización visual del diseño y dimensiones de lectura para tu blog.
              Los cambios se aplican automáticamente a todas las publicaciones.
            </p>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <span className="pub-rev-badge" title="Revisión actual de la plantilla">
              v{template?.revision_plantilla ?? 1}
            </span>
            <span
              className="pub-cat-tag"
              style={{ fontWeight: 600, color: "var(--brand)", background: "var(--bg-brand-subtle)" }}
            >
              {publications.length} publicaciones vinculadas
            </span>
          </div>
        </div>
      </section>

      {/* Layout de Dos Columnas: Formulario a la izquierda, Vista Previa Interactiva a la derecha */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(22rem, 1fr))",
          gap: "1.5rem",
          alignItems: "start",
        }}
      >
        {/* COLUMNA 1: Formulario de Configuración Administrable */}
        <section
          className="dashboard-card"
          style={{ padding: "1.75rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}
        >
          <header style={{ borderBottom: "1px solid var(--border)", paddingBottom: "1rem" }}>
            <h3
              style={{
                margin: "0 0 0.25rem",
                fontSize: "1.05rem",
                fontWeight: 700,
                color: "var(--text-primary)",
              }}
            >
              Parámetros de Estilo y Maquetación
            </h3>
            <p style={{ margin: 0, fontSize: "0.825rem", color: "var(--text-secondary)" }}>
              Ajusta los colores y el ancho de lectura para una experiencia visual óptima.
            </p>
          </header>

          {/* Ficha de Metadatos Avanzados */}
          <details
            style={{
              background: "var(--bg-secondary)",
              padding: "0.75rem 1rem",
              borderRadius: "var(--radius-control)",
              border: "1px solid var(--border)",
              fontSize: "0.825rem",
              cursor: "pointer",
            }}
          >
            <summary style={{ fontWeight: 600, color: "var(--text-muted)", marginBottom: "0.5rem" }}>
              Detalles avanzados de la plantilla
            </summary>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", marginTop: "0.5rem", cursor: "default" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "var(--text-muted)" }}>Nombre de Plantilla:</span>
                <strong style={{ color: "var(--text-primary)" }}>
                  {template?.nombre ?? "Estándar"}{" "}
                  <small style={{ fontWeight: 400, color: "var(--text-muted)" }}>(Fija)</small>
                </strong>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "var(--text-muted)" }}>Identificador (UUID):</span>
                <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <code style={{ fontSize: "0.75rem" }}>{template?.plantilla_id ?? "—"}</code>
                  <button
                    type="button"
                    onClick={handleCopyId}
                    style={{
                      background: "none",
                      border: 0,
                      cursor: "pointer",
                      padding: 0,
                      fontSize: "0.75rem",
                      color: copiedId ? "var(--status-success)" : "var(--brand)",
                      fontWeight: 600,
                    }}
                    title="Copiar UUID"
                  >
                    {copiedId ? "✓" : "Copiar"}
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "var(--text-muted)" }}>Estructura de Secciones:</span>
                <span style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                  [titulo, contenido] <small style={{ fontWeight: 400, color: "var(--text-muted)" }}>(Estándar fija)</small>
                </span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "var(--text-muted)" }}>Sitio Editorial Consumidor:</span>
                <span style={{ fontWeight: 600, color: "var(--brand)" }}>
                  {sites.find((s) => s.editorial_habilitado)?.nombre ?? "BlogDev"}
                </span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "var(--text-muted)" }}>Revisión Esperada:</span>
                <span className="pub-rev-badge">v{template?.revision_plantilla ?? 1}</span>
              </div>
            </div>
          </details>

          {/* Formulario de Modificación */}
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            {/* Control: Color Principal */}
            <div className="pub-field-group">
              <label htmlFor="color-principal" style={{ display: "flex", justifyContent: "space-between" }}>
                <span>
                  Color Principal de Acento <span className="req">*</span>
                </span>
                <code style={{ fontSize: "0.8rem", color: colorValid ? "var(--brand)" : "var(--status-error)" }}>
                  {colorPrincipal.toUpperCase()}
                </code>
              </label>

              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <input
                  type="color"
                  id="color-principal-picker"
                  value={colorValid ? colorPrincipal : "#4A234C"}
                  onChange={(e) => setColorPrincipal(e.target.value.toUpperCase())}
                  disabled={isSaving}
                  style={{
                    width: "3rem",
                    height: "2.6rem",
                    padding: "0.15rem",
                    borderRadius: "var(--radius-control)",
                    border: "1px solid var(--border)",
                    cursor: "pointer",
                    background: "var(--bg-surface)",
                  }}
                  aria-label="Selector visual de color"
                />
                <input
                  type="text"
                  id="color-principal"
                  value={colorPrincipal}
                  onChange={(e) => setColorPrincipal(e.target.value.toUpperCase())}
                  placeholder="#4A234C"
                  maxLength={7}
                  disabled={isSaving}
                  style={{ flex: 1, fontFamily: "monospace", textTransform: "uppercase" }}
                  required
                />
              </div>

              {!colorValid && (
                <span className="field-hint" style={{ color: "var(--status-error)" }}>
                  Formato requerido: hexadecimal de 6 dígitos con # (ejemplo: #4A234C).
                </span>
              )}

              {/* Presets de Color */}
              <div style={{ marginTop: "0.35rem" }}>
                <span className="field-hint" style={{ display: "block", marginBottom: "0.35rem" }}>
                  Paletas recomendadas:
                </span>
                <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                  {PRESET_COLORS.map((preset) => (
                    <button
                      key={preset.hex}
                      type="button"
                      onClick={() => setColorPrincipal(preset.hex)}
                      disabled={isSaving}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.35rem",
                        padding: "0.25rem 0.55rem",
                        borderRadius: "4px",
                        border: "1px solid var(--border)",
                        background: colorPrincipal.toUpperCase() === preset.hex ? "var(--bg-brand-subtle)" : "var(--bg-surface)",
                        fontSize: "0.75rem",
                        color: "var(--text-primary)",
                        cursor: "pointer",
                        fontWeight: colorPrincipal.toUpperCase() === preset.hex ? 700 : 500,
                      }}
                    >
                      <span
                        style={{
                          width: "10px",
                          height: "10px",
                          borderRadius: "50%",
                          background: preset.hex,
                          border: "1px solid rgba(0,0,0,0.1)",
                        }}
                        aria-hidden="true"
                      />
                      <span>{preset.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Control: Ancho Máximo de Contenido */}
            <div className="pub-field-group">
              <label htmlFor="ancho-contenido" style={{ display: "flex", justifyContent: "space-between" }}>
                <span>
                  Ancho Máximo de Contenido <span className="req">*</span>
                </span>
                <strong style={{ fontSize: "0.85rem", color: anchoValid ? "var(--text-primary)" : "var(--status-error)" }}>
                  {anchoContenidoPx} px
                </strong>
              </label>

              <div style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                <input
                  type="range"
                  id="ancho-contenido-range"
                  min={600}
                  max={1000}
                  step={10}
                  value={anchoContenidoPx}
                  onChange={(e) => setAnchoContenidoPx(Number(e.target.value))}
                  disabled={isSaving}
                  style={{ flex: 1, accentColor: colorValid ? colorPrincipal : "var(--brand)" }}
                  aria-label="Deslizador de ancho en píxeles"
                />
                <input
                  type="number"
                  id="ancho-contenido"
                  min={600}
                  max={1000}
                  step={10}
                  value={anchoContenidoPx}
                  onChange={(e) => setAnchoContenidoPx(Number(e.target.value))}
                  disabled={isSaving}
                  style={{ width: "5.5rem", textAlign: "right" }}
                  required
                />
              </div>

              <span className="field-hint">
                Rango permitido por API 1: <strong>600 px a 1000 px</strong>. Recomendado editorial: 760 px.
              </span>
            </div>

            {/* Acciones del Formulario */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                paddingTop: "1.25rem",
                borderTop: "1px solid var(--border)",
                marginTop: "0.5rem",
                flexWrap: "wrap",
                gap: "0.75rem",
              }}
            >
              <div style={{ fontSize: "0.8rem" }}>
                {isDirty ? (
                  <span className="dirty-indicator">● Cambios sin guardar</span>
                ) : (
                  <span style={{ color: "var(--text-muted)" }}>Configuración sincronizada</span>
                )}
              </div>

              <div style={{ display: "flex", gap: "0.75rem" }}>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => {
                    if (isDirty) {
                      setShowDiscardConfirm(true);
                    } else {
                      handleReset();
                    }
                  }}
                  disabled={!isDirty || isSaving}
                >
                  Restablecer
                </button>

                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={!isDirty || !formValid || isSaving}
                >
                  {isSaving ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </div>
          </form>
        </section>

        {/* COLUMNA 2: Vista Previa en Vivo del Layout Editorial */}
        <section
          className="dashboard-card"
          style={{ padding: "1.75rem", display: "flex", flexDirection: "column", gap: "1rem" }}
        >
          <header
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderBottom: "1px solid var(--border)",
              paddingBottom: "0.75rem",
            }}
          >
            <div>
              <h3
                style={{
                  margin: "0 0 0.15rem",
                  fontSize: "1.05rem",
                  fontWeight: 700,
                  color: "var(--text-primary)",
                }}
              >
                Previsualización del Contenedor de Lectura
              </h3>
              <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                Simula en tiempo real la aplicación de tokens en la plantilla Estándar de Astro SSG.
              </p>
            </div>

            <span
              style={{
                fontFamily: "monospace",
                fontSize: "0.75rem",
                background: "var(--bg-secondary)",
                padding: "0.2rem 0.5rem",
                borderRadius: "4px",
                border: "1px solid var(--border)",
              }}
            >
              max-width: {anchoContenidoPx}px
            </span>
          </header>

          {/* Lienzo del Artículo de Muestra */}
          <div
            style={{
              background: "#FDFCFE",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-control)",
              padding: "1.5rem 1rem",
              overflowX: "auto",
              boxShadow: "inset 0 1px 3px rgba(0,0,0,0.02)",
            }}
          >
            {/* Contenedor max-width dinámico */}
            <div
              style={{
                maxWidth: `${Math.min(anchoContenidoPx, 720)}px`,
                margin: "0 auto",
                transition: "max-width 0.2s ease",
              }}
            >
              {/* Badge simulado */}
              <div style={{ marginBottom: "0.5rem" }}>
                <span
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: colorValid ? colorPrincipal : "var(--brand)",
                  }}
                >
                  Aplicaciones Móviles
                </span>
              </div>

              {/* Título en color_principal */}
              <h1
                style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: "1.85rem",
                  lineHeight: 1.25,
                  margin: "0 0 0.75rem",
                  color: colorValid ? colorPrincipal : "var(--brand)",
                  transition: "color 0.15s ease",
                }}
              >
                Hoy por fin entendí Jetpack Compose.
              </h1>

              {/* Metadatos */}
              <div
                style={{
                  display: "flex",
                  gap: "0.75rem",
                  fontSize: "0.775rem",
                  color: "var(--text-muted)",
                  borderBottom: "1px solid var(--border-subtle)",
                  paddingBottom: "0.75rem",
                  marginBottom: "1rem",
                }}
              >
                <span>Por Ivanna</span>
                <span>•</span>
                <span>13 de septiembre de 2026</span>
                <span>•</span>
                <span style={{ color: colorValid ? colorPrincipal : "var(--brand)", fontWeight: 600 }}>
                  Aplicaciones Móviles
                </span>
              </div>

              {/* Imagen de portada */}
              <div style={{ marginBottom: "1.25rem", borderRadius: "var(--radius-control)", overflow: "hidden", background: "#f0edf3" }}>
                <img
                  src="/img/jetpack-compose.webp"
                  alt="Ilustración de Jetpack Compose"
                  style={{ width: "100%", maxHeight: "260px", objectFit: "cover", display: "block" }}
                  onError={(e) => {
                    // Si no carga la imagen local, mostrar placeholder elegante
                    (e.target as HTMLElement).style.display = "none";
                  }}
                />
              </div>

              {/* Párrafo y Cita */}
              <p style={{ fontSize: "0.925rem", lineHeight: 1.65, color: "var(--text-primary)", margin: "0 0 1rem" }}>
                Después de varias semanas peleando con estados, recomposiciones innecesarias y layouts que
                no se comportaban como esperaba, hoy por fin logré que todo hiciera clic. La clave estuvo
                en entender cómo funciona el árbol de composición y dejar de pensar de forma imperativa.
              </p>

              <blockquote
                style={{
                  margin: "1rem 0",
                  padding: "0.75rem 1rem",
                  borderLeft: `4px solid ${colorValid ? colorPrincipal : "var(--brand)"}`,
                  background: "var(--bg-secondary)",
                  borderRadius: "0 var(--radius-control) var(--radius-control) 0",
                  fontSize: "0.875rem",
                  fontStyle: "italic",
                  color: "var(--text-secondary)",
                }}
              >
                "Cuando separas el estado de la representación visual y permites que Compose reconstruya
                únicamente lo necesario, la interfaz fluye de manera natural y predecible."
              </blockquote>

              <p style={{ fontSize: "0.925rem", lineHeight: 1.65, color: "var(--text-primary)", margin: 0 }}>
                El ancho configurado de <strong>{anchoContenidoPx}px</strong> asegura una lectura cómoda
                tanto en pantallas de escritorio como en dispositivos móviles, manteniendo la elegancia visual de BlogDev.
              </p>
            </div>
          </div>

          {/* Enlaces de Previsualización Real */}
          <footer
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: "0.75rem",
              borderTop: "1px solid var(--border)",
              fontSize: "0.825rem",
              flexWrap: "wrap",
              gap: "0.5rem",
            }}
          >
            <span style={{ color: "var(--text-secondary)" }}>
              ¿Deseas probar esta plantilla en un artículo real?
            </span>
            <a
              href="/panel/previsualizacion/"
              className="btn btn--secondary"
              style={{ fontSize: "0.8rem", padding: "0.35rem 0.75rem" }}
            >
              Ir a Previsualización en Vivo →
            </a>
          </footer>
        </section>
      </div>

      {/* Ficha de Arquitectura Técnica y Flujo de Despliegue */}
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
            width: "2.25rem",
            height: "2.25rem",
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
            width="18"
            height="18"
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
            Publicación de cambios de diseño
          </h4>
          <p
            style={{
              margin: 0,
              fontSize: "0.85rem",
              color: "var(--text-secondary)",
              lineHeight: 1.55,
            }}
          >
            Al guardar los cambios de color o ancho de lectura, la plantilla se actualiza de inmediato en el sistema. Los cambios se reflejarán en tu sitio web público la próxima vez que se genere el sitio en el módulo de <a href="/panel/despliegue/" style={{ color: "var(--brand)", fontWeight: 600 }}>Despliegue</a>.
          </p>
        </div>
      </section>

      {/* Diálogo de Confirmación para Descartar Cambios */}
      {showDiscardConfirm && (
        <div
          className="pub-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-tpl-title"
        >
          <div className="pub-alert-dialog card-surface" style={{ width: "min(100%, 30rem)" }}>
            <h3 id="discard-tpl-title">¿Descartar modificaciones?</h3>
            <p>
              Has realizado cambios en el color o ancho de lectura. Si continúas, se restablecerán los
              valores actualmente guardados en API 1.
            </p>
            <div className="pub-alert-dialog__actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setShowDiscardConfirm(false)}
              >
                Seguir editando
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={handleReset}
              >
                Descartar cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
