import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type SyntheticEvent,
} from "react";
import {
  ApiError,
  createPublication,
  publishPublication,
  updatePublication,
  type Categoria,
  type Publicacion,
  type Sitio,
} from "../../../lib/api1";
import { sanitizeEditorialHtml, slugify, SLUG_REGEX } from "./editorial-shared";
import { PublicationPreviewModal } from "./PublicationPreviewModal";

export interface PublicationEditorProps {
  publication?: Publicacion | null;
  site?: Sitio | null;
  categories: Categoria[];
  onBack: () => void;
  onSuccess: (savedPub: Publicacion, message: string) => void;
  offlineMode?: boolean;
  titleOverride?: string;
}

export function PublicationEditor({
  publication,
  site,
  categories,
  onBack,
  onSuccess,
  offlineMode = false,
  titleOverride,
}: PublicationEditorProps) {
  const isCreate = !publication;

  // 1. Estados principales del artículo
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
  const [formSuccessMessage, setFormSuccessMessage] = useState<string | null>(null);
  const [formConflict, setFormConflict] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(!isCreate);
  const [htmlCodeMode, setHtmlCodeMode] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  // Valores iniciales para detectar cambios sin guardar
  const initialValues = useRef({
    titulo: isCreate ? "" : publication?.titulo ?? "",
    slug: isCreate ? "" : publication?.slug ?? "",
    categoria_id: isCreate ? categories[0]?.categoria_id ?? "" : publication?.categoria_id ?? "",
    contenido: isCreate ? "" : publication?.contenido ?? "",
    imagen_portada: isCreate ? "" : publication?.imagen_portada ?? "",
  });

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

  // Sincronizar editor visual
  useEffect(() => {
    if (editorRef.current && !htmlCodeMode) {
      if (editorRef.current.innerHTML !== formContenido) {
        editorRef.current.innerHTML = formContenido;
      }
    }
  }, [htmlCodeMode]);

  // Actualizar contenido desde el editor visual
  const handleEditorInput = () => {
    if (editorRef.current) {
      const html = editorRef.current.innerHTML;
      setFormContenido(html);
    }
  };

  // Comandos de formato
  const executeEditorCommand = (command: string, value: string | undefined = undefined) => {
    if (typeof document !== "undefined") {
      document.execCommand(command, false, value);
      handleEditorInput();
      if (editorRef.current) editorRef.current.focus();
    }
  };

  const applyFormatBlock = (tag: "p" | "h2" | "h3" | "h4" | "blockquote" | "pre") => {
    executeEditorCommand("formatBlock", `<${tag}>`);
  };

  const insertLinkPrompt = () => {
    const url = prompt("Introduce la dirección web del enlace (URL segura):", "https://");
    if (!url || !url.trim()) return;
    const cleanUrl = url.trim();
    if (
      cleanUrl.startsWith("https://") ||
      cleanUrl.startsWith("http://") ||
      cleanUrl.startsWith("mailto:") ||
      cleanUrl.startsWith("/")
    ) {
      executeEditorCommand("createLink", cleanUrl);
    } else {
      alert("Por seguridad, el enlace debe comenzar con https://, http://, mailto: o una ruta relativa /.");
    }
  };

  // Compresión y manejo de imagen de portada
  const compressImageToWebP = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const MAX_WIDTH = 1600;
          let width = img.width;
          let height = img.height;
          if (width > MAX_WIDTH) {
            height = Math.round((height * MAX_WIDTH) / width);
            width = MAX_WIDTH;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const webpDataUrl = canvas.toDataURL("image/webp", 0.85);
          resolve(webpDataUrl);
        };
        img.onerror = () => reject(new Error("Error al procesar la imagen seleccionada."));
        img.src = e.target?.result as string;
      };
      reader.onerror = () => reject(new Error("Error al leer el archivo."));
      reader.readAsDataURL(file);
    });
  };

  const handleImageFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.match(/^image\/(jpeg|jpg|png|webp)$/)) {
      setFormError("Formato no admitido. Utiliza una imagen en formato JPG, PNG o WebP.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError("La imagen supera los 5 MB. Selecciona un archivo más liviano.");
      return;
    }

    try {
      setIsSaving(true);
      const webpUrl = await compressImageToWebP(file);
      setFormImagenPortada(webpUrl);
      setFormError(null);
    } catch {
      setFormError("No se pudo procesar la imagen. Intenta con otra imagen.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleApplyCustomUrl = () => {
    if (!customImageUrl.trim()) return;
    const clean = customImageUrl.trim();
    if (clean.startsWith("http://") || clean.startsWith("https://") || clean.startsWith("/")) {
      setFormImagenPortada(clean);
      setCustomImageUrl("");
      setShowUrlInput(false);
      setFormError(null);
    } else {
      setFormError("La dirección debe comenzar con https://, http:// o ser una ruta relativa como /img/...");
    }
  };

  const handleRemoveImage = () => {
    setFormImagenPortada("");
    setFormAltText("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Guardar publicación internamente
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

  // Guardar como Borrador
  const handleSaveDraft = async (e?: SyntheticEvent) => {
    if (e) e.preventDefault();
    if (isSaving || isPublishing) return;
    setIsSaving(true);
    setFormSuccessMessage(null);
    try {
      const saved = await savePublicationInternal();
      if (saved) {
        initialValues.current = {
          titulo: formTitulo,
          slug: formSlug,
          categoria_id: formCategoriaId,
          contenido: formContenido,
          imagen_portada: formImagenPortada,
        };
        onSuccess(saved, isCreate ? "Borrador guardado exitosamente." : "Cambios guardados con éxito.");
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 409) {
        setFormConflict(true);
        setFormError(
          "Conflicto de concurrencia: El artículo fue modificado recientemente por otro proceso. Recarga para no perder datos."
        );
      } else {
        const msg = err instanceof ApiError ? err.message : "Error al guardar el borrador.";
        setFormError(msg);
      }
    } finally {
      setIsSaving(false);
    }
  };

  // Publicar directamente en internet
  const handlePublish = async () => {
    if (isSaving || isPublishing) return;
    if (!formTitulo.trim()) {
      setFormError("Por favor ingresa un título para el artículo antes de publicar.");
      return;
    }
    if (!formCategoriaId) {
      setFormError("Por favor selecciona una categoría antes de publicar.");
      return;
    }

    setIsPublishing(true);
    setFormError(null);
    try {
      const saved = await savePublicationInternal();
      if (!saved) return;

      if (offlineMode) {
        const publishedMock: Publicacion = {
          ...saved,
          estado: "PUBLICADA",
          revision_publicacion: saved.revision_publicacion + 1,
        };
        onSuccess(publishedMock, "Artículo publicado exitosamente en internet (Modo demostración).");
        return;
      }

      if (saved.estado === "PUBLICADA") {
        onSuccess(
          saved,
          "Artículo actualizado con éxito. El pipeline automático ha programado la compilación y despliegue del sitio."
        );
      } else {
        const publishRes = await publishPublication(saved.publicacion_id, saved.revision_publicacion);
        onSuccess(
          publishRes.publicacion,
          "¡Artículo publicado con éxito! Se ha generado la compilación automática y el despliegue a Vercel."
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : "Error al publicar el artículo.";
      setFormError(msg);
    } finally {
      setIsPublishing(false);
    }
  };

  // Manejo de salida con cambios sin guardar
  const handleBack = () => {
    if (hasUnsavedChanges) {
      setDiscardConfirmOpen(true);
    } else {
      onBack();
    }
  };

  // Publicación temporal para previsualización inmediata
  const currentPreviewPub: Publicacion = {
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

  return (
    <div className="pub-editor-page">
      {/* 1. ENCABEZADO SUPERIOR DEDICADO */}
      <header className="pub-editor-topbar">
        <div className="pub-editor-topbar__left">
          <button
            type="button"
            className="btn btn--subtle pub-editor-back-btn"
            onClick={handleBack}
            title="Volver al listado"
          >
            <span aria-hidden="true">←</span>
            <span>Volver</span>
          </button>
          <div className="pub-editor-topbar__title-box">
            <span className={`pub-status-pill pub-status-pill--${(publication?.estado ?? "BORRADOR").toLowerCase()}`}>
              <span className="status-dot" aria-hidden="true" />
              {isCreate ? "Nuevo borrador" : publication?.estado === "PUBLICADA" ? "Publicada" : publication?.estado === "ARCHIVADA" ? "Archivada" : "Borrador"}
            </span>
            <h1 className="pub-editor-main-heading">
              {titleOverride || (isCreate ? "Nueva publicación" : `Editar publicación`)}
            </h1>
          </div>
        </div>

        <div className="pub-editor-topbar__right">
          {hasUnsavedChanges ? (
            <span className="pub-unsaved-badge" title="Hay cambios no guardados en el artículo">
              ● Cambios sin guardar
            </span>
          ) : (
            <span className="pub-saved-badge" title="Todos los cambios están guardados">
              ✓ Guardado
            </span>
          )}

          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => setPreviewOpen(true)}
            title="Previsualizar cómo se verá el artículo en pantalla"
          >
            Vista previa
          </button>

          <button
            type="button"
            className="btn btn--secondary"
            onClick={handleSaveDraft}
            disabled={isSaving || isPublishing}
            title="Guardar borrador para continuar redactando luego"
          >
            {isSaving ? "Guardando..." : "Guardar borrador"}
          </button>

          <button
            type="button"
            className="btn btn--primary"
            onClick={handlePublish}
            disabled={isSaving || isPublishing}
            title="Publicar artículo y desplegar automáticamente en Vercel"
          >
            {isPublishing
              ? "Publicando..."
              : publication?.estado === "PUBLICADA"
              ? "Actualizar publicación"
              : "Publicar"}
          </button>
        </div>
      </header>

      {/* ALERTAS DE ERROR O CONFLICTO */}
      {formError && (
        <div className={`pub-editor-alert ${formConflict ? "pub-editor-alert--conflict" : "pub-editor-alert--error"}`} role="alert">
          <p>{formError}</p>
        </div>
      )}

      {formSuccessMessage && (
        <div className="pub-editor-alert pub-editor-alert--success" role="status">
          <p>{formSuccessMessage}</p>
        </div>
      )}

      {/* 2. CUERPO PRINCIPAL: ESPACIO DE REDACCIÓN AMPLIO + PANEL LATERAL */}
      <div className="pub-editor-layout">
        {/* COLUMNA PRINCIPAL DE ESCRITURA */}
        <main className="pub-editor-writing-surface">
          {/* TÍTULO DEL ARTÍCULO */}
          <div className="pub-editor-title-container">
            <label htmlFor="editor-pub-titulo" className="sr-only">
              Título del artículo
            </label>
            <input
              id="editor-pub-titulo"
              type="text"
              required
              maxLength={150}
              className="pub-editor-title-input"
              placeholder="Escribe el título de tu artículo..."
              aria-label="Título del artículo"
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

          {/* BARRA DE HERRAMIENTAS Y ÁREA WYSIWYG */}
          <div className="pub-editor-card card-surface">
            <div className="pub-editor-toolbar" role="toolbar" aria-label="Herramientas de formato editorial">
              <button type="button" className="tb-btn" title="Párrafo normal" onClick={() => applyFormatBlock("p")}>P</button>
              <button type="button" className="tb-btn" title="Encabezado H2" onClick={() => applyFormatBlock("h2")}>H2</button>
              <button type="button" className="tb-btn" title="Subtítulo H3" onClick={() => applyFormatBlock("h3")}>H3</button>
              <button type="button" className="tb-btn" title="Subtítulo H4" onClick={() => applyFormatBlock("h4")}>H4</button>
              <span className="tb-divider" />
              <button type="button" className="tb-btn" title="Negrita" onClick={() => executeEditorCommand("bold")}><strong>B</strong></button>
              <button type="button" className="tb-btn" title="Cursiva" onClick={() => executeEditorCommand("italic")}><em>I</em></button>
              <span className="tb-divider" />
              <button type="button" className="tb-btn" title="Lista con viñetas" onClick={() => executeEditorCommand("insertUnorderedList")}>• Lista</button>
              <button type="button" className="tb-btn" title="Lista numerada" onClick={() => executeEditorCommand("insertOrderedList")}>1. Lista</button>
              <button type="button" className="tb-btn" title="Cita textual" onClick={() => applyFormatBlock("blockquote")}>“ Cita</button>
              <button type="button" className="tb-btn" title="Bloque de código" onClick={() => applyFormatBlock("pre")}>&lt;/&gt;</button>
              <span className="tb-divider" />
              <button type="button" className="tb-btn" title="Insertar enlace" onClick={insertLinkPrompt}>🔗 Enlace</button>
              <button type="button" className="tb-btn" title="Deshacer acción" onClick={() => executeEditorCommand("undo")}>↺</button>
              <button type="button" className="tb-btn" title="Rehacer acción" onClick={() => executeEditorCommand("redo")}>↻</button>
              <button type="button" className="tb-btn" title="Limpiar formato" onClick={() => executeEditorCommand("removeFormat")}>✕ Limpiar</button>
            </div>

            {!htmlCodeMode ? (
              <div
                ref={editorRef}
                className="pub-wysiwyg-area pub-wysiwyg-area--spacious"
                contentEditable
                suppressContentEditableWarning
                onInput={handleEditorInput}
                data-placeholder="Escribe el contenido de tu publicación aquí..."
                aria-label="Contenido del artículo"
              />
            ) : (
              <textarea
                className="pub-html-area pub-html-area--spacious"
                value={formContenido}
                onChange={(e) => setFormContenido(e.target.value)}
                rows={18}
                placeholder="<p>Escribe tu código HTML aquí...</p>"
                aria-label="Editor de código HTML estándar"
              />
            )}
          </div>
        </main>

        {/* PANEL DE CONFIGURACIÓN LATERAL */}
        <aside className="pub-editor-sidebar">
          {/* TARJETA 1: SITIO Y CATEGORÍA */}
          <div className="card-surface pub-sidebar-card">
            <h3 className="pub-sidebar-title">Organización</h3>
            
            <div className="pub-field-group">
              <label htmlFor="editor-pub-sitio">Sitio web de destino</label>
              <div className="pub-static-value" id="editor-pub-sitio">
                <strong>{site?.nombre || "BlogDev"}</strong>
                {site?.url_publica && <small className="text-muted"> ({site.url_publica})</small>}
              </div>
            </div>

            <div className="pub-field-group">
              <label htmlFor="editor-pub-cat">
                Categoría <span className="req">*</span>
              </label>
              <select
                id="editor-pub-cat"
                value={formCategoriaId}
                onChange={(e) => setFormCategoriaId(e.target.value)}
                className="pub-select"
                required
              >
                {categories.map((c) => (
                  <option key={c.categoria_id} value={c.categoria_id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* TARJETA 2: IMAGEN DE PORTADA */}
          <div className="card-surface pub-sidebar-card">
            <h3 className="pub-sidebar-title">Imagen de portada</h3>
            
            {formImagenPortada ? (
              <div className="pub-cover-preview-box">
                <img
                  src={
                    formImagenPortada.startsWith("/")
                      ? `https://blogdev-ivanna.vercel.app${formImagenPortada}`
                      : formImagenPortada
                  }
                  alt={formAltText || "Portada del artículo"}
                  className="pub-cover-preview-img"
                />
                <div className="pub-cover-preview-actions">
                  <button type="button" className="btn btn--subtle btn--sm" onClick={handleRemoveImage}>
                    ✕ Quitar imagen
                  </button>
                  <button
                    type="button"
                    className="btn btn--subtle btn--sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Cambiar
                  </button>
                </div>
              </div>
            ) : (
              <div className="pub-cover-upload-box">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png, image/jpeg, image/webp"
                  style={{ display: "none" }}
                  onChange={handleImageFileChange}
                />
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => fileInputRef.current?.click()}
                  style={{ width: "100%", marginBottom: "0.5rem" }}
                >
                  📁 Subir imagen del equipo
                </button>
                <small className="field-hint" style={{ textAlign: "center", display: "block" }}>
                  Admite PNG, JPG y WebP (máx. 5 MB). Se optimiza automáticamente a WebP.
                </small>

                <div style={{ marginTop: "0.75rem", textAlign: "center" }}>
                  {!showUrlInput ? (
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => setShowUrlInput(true)}
                      style={{ fontSize: "0.8rem", color: "var(--brand)" }}
                    >
                      O usar una URL directa de imagen
                    </button>
                  ) : (
                    <div style={{ marginTop: "0.5rem" }}>
                      <input
                        type="url"
                        className="pub-input-sm"
                        placeholder="https://... o /img/..."
                        value={customImageUrl}
                        onChange={(e) => setCustomImageUrl(e.target.value)}
                        style={{ width: "100%", marginBottom: "0.4rem" }}
                      />
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <button type="button" className="btn btn--sm btn--primary" onClick={handleApplyCustomUrl}>
                          Aplicar URL
                        </button>
                        <button type="button" className="btn btn--sm btn--subtle" onClick={() => setShowUrlInput(false)}>
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="pub-field-group" style={{ marginTop: "0.75rem" }}>
              <label htmlFor="editor-pub-alt">Descripción accesible (alt)</label>
              <input
                id="editor-pub-alt"
                type="text"
                placeholder="Describe qué muestra la imagen..."
                value={formAltText}
                onChange={(e) => setFormAltText(e.target.value)}
                className="pub-input-sm"
              />
            </div>
          </div>

          {/* TARJETA 3: OPCIONES AVANZADAS */}
          <details className="card-surface pub-sidebar-card pub-sidebar-details">
            <summary className="pub-sidebar-summary">
              <span>Opciones avanzadas</span>
            </summary>
            <div className="pub-sidebar-advanced-body">
              <div className="pub-field-group">
                <label htmlFor="editor-pub-slug">Dirección web del artículo (slug)</label>
                <input
                  id="editor-pub-slug"
                  type="text"
                  disabled={publication?.estado === "PUBLICADA"}
                  placeholder="ej: mi-primer-articulo"
                  value={formSlug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setFormSlug(e.target.value);
                  }}
                  className="pub-input-sm"
                />
                <small className="field-hint">
                  {publication?.estado === "PUBLICADA"
                    ? "🔒 Inmutable para conservar enlaces públicos existentes."
                    : `https://blogdev-ivanna.vercel.app/${formSlug || "slug"}/`}
                </small>
              </div>

              <div className="pub-field-group" style={{ marginTop: "0.75rem" }}>
                <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>Editor de código HTML</span>
                  <button
                    type="button"
                    className="btn btn--subtle btn--sm"
                    onClick={() => setHtmlCodeMode(!htmlCodeMode)}
                    style={{ fontSize: "0.75rem" }}
                  >
                    {htmlCodeMode ? "Volver a vista visual" : "Editar código HTML"}
                  </button>
                </label>
                <small className="field-hint">
                  Permite revisar las etiquetas HTML estándar para ajustes técnicos.
                </small>
              </div>
            </div>
          </details>
        </aside>
      </div>

      {/* MODAL DE CONFIRMACIÓN AL DESCARTAR CAMBIOS */}
      {discardConfirmOpen && (
        <div className="pub-modal-backdrop pub-modal-backdrop--nested" role="dialog" aria-modal="true">
          <div className="pub-alert-dialog card-surface">
            <h4>¿Descartar cambios no guardados?</h4>
            <p>Has realizado modificaciones en el artículo que se perderán si sales ahora sin guardar.</p>
            <div className="pub-alert-dialog__actions">
              <button type="button" className="btn btn--outline" onClick={() => setDiscardConfirmOpen(false)}>
                Continuar escribiendo
              </button>
              <button type="button" className="btn btn--danger" onClick={onBack}>
                Descartar cambios
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE PREVISUALIZACIÓN MULTI-DISPOSITIVO */}
      {previewOpen && (
        <PublicationPreviewModal
          publication={currentPreviewPub}
          offlineMode={offlineMode}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}
