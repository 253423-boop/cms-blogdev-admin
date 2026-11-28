import { useEffect, useState, type SyntheticEvent } from "react";
import {
  ApiError,
  createCategory,
  updateCategory,
  type Categoria,
} from "../../../lib/api1";
import { SLUG_REGEX, slugify } from "./editorial-shared";

interface CategoryFormModalProps {
  isOpen: boolean;
  mode: "create" | "edit";
  siteId: string;
  category?: Categoria | null;
  onClose: () => void;
  onSaved: (category: Categoria, isEdit: boolean) => void;
  offlineMode?: boolean;
}

export function CategoryFormModal({
  isOpen,
  mode,
  siteId,
  category,
  onClose,
  onSaved,
  offlineMode = false,
}: CategoryFormModalProps) {
  const [nombre, setNombre] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManual, setSlugManual] = useState(false);
  const [descripcion, setDescripcion] = useState("");

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConflict, setIsConflict] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Inicializar campos según modo
  useEffect(() => {
    if (!isOpen) return;

    if (mode === "edit" && category) {
      setNombre(category.nombre);
      setSlug(category.slug);
      setDescripcion(category.descripcion ?? "");
      setSlugManual(true);
    } else {
      setNombre("");
      setSlug("");
      setDescripcion("");
      setSlugManual(false);
    }
    setErrorMsg(null);
    setIsConflict(false);
    setIsSubmitting(false);
    setShowDiscardConfirm(false);
  }, [isOpen, mode, category]);

  if (!isOpen) return null;

  // Detección de cambios no guardados
  const isDirty =
    mode === "edit" && category
      ? nombre.trim() !== category.nombre ||
        slug.trim() !== category.slug ||
        descripcion.trim() !== (category.descripcion ?? "")
      : Boolean(nombre.trim() || slug.trim() || descripcion.trim());

  const handleNameChange = (val: string) => {
    setNombre(val);
    if (!slugManual && mode === "create") {
      setSlug(slugify(val));
    }
  };

  const handleSlugChange = (val: string) => {
    setSlugManual(true);
    setSlug(val.toLowerCase().replace(/\s+/g, "-"));
  };

  const handleCloseAttempt = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  };

  const handleSubmit = async (e: SyntheticEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsConflict(false);

    const cleanName = nombre.trim();
    const cleanSlug = slug.trim();
    const cleanDesc = descripcion.trim() || null;

    if (!cleanName || cleanName.length > 100) {
      setErrorMsg("El nombre de la categoría debe tener entre 1 y 100 caracteres.");
      return;
    }

    if (!cleanSlug || !SLUG_REGEX.test(cleanSlug)) {
      setErrorMsg(
        "El slug no tiene un formato válido (solo letras minúsculas, números y guiones simples)."
      );
      return;
    }

    setIsSubmitting(true);

    try {
      if (offlineMode) {
        // Simulación en memoria para desarrollo local sin EC2
        const mockResult: Categoria = {
          categoria_id: category?.categoria_id ?? `cat-sim-${Date.now()}`,
          sitio_id: siteId,
          nombre: cleanName,
          slug: cleanSlug,
          descripcion: cleanDesc,
          revision_categoria: category ? category.revision_categoria + 1 : 1,
        };
        onSaved(mockResult, mode === "edit");
        onClose();
        return;
      }

      if (mode === "create") {
        const created = await createCategory({
          sitio_id: siteId,
          nombre: cleanName,
          slug: cleanSlug,
          descripcion: cleanDesc,
        });
        onSaved(created, false);
      } else if (mode === "edit" && category) {
        const res = await updateCategory(category.categoria_id, {
          revision_esperada: category.revision_categoria,
          nombre: cleanName,
          slug: cleanSlug,
          descripcion: cleanDesc,
        });
        onSaved(res.categoria, true);
      }
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === "REVISION_OBSOLETA") {
          setIsConflict(true);
          setErrorMsg(
            "Conflicto de concurrencia: la categoría fue modificada por otro usuario o proceso. Recarga los datos para continuar."
          );
        } else if (err.code === "RECURSO_DUPLICADO") {
          setErrorMsg("Ya existe una categoría con ese nombre o slug en este sitio.");
        } else if (err.code === "EDICION_DESHABILITADA") {
          setErrorMsg("El sitio seleccionado no tiene la edición editorial habilitada.");
        } else if (err.code === "VALIDACION_INVALIDA") {
          setErrorMsg("Los datos ingresados no cumplen con las validaciones del sistema.");
        } else {
          setErrorMsg(err.message);
        }
      } else {
        setErrorMsg("Ocurrió un error inesperado al procesar la categoría.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pub-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="cat-modal-title">
      <div className="pub-modal-card" style={{ maxWidth: "34rem" }}>
        <header className="pub-modal-header">
          <div>
            <span className="pub-modal-badge">
              {mode === "create" ? "Nueva Categoría" : "Editar Categoría"}
            </span>
            <h2 id="cat-modal-title" className="pub-modal-title">
              {mode === "create" ? "Crear Nueva Categoría" : `Editar: ${category?.nombre}`}
            </h2>
          </div>
          <button
            type="button"
            className="pub-modal-close"
            onClick={handleCloseAttempt}
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </header>

        {showDiscardConfirm ? (
          <div className="pub-alert-dialog" style={{ width: "100%", padding: "1.5rem" }}>
            <h3>¿Descartar cambios no guardados?</h3>
            <p>
              Has realizado modificaciones en el formulario. Si cierras ahora, se perderán todos los cambios.
            </p>
            <div className="pub-alert-dialog__actions">
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setShowDiscardConfirm(false)}
              >
                Continuar editando
              </button>
              <button
                type="button"
                className="btn btn--danger"
                onClick={onClose}
              >
                Descartar cambios
              </button>
            </div>
          </div>
        ) : (
          <form className="pub-modal-form" onSubmit={handleSubmit}>
            {errorMsg && (
              <div
                className={`pub-form-alert ${isConflict ? "pub-form-alert--conflict" : "pub-form-alert--error"}`}
                role="alert"
              >
                <span>{errorMsg}</span>
                {isConflict && (
                  <button
                    type="button"
                    className="btn btn--secondary"
                    style={{ marginTop: "0.5rem", alignSelf: "flex-start", padding: "0.25rem 0.65rem", fontSize: "0.8rem" }}
                    onClick={onClose}
                  >
                    Cerrar y recargar
                  </button>
                )}
              </div>
            )}

            <div className="pub-field-group">
              <label htmlFor="cat-nombre">
                Nombre de la categoría <span className="req">*</span>
              </label>
              <input
                id="cat-nombre"
                type="text"
                value={nombre}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Ej. Arquitectura Cloud"
                maxLength={100}
                required
                disabled={isSubmitting}
                autoFocus
              />
              <span className="field-hint">Entre 1 y 100 caracteres. Visible en los artículos y filtros.</span>
            </div>

            <div className="pub-field-group">
              <label htmlFor="cat-descripcion">Descripción (Opcional)</label>
              <textarea
                id="cat-descripcion"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Breve explicación sobre los temas cubiertos en esta categoría..."
                rows={3}
                disabled={isSubmitting}
                style={{
                  padding: "0.6rem 0.85rem",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-control)",
                  background: "var(--bg-surface)",
                  fontSize: "0.9rem",
                  color: "var(--text-primary)",
                  resize: "vertical",
                }}
              />
              <span className="field-hint">Ayuda a clasificar el contenido adecuadamente.</span>
            </div>

            <details className="editorial-advanced-details" style={{ marginTop: "1rem", borderTop: "1px solid var(--border)", paddingTop: "0.75rem" }}>
              <summary style={{ cursor: "pointer", fontSize: "0.825rem", color: "var(--text-muted)", fontWeight: 500 }}>
                Opciones avanzadas (Slug e identificadores)
              </summary>
              <div className="pub-field-group" style={{ marginTop: "0.75rem" }}>
                <label htmlFor="cat-slug">
                  Slug URL <span className="req">*</span>
                </label>
                <input
                  id="cat-slug"
                  type="text"
                  value={slug}
                  onChange={(e) => handleSlugChange(e.target.value)}
                  placeholder="ej. arquitectura-cloud"
                  required
                  disabled={isSubmitting}
                />
                <span className="field-hint">
                  Identificador URL en minúsculas y guiones. Se genera automáticamente a partir del nombre.
                </span>
              </div>
              {mode === "edit" && category && (
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "0.5rem" }}>
                  Identificador interno: <code>{category.categoria_id}</code> | Revisión: <code>v{category.revision_categoria}</code>
                </div>
              )}
            </details>

            <footer className="pub-modal-footer" style={{ margin: "1rem -1.5rem -1.5rem -1.5rem" }}>
              <div className="pub-modal-footer__left">
                {isDirty && <span className="dirty-indicator" style={{ color: "var(--warning-text, #b45309)", fontSize: "0.825rem" }}>• Cambios sin guardar</span>}
              </div>
              <div className="pub-modal-footer__right">
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={handleCloseAttempt}
                  disabled={isSubmitting}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={isSubmitting || !nombre.trim() || !slug.trim()}
                >
                  {isSubmitting
                    ? "Guardando..."
                    : mode === "create"
                    ? "Crear categoría"
                    : "Guardar cambios"}
                </button>
              </div>
            </footer>
          </form>
        )}
      </div>
    </div>
  );
}
