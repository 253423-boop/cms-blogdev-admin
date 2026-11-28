import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import {
  ApiError,
  createPublication,
  updatePublication,
  publishPublication,
  type Categoria,
  type Publicacion,
  type Sitio,
} from "../../../lib/api1";
import { sanitizeEditorialHtml, slugify, SLUG_REGEX } from "./editorial-shared";

export interface PublicationFormModalProps {
  isOpen: boolean;
  mode: "create" | "edit";
  site: Sitio | undefined;
  categories: Categoria[];
  publication?: Publicacion | null;
  onClose: () => void;
  onSuccess: (savedPub: Publicacion, message: string) => void;
  offlineMode: boolean;
  titleOverride?: string;
  submitButtonText?: string;
  onReloadCurrent?: () => Promise<Publicacion | undefined>;
  onOpenPreview?: (pub: Publicacion) => void;
}

export function PublicationFormModal({
  isOpen,
  mode,
  site,
  categories,
  publication,
  onClose,
  onSuccess,
  offlineMode,
  titleOverride,
  submitButtonText,
  onReloadCurrent,
  onOpenPreview,
}: PublicationFormModalProps) {
  if (!isOpen) return null;

  const isCreate = mode === "create";

  // 1. Estados principales del formulario
  const [formTitulo, setFormTitulo] = useState(isCreate ? "" : publication?.titulo ?? "");
  const [formSlug, setFormSlug] = useState(isCreate ? "" : publication?.slug ?? "");
  const [formCategoriaId, setFormCategoriaId] = useState(
    isCreate ? categories[0]?.categoria_id ?? "" : publication?.categoria_id ?? ""
  );
  const [formContenido, setFormContenido] = useState(isCreate ? "" : publication?.contenido ?? "");
  const [formImagenPortada, setFormImagenPortada] = useState<string>(
    isCreate ? "" : publication?.imagen_portada ?? ""
  );
  const [formAltText, setFormAltText] = useState("");
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [customImageUrl, setCustomImageUrl] = useState("");

  // Estados de control
  const [formError, setFormError] = useState<string | null>(null);
  const [formConflict, setFormConflict] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(!isCreate);
  const [htmlCodeMode, setHtmlCodeMode] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  const initialValues = useRef({
    titulo: isCreate ? "" : publication?.titulo ?? "",
    slug: isCreate ? "" : publication?.slug ?? "",
    categoria_id: isCreate ? categories[0]?.categoria_id ?? "" : publication?.categoria_id ?? "",
    contenido: isCreate ? "" : publication?.contenido ?? "",
    imagen_portada: isCreate ? "" : publication?.imagen_portada ?? "",
  });

  // Sincronizar editor visual
  useEffect(() => {
    if (editorRef.current && !htmlCodeMode) {
      if (editorRef.current.innerHTML !== formContenido) {
        editorRef.current.innerHTML = formContenido;
      }
    }
  }, [htmlCodeMode, formContenido]);

  // Detección de cambios sin guardar
  const hasUnsavedChanges = useMemo(() => {
    return (
      formTitulo !== initialValues.current.titulo ||
      formSlug !== initialValues.current.slug ||
      formCategoriaId !== initialValues.current.categoria_id ||
      formContenido !== initialValues.current.contenido ||
      formImagenPortada !== initialValues.current.imagen_portada
    );
  }, [formTitulo, formSlug, formCategoriaId, formContenido, formImagenPortada]);

  const handleEditorInput = () => {
    if (editorRef.current) {
      setFormContenido(editorRef.current.innerHTML);
    }
  };

  const executeEditorCommand = (command: string, value: string | undefined = undefined) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    (document as unknown as { execCommand: (c: string, show: boolean, v?: string) => boolean }).execCommand(
      command,
      false,
      value
    );
    setFormContenido(editorRef.current.innerHTML);
  };

  const insertLinkPrompt = () => {
    const rawUrl = prompt("Introduce la URL del enlace (ej: https://...):");
    if (!rawUrl) return;
    const trimmed = rawUrl.trim();
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("mailto:")) {
      executeEditorCommand("createLink", trimmed);
    } else {
      alert("Por motivos de seguridad, los enlaces deben comenzar con http://, https:// o mailto:");
    }
  };

  const applyFormatBlock = (tag: "p" | "h2" | "h3" | "blockquote") => {
    executeEditorCommand("formatBlock", `<${tag}>`);
  };

  // Carga de imagen optimizada a Base64 WebP/JPEG (Persistente en PostgreSQL)
  const handleImageUpload = (file: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFormError("Por favor selecciona un archivo de imagen válido (PNG, JPG, JPEG o WebP).");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        // Redimensionar y comprimir usando Canvas para optimizar almacenamiento en DB
        const maxDim = 1280;
        let width = img.width;
        let height = img.height;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL("image/webp", 0.82);
          setFormImagenPortada(compressedDataUrl);
          setFormError(null);
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRequestClose = () => {
    if (hasUnsavedChanges) {
      setDiscardConfirmOpen(true);
    } else {
      onClose();
    }
  };

  // Guardar publicación (como borrador o actualización)
  const savePublicationInternal = async (): Promise<Publicacion | undefined> => {
    if (!site) return undefined;
    setFormError(null);
    setFormConflict(false);

    const cleanHtml = sanitizeEditorialHtml(formContenido);
    const finalSlug = formSlug.trim() || slugify(formTitulo) || undefined;

    if (publication?.estado !== "PUBLICADA" && finalSlug && !SLUG_REGEX.test(finalSlug)) {
      setFormError("La dirección web (slug) solo puede contener letras minúsculas, números y guiones.");
      return undefined;
    }

    if (offlineMode) {
      const mockResult: Publicacion = isCreate
        ? {
            publicacion_id: `mock-${Date.now()}`,
            sitio_id: site.sitio_id,
            titulo: formTitulo || "Borrador sin título",
            slug: finalSlug || "borrador-nuevo",
            contenido: cleanHtml,
            imagen_portada: formImagenPortada || null,
            estado: "BORRADOR",
            categoria_id: formCategoriaId || null,
            plantilla_id: "00000000-0000-0000-0000-000000000000",
            revision_publicacion: 1,
            creada_en: new Date().toISOString(),
            actualizada_en: new Date().toISOString(),
          }
        : {
            ...publication!,
            titulo: formTitulo,
            slug: publication?.estado === "PUBLICADA" ? publication.slug : finalSlug,
            categoria_id: formCategoriaId || null,
            contenido: cleanHtml,
            imagen_portada: formImagenPortada || null,
            revision_publicacion: (publication?.revision_publicacion ?? 1) + 1,
            actualizada_en: new Date().toISOString(),
          };

      return mockResult;
    }

    if (isCreate) {
      const created = await createPublication({
        sitio_id: site.sitio_id,
        titulo: formTitulo.trim() || null,
        slug: finalSlug || null,
        categoria_id: formCategoriaId || null,
        contenido: cleanHtml || null,
        imagen_portada: formImagenPortada || null,
      });
      return created;
    } else {
      if (!publication) return undefined;
      const payload: {
        revision_esperada: number;
        titulo?: string | null;
        slug?: string | null;
        categoria_id?: string | null;
        contenido?: string | null;
        imagen_portada?: string | null;
      } = {
        revision_esperada: publication.revision_publicacion,
        titulo: formTitulo.trim() || null,
        categoria_id: formCategoriaId || null,
        contenido: cleanHtml || null,
        imagen_portada: formImagenPortada || null,
      };
      if (publication.estado !== "PUBLICADA") {
        payload.slug = finalSlug || null;
      }

      const res = await updatePublication(publication.publicacion_id, payload);
      return res.publicacion;
    }
  };

  const handleSaveDraft = async (e?: SyntheticEvent) => {
    if (e) e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      const saved = await savePublicationInternal();
      if (saved) {
        onSuccess(saved, isCreate ? "Borrador guardado exitosamente." : "Cambios guardados con éxito.");
        onClose();
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 409) {
        setFormConflict(true);
        setFormError(
          "Conflicto de concurrencia: La publicación fue modificada recientemente por otro proceso. Haz clic en 'Recargar versión actual' para no perder datos."
        );
      } else {
        const msg = err instanceof ApiError ? err.message : "Error al guardar el borrador.";
        setFormError(msg);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublishDirectly = async () => {
    if (!formTitulo.trim()) {
      setFormError("Por favor ingresa un título para la publicación antes de publicar.");
      return;
    }
    if (!formCategoriaId) {
      setFormError("Por favor selecciona una categoría antes de publicar.");
      return;
    }

    setIsSaving(true);
    try {
      const saved = await savePublicationInternal();
      if (!saved) return;

      if (offlineMode) {
        const publishedMock: Publicacion = {
          ...saved,
          estado: "PUBLICADA",
          revision_publicacion: saved.revision_publicacion + 1,
        };
        onSuccess(publishedMock, "Publicación publicada en internet exitosamente (Simulación local).");
        onClose();
        return;
      }

      if (saved.estado === "PUBLICADA") {
        onSuccess(
          saved,
          "Publicación actualizada con éxito. El pipeline automático ha programado la compilación y despliegue del sitio."
        );
        onClose();
      } else {
        const publishRes = await publishPublication(saved.publicacion_id, saved.revision_publicacion);
        onSuccess(
          publishRes.publicacion,
          "¡Artículo publicado con éxito! Se ha generado la compilación automática y el despliegue a Vercel."
        );
        onClose();
      }
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : "Error al publicar el artículo.";
      setFormError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreviewDirectly = () => {
    if (onOpenPreview) {
      const tempPub: Publicacion = {
        publicacion_id: publication?.publicacion_id ?? "temp-preview",
        sitio_id: site?.sitio_id ?? "",
        titulo: formTitulo || "Sin título",
        slug: formSlug || slugify(formTitulo) || "previsualizacion",
        contenido: formContenido,
        imagen_portada: formImagenPortada || null,
        categoria_id: formCategoriaId || null,
        plantilla_id: publication?.plantilla_id ?? "00000000-0000-0000-0000-000000000000",
        estado: publication?.estado ?? "BORRADOR",
        revision_publicacion: publication?.revision_publicacion ?? 1,
        creada_en: publication?.creada_en ?? new Date().toISOString(),
        actualizada_en: new Date().toISOString(),
      };
      onOpenPreview(tempPub);
    } else {
      alert("La vista previa está disponible guardando el borrador y consultando el módulo de Previsualización.");
    }
  };

  const handleReload = async () => {
    if (!onReloadCurrent) return;
    setIsSaving(true);
    try {
      const refreshed = await onReloadCurrent();
      if (refreshed) {
        setFormTitulo(refreshed.titulo ?? "");
        setFormSlug(refreshed.slug ?? "");
        setFormCategoriaId(refreshed.categoria_id ?? "");
        setFormContenido(refreshed.contenido ?? "");
        setFormImagenPortada(refreshed.imagen_portada ?? "");
        setFormConflict(false);
        setFormError(null);
        initialValues.current = {
          titulo: refreshed.titulo ?? "",
          slug: refreshed.slug ?? "",
          categoria_id: refreshed.categoria_id ?? "",
          contenido: refreshed.contenido ?? "",
          imagen_portada: refreshed.imagen_portada ?? "",
        };
      }
    } catch {
      setFormError("No fue posible recargar la versión actual.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div className="pub-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-editor-title">
        <div className="pub-modal-card pub-modal-card--wide">
          {/* 1. ENCABEZADO */}
          <header className="pub-modal-header">
            <div>
              <span className="pub-modal-badge">
                {isCreate ? "Nueva publicación" : `Editar publicación • ${publication?.estado}`}
              </span>
              <h2 id="modal-editor-title" className="pub-modal-title">
                {titleOverride ?? (isCreate ? "Nueva publicación" : "Editar publicación")}
              </h2>
            </div>
            <button
              type="button"
              className="pub-modal-close"
              onClick={handleRequestClose}
              title="Cerrar editor"
              aria-label="Cerrar editor"
            >
              ✕
            </button>
          </header>

          <form className="pub-modal-form" onSubmit={handleSaveDraft}>
            {/* ALERTAS DE ERROR O CONFLICTO */}
            {formError && (
              <div
                className={`pub-form-alert ${formConflict ? "pub-form-alert--conflict" : "pub-form-alert--error"}`}
                role="alert"
              >
                <p>{formError}</p>
                {formConflict && onReloadCurrent && (
                  <button type="button" className="btn btn--outline btn--sm" onClick={handleReload}>
                    Recargar versión actual de la API
                  </button>
                )}
              </div>
            )}

            {/* 2. NOMBRE DEL SITIO SELECCIONADO */}
            <div className="pub-site-badge-row">
              <span className="pub-site-badge-label">Sitio web:</span>
              <span className="pub-site-badge-value">
                {site?.nombre || "BlogDev"}
                {site?.url_publica && <small className="text-muted"> ({site.url_publica})</small>}
              </span>
            </div>

            {/* 3. CAMPO DE TÍTULO */}
            <div className="pub-field-group pub-field-group--full">
              <label htmlFor="modal-pub-titulo">
                Título del artículo <span className="req">*</span>
              </label>
              <input
                id="modal-pub-titulo"
                type="text"
                required
                maxLength={150}
                placeholder="Escribe el título de tu artículo..."
                value={formTitulo}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormTitulo(val);
                  if (!slugManuallyEdited && isCreate) {
                    setFormSlug(slugify(val));
                  }
                }}
              />
            </div>

            {/* 4. SELECTOR DE CATEGORÍA */}
            <div className="pub-field-group pub-field-group--full">
              <label htmlFor="modal-pub-cat">
                Categoría <span className="req">*</span>
              </label>
              <select
                id="modal-pub-cat"
                value={formCategoriaId}
                onChange={(e) => setFormCategoriaId(e.target.value)}
                required
              >
                <option value="">Selecciona una categoría...</option>
                {categories.map((c) => (
                  <option key={c.categoria_id} value={c.categoria_id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. ÁREA DE CARGA DE IMAGEN DE PORTADA INDEPENDIENTE */}
            <div className="pub-cover-section">
              <label className="pub-cover-label">Imagen de portada</label>

              {formImagenPortada ? (
                <div className="pub-cover-preview-card">
                  <div className="pub-cover-image-wrapper">
                    <img
                      src={formImagenPortada}
                      alt={formAltText || formTitulo || "Imagen de portada del artículo"}
                      className="pub-cover-img"
                    />
                  </div>
                  <div className="pub-cover-actions">
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Reemplazar imagen
                    </button>
                    <button
                      type="button"
                      className="btn btn--subtle btn--sm btn--danger-text"
                      onClick={() => {
                        setFormImagenPortada("");
                        setCustomImageUrl("");
                      }}
                    >
                      Retirar imagen
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pub-cover-dropzone">
                  <div className="pub-cover-dropzone-content">
                    <svg
                      width="36"
                      height="36"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      className="text-muted"
                      aria-hidden="true"
                    >
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                      <circle cx="8.5" cy="8.5" r="1.5" />
                      <polyline points="21 15 16 10 5 21" />
                    </svg>
                    <p className="pub-cover-dropzone-text">
                      Selecciona una imagen de portada desde tu equipo
                    </p>
                    <div className="pub-cover-buttons">
                      <button
                        type="button"
                        className="btn btn--secondary btn--sm"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Subir archivo (PNG, JPG o WebP)
                      </button>
                      <button
                        type="button"
                        className="btn btn--subtle btn--sm"
                        onClick={() => setShowUrlInput(!showUrlInput)}
                      >
                        {showUrlInput ? "Ocultar URL" : "O ingresar URL"}
                      </button>
                    </div>
                    {showUrlInput && (
                      <div className="pub-cover-url-row">
                        <input
                          type="text"
                          placeholder="https://... o /img/jetpack-compose.webp"
                          value={customImageUrl}
                          onChange={(e) => setCustomImageUrl(e.target.value)}
                        />
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          onClick={() => {
                            if (customImageUrl.trim()) {
                              setFormImagenPortada(customImageUrl.trim());
                              setShowUrlInput(false);
                            }
                          }}
                        >
                          Aplicar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Input oculto de archivos */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png, image/jpeg, image/webp"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImageUpload(file);
                }}
              />

              {/* Texto alternativo accesible */}
              <div className="pub-cover-alt-row">
                <label htmlFor="modal-cover-alt" className="pub-cover-alt-label">
                  Texto descriptivo (alt):
                </label>
                <input
                  id="modal-cover-alt"
                  type="text"
                  placeholder="Descripción de la imagen para accesibilidad y SEO"
                  value={formAltText}
                  onChange={(e) => setFormAltText(e.target.value)}
                />
              </div>
            </div>

            {/* 6. EDITOR DE CONTENIDO ENRIQUECIDO */}
            <div className="pub-editor-section">
              <div className="pub-editor-header">
                <label>Contenido del artículo</label>
                <span className="field-hint">Barra de formato directo</span>
              </div>

              {!htmlCodeMode ? (
                <div className="pub-editor-toolbar" role="toolbar" aria-label="Herramientas de formato">
                  <button type="button" title="Encabezado principal" onClick={() => applyFormatBlock("h2")}>
                    H2
                  </button>
                  <button type="button" title="Subencabezado" onClick={() => applyFormatBlock("h3")}>
                    H3
                  </button>
                  <span className="tb-divider" />
                  <button type="button" title="Negrita" onClick={() => executeEditorCommand("bold")}>
                    <strong>B</strong>
                  </button>
                  <button type="button" title="Cursiva" onClick={() => executeEditorCommand("italic")}>
                    <em>I</em>
                  </button>
                  <span className="tb-divider" />
                  <button
                    type="button"
                    title="Lista con viñetas"
                    onClick={() => executeEditorCommand("insertUnorderedList")}
                  >
                    • Lista
                  </button>
                  <button
                    type="button"
                    title="Lista numerada"
                    onClick={() => executeEditorCommand("insertOrderedList")}
                  >
                    1. Lista
                  </button>
                  <button type="button" title="Cita textual" onClick={() => applyFormatBlock("blockquote")}>
                    “ Cita
                  </button>
                  <span className="tb-divider" />
                  <button type="button" title="Insertar enlace web" onClick={insertLinkPrompt}>
                    🔗 Enlace
                  </button>
                  <button
                    type="button"
                    title="Quitar formato seleccionado"
                    onClick={() => executeEditorCommand("removeFormat")}
                  >
                    Limpiar
                  </button>
                </div>
              ) : null}

              {!htmlCodeMode ? (
                <div
                  ref={editorRef}
                  className="pub-wysiwyg-area"
                  contentEditable
                  suppressContentEditableWarning
                  onInput={handleEditorInput}
                  data-placeholder="Escribe el contenido de tu publicación aquí..."
                  aria-label="Editor de contenido"
                />
              ) : (
                <textarea
                  className="pub-html-area"
                  value={formContenido}
                  onChange={(e) => setFormContenido(e.target.value)}
                  rows={14}
                  placeholder="<p>Escribe tu código HTML aquí...</p>"
                />
              )}
            </div>

            {/* 7. SECCIÓN DESPLEGABLE DE OPCIONES AVANZADAS */}
            <details className="pub-advanced-details">
              <summary className="pub-advanced-summary">
                <span>Opciones avanzadas (Dirección URL y código HTML)</span>
              </summary>
              <div className="pub-advanced-content">
                <div className="pub-field-group">
                  <label htmlFor="modal-pub-slug">Dirección web del artículo (slug)</label>
                  <input
                    id="modal-pub-slug"
                    type="text"
                    disabled={publication?.estado === "PUBLICADA"}
                    placeholder="ej: mi-nuevo-articulo"
                    value={formSlug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setFormSlug(e.target.value);
                    }}
                  />
                  <small className="field-hint">
                    {publication?.estado === "PUBLICADA"
                      ? "🔒 Inmutable: El slug de una publicación ya publicada se conserva para proteger enlaces existentes."
                      : `Dirección final: https://blogdev-ivanna.vercel.app/${formSlug || "ejemplo-slug"}/`}
                  </small>
                </div>

                <div className="pub-field-group" style={{ marginTop: "1rem" }}>
                  <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>Edición directa de código HTML</span>
                    <button
                      type="button"
                      className="btn btn--subtle btn--sm"
                      onClick={() => setHtmlCodeMode(!htmlCodeMode)}
                    >
                      {htmlCodeMode ? "Volver a vista visual" : "Editar como código HTML"}
                    </button>
                  </label>
                  <small className="field-hint">
                    Permite revisar o corregir las etiquetas HTML estándar del artículo.
                  </small>
                </div>
              </div>
            </details>

            {/* 8. BOTONES INFERIORES */}
            <footer className="pub-modal-footer">
              <div className="pub-modal-footer__left">
                {hasUnsavedChanges ? (
                  <span className="dirty-indicator">● Cambios sin guardar</span>
                ) : (
                  <span className="clean-indicator">✓ Todos los cambios guardados</span>
                )}
              </div>

              <div className="pub-modal-footer__right">
                <button type="button" className="btn btn--outline" onClick={handleRequestClose}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handlePreviewDirectly}
                  title="Ver cómo lucirá en los dispositivos"
                >
                  Vista previa
                </button>
                <button
                  type="submit"
                  className="btn btn--secondary"
                  onClick={handleSaveDraft}
                  disabled={isSaving}
                  title="Guardar borrador para continuar después"
                >
                  {isSaving ? "Guardando..." : submitButtonText ?? (isCreate ? "Guardar borrador" : "Guardar cambios")}
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={handlePublishDirectly}
                  disabled={isSaving}
                  title="Publicar en internet y desplegar"
                >
                  {isSaving ? "Publicando..." : publication?.estado === "PUBLICADA" ? "Actualizar y publicar" : "Publicar"}
                </button>
              </div>
            </footer>
          </form>
        </div>
      </div>

      {/* MODAL DE CONFIRMACIÓN AL DESCARTAR CAMBIOS */}
      {discardConfirmOpen && (
        <div className="pub-modal-backdrop pub-modal-backdrop--nested" role="dialog" aria-modal="true">
          <div className="pub-alert-dialog card-surface">
            <h4>¿Descartar cambios no guardados?</h4>
            <p>Has realizado modificaciones que no has guardado todavía. ¿Deseas salir sin guardar?</p>
            <div className="pub-alert-dialog__actions">
              <button type="button" className="btn btn--outline" onClick={() => setDiscardConfirmOpen(false)}>
                Continuar escribiendo
              </button>
              <button type="button" className="btn btn--danger" onClick={onClose}>
                Descartar cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
