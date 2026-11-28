import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from "react";
import {
  ApiError,
  createPublication,
  updatePublication,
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
}: PublicationFormModalProps) {
  if (!isOpen) return null;

  const isCreate = mode === "create";

  const [formTitulo, setFormTitulo] = useState(isCreate ? "" : publication?.titulo ?? "");
  const [formSlug, setFormSlug] = useState(isCreate ? "" : publication?.slug ?? "");
  const [formCategoriaId, setFormCategoriaId] = useState(
    isCreate ? categories[0]?.categoria_id ?? "" : publication?.categoria_id ?? ""
  );
  const [formContenido, setFormContenido] = useState(
    isCreate ? "<p>Escribe el contenido aquí...</p>" : publication?.contenido ?? ""
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [formConflict, setFormConflict] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(!isCreate);
  const [htmlCodeMode, setHtmlCodeMode] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const initialValues = useRef({
    titulo: isCreate ? "" : publication?.titulo ?? "",
    slug: isCreate ? "" : publication?.slug ?? "",
    categoria_id: isCreate ? categories[0]?.categoria_id ?? "" : publication?.categoria_id ?? "",
    contenido: isCreate ? "<p>Escribe el contenido aquí...</p>" : publication?.contenido ?? "",
  });

  const editorRef = useRef<HTMLDivElement>(null);

  // Sincronizar editor visual
  useEffect(() => {
    if (editorRef.current && !htmlCodeMode) {
      editorRef.current.innerHTML = formContenido;
    }
  }, [htmlCodeMode]);

  // Detección de cambios sin guardar
  const hasUnsavedChanges = useMemo(() => {
    return (
      formTitulo !== initialValues.current.titulo ||
      formSlug !== initialValues.current.slug ||
      formCategoriaId !== initialValues.current.categoria_id ||
      formContenido !== initialValues.current.contenido
    );
  }, [formTitulo, formSlug, formCategoriaId, formContenido]);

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
    const rawUrl = prompt("Introduce la URL del enlace (debe iniciar con http://, https:// o mailto:):");
    if (!rawUrl) return;
    const trimmed = rawUrl.trim();
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("mailto:")) {
      executeEditorCommand("createLink", trimmed);
    } else {
      alert("Por motivos de seguridad, los enlaces deben comenzar con http://, https:// o mailto:");
    }
  };

  const applyFormatBlock = (tag: "p" | "h2" | "h3" | "h4" | "blockquote" | "pre") => {
    executeEditorCommand("formatBlock", `<${tag}>`);
  };

  const handleRequestClose = () => {
    if (hasUnsavedChanges) {
      setDiscardConfirmOpen(true);
    } else {
      onClose();
    }
  };

  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault();
    if (!site) return;
    setFormError(null);
    setFormConflict(false);

    const cleanHtml = sanitizeEditorialHtml(formContenido);
    if (publication?.estado !== "PUBLICADA" && formSlug && !SLUG_REGEX.test(formSlug)) {
      setFormError("El slug solo puede contener letras minúsculas, números y guiones sencillos (ej: mi-primer-articulo).");
      return;
    }

    if (offlineMode) {
      const mockResult: Publicacion = isCreate
        ? {
            publicacion_id: `mock-${Date.now()}`,
            sitio_id: site.sitio_id,
            titulo: formTitulo || "Borrador sin título",
            slug: formSlug || slugify(formTitulo) || "borrador-nuevo",
            contenido: cleanHtml,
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
            slug: publication?.estado === "PUBLICADA" ? publication.slug : formSlug,
            categoria_id: formCategoriaId || null,
            contenido: cleanHtml,
            revision_publicacion: (publication?.revision_publicacion ?? 1) + 1,
            actualizada_en: new Date().toISOString(),
          };

      const msg = isCreate
        ? "Borrador creado localmente (Modo Demostración)."
        : "Borrador actualizado localmente (Modo Demostración).";
      onSuccess(mockResult, msg);
      onClose();
      return;
    }

    setIsSaving(true);
    try {
      if (isCreate) {
        const created = await createPublication({
          sitio_id: site.sitio_id,
          titulo: formTitulo.trim() || null,
          slug: formSlug.trim() || null,
          categoria_id: formCategoriaId || null,
          contenido: cleanHtml || null,
        });
        onSuccess(created, "Borrador creado exitosamente.");
        onClose();
      } else {
        if (!publication) return;
        const payload: {
          revision_esperada: number;
          titulo?: string | null;
          slug?: string | null;
          categoria_id?: string | null;
          contenido?: string | null;
        } = {
          revision_esperada: publication.revision_publicacion,
          titulo: formTitulo.trim() || null,
          categoria_id: formCategoriaId || null,
          contenido: cleanHtml || null,
        };
        if (publication.estado !== "PUBLICADA") {
          payload.slug = formSlug.trim() || null;
        }

        const res = await updatePublication(publication.publicacion_id, payload);
        const successMsg =
          publication.estado === "PUBLICADA"
            ? "Publicación actualizada con éxito. El pipeline automático ha programado su compilación y despliegue."
            : "Borrador actualizado exitosamente.";
        onSuccess(res.publicacion, successMsg);
        onClose();
      }
    } catch (err: unknown) {
      if (err instanceof ApiError && err.status === 409) {
        setFormConflict(true);
        setFormError(
          "Conflicto de concurrencia: La publicación fue modificada por otro proceso (Revisión obsoleta). Haz clic en 'Recargar versión actual' para no sobreescribir cambios ajenos."
        );
      } else {
        const msg = err instanceof ApiError ? err.message : "Error al guardar los cambios.";
        setFormError(msg);
      }
    } finally {
      setIsSaving(false);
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
        setFormConflict(false);
        setFormError(null);
        initialValues.current = {
          titulo: refreshed.titulo ?? "",
          slug: refreshed.slug ?? "",
          categoria_id: refreshed.categoria_id ?? "",
          contenido: refreshed.contenido ?? "",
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
      <div className="pub-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="modal-form-title">
        <div className="pub-modal-card">
          <header className="pub-modal-header">
            <div>
              <span className="pub-modal-badge">
                {isCreate ? "Nuevo Borrador" : `Edición • Estado: ${publication?.estado}`}
              </span>
              <h3 id="modal-form-title" className="pub-modal-title">
                {titleOverride ?? (isCreate ? "Redactar nueva publicación" : `Editar: ${publication?.titulo || "Sin título"}`)}
              </h3>
            </div>
            <button type="button" className="pub-modal-close" onClick={handleRequestClose} title="Cerrar">
              ✕
            </button>
          </header>

          <form className="pub-modal-form" onSubmit={handleSubmit}>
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

            <div className="pub-form-grid">
              <div className="pub-field-group pub-field-group--full">
                <label htmlFor="modal-input-titulo">
                  Título de la publicación <span className="req">*</span>
                </label>
                <input
                  id="modal-input-titulo"
                  type="text"
                  required
                  maxLength={150}
                  placeholder="Ej. Introducción a la Arquitectura Serverless"
                  value={formTitulo}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFormTitulo(val);
                    if (!slugManuallyEdited && isCreate) {
                      setFormSlug(slugify(val));
                    }
                  }}
                />
                <small className="field-hint">Entre 5 y 150 caracteres para publicación en producción.</small>
              </div>

              <div className="pub-field-group">
                <label htmlFor="modal-input-slug">
                  Slug permanente <span className="req">*</span>
                </label>
                <input
                  id="modal-input-slug"
                  type="text"
                  required
                  disabled={publication?.estado === "PUBLICADA"}
                  placeholder="introduccion-arquitectura-serverless"
                  value={formSlug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setFormSlug(e.target.value);
                  }}
                />
                <small className="field-hint">
                  {publication?.estado === "PUBLICADA"
                    ? "🔒 Inmutable: El slug de una publicación ya publicada no se puede modificar (API 1)."
                    : "Identificador URL único (letras minúsculas, números y guiones)."}
                </small>
              </div>

              <div className="pub-field-group">
                <label htmlFor="modal-select-cat">
                  Categoría temática <span className="req">*</span>
                </label>
                <select
                  id="modal-select-cat"
                  value={formCategoriaId}
                  onChange={(e) => setFormCategoriaId(e.target.value)}
                >
                  <option value="">Selecciona una categoría...</option>
                  {categories.map((c) => (
                    <option key={c.categoria_id} value={c.categoria_id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
                <small className="field-hint">Requerida obligatoriamente para publicar.</small>
              </div>
            </div>

            <div className="pub-editor-section">
              <div className="pub-editor-header">
                <label>Contenido del artículo (HTML Estricto)</label>
                <div className="pub-editor-tabs">
                  <button
                    type="button"
                    className={`editor-tab-btn ${!htmlCodeMode ? "editor-tab-btn--active" : ""}`}
                    onClick={() => setHtmlCodeMode(false)}
                  >
                    Visual WYSIWYG
                  </button>
                  <button
                    type="button"
                    className={`editor-tab-btn ${htmlCodeMode ? "editor-tab-btn--active" : ""}`}
                    onClick={() => setHtmlCodeMode(true)}
                  >
                    Código HTML
                  </button>
                </div>
              </div>

              {!htmlCodeMode && (
                <div className="pub-editor-toolbar" role="toolbar" aria-label="Herramientas de formato">
                  <button type="button" title="Párrafo" onClick={() => applyFormatBlock("p")}>P</button>
                  <button type="button" title="Encabezado H2" onClick={() => applyFormatBlock("h2")}>H2</button>
                  <button type="button" title="Encabezado H3" onClick={() => applyFormatBlock("h3")}>H3</button>
                  <button type="button" title="Encabezado H4" onClick={() => applyFormatBlock("h4")}>H4</button>
                  <span className="tb-divider" />
                  <button type="button" title="Negrita" onClick={() => executeEditorCommand("bold")}><strong>B</strong></button>
                  <button type="button" title="Cursiva" onClick={() => executeEditorCommand("italic")}><em>I</em></button>
                  <span className="tb-divider" />
                  <button type="button" title="Lista con viñetas" onClick={() => executeEditorCommand("insertUnorderedList")}>• Lista</button>
                  <button type="button" title="Lista numerada" onClick={() => executeEditorCommand("insertOrderedList")}>1. Lista</button>
                  <button type="button" title="Cita" onClick={() => applyFormatBlock("blockquote")}>“ Cita</button>
                  <button type="button" title="Bloque de código" onClick={() => applyFormatBlock("pre")}>&lt;/&gt;</button>
                  <span className="tb-divider" />
                  <button type="button" title="Insertar enlace seguro" onClick={insertLinkPrompt}>🔗 Enlace</button>
                  <button type="button" title="Quitar formato" onClick={() => executeEditorCommand("removeFormat")}>Limpiar</button>
                </div>
              )}

              {!htmlCodeMode ? (
                <div
                  ref={editorRef}
                  className="pub-wysiwyg-area"
                  contentEditable
                  onInput={handleEditorInput}
                  aria-label="Editor de contenido"
                />
              ) : (
                <textarea
                  className="pub-html-area"
                  value={formContenido}
                  onChange={(e) => setFormContenido(e.target.value)}
                  rows={12}
                  placeholder="<p>Escribe tu código HTML permitido aquí...</p>"
                />
              )}

              <div className="pub-editor-footer">
                <small>
                  Etiquetas permitidas por API 1: <code>p</code>, <code>br</code>, <code>h2</code>, <code>h3</code>, <code>h4</code>, <code>strong</code>, <code>em</code>, <code>ul</code>, <code>ol</code>, <code>li</code>, <code>a[href, title]</code>, <code>blockquote</code>, <code>pre</code>, <code>code</code>.
                </small>
              </div>
            </div>

            <footer className="pub-modal-footer">
              <div className="pub-modal-footer__left">
                {hasUnsavedChanges && <span className="dirty-indicator">● Cambios sin guardar</span>}
                {publication && <span className="rev-indicator">Revisión esperada: {publication.revision_publicacion}</span>}
              </div>

              <div className="pub-modal-footer__right">
                <button type="button" className="btn btn--outline" onClick={handleRequestClose}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn--primary" disabled={isSaving}>
                  {isSaving ? "Guardando..." : submitButtonText ?? (isCreate ? "Crear Borrador" : "Guardar Cambios")}
                </button>
              </div>
            </footer>
          </form>
        </div>
      </div>

      {discardConfirmOpen && (
        <div className="pub-modal-backdrop pub-modal-backdrop--nested" role="dialog" aria-modal="true">
          <div className="pub-alert-dialog card-surface">
            <h4>¿Descartar cambios no guardados?</h4>
            <p>Has realizado modificaciones en el formulario que se perderán si sales ahora.</p>
            <div className="pub-alert-dialog__actions">
              <button type="button" className="btn btn--outline" onClick={() => setDiscardConfirmOpen(false)}>
                Continuar editando
              </button>
              <button type="button" className="btn btn--danger" onClick={onClose}>
                Sí, descartar cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
