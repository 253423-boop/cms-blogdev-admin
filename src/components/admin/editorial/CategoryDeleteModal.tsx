import { useState } from "react";
import { ApiError, deleteCategory, type Categoria } from "../../../lib/api1";

interface CategoryDeleteModalProps {
  isOpen: boolean;
  category: Categoria | null;
  associatedCount: number;
  onClose: () => void;
  onDeleted: (categoryId: string) => void;
  offlineMode?: boolean;
}

export function CategoryDeleteModal({
  isOpen,
  category,
  associatedCount,
  onClose,
  onDeleted,
  offlineMode = false,
}: CategoryDeleteModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen || !category) return null;

  const handleDelete = async () => {
    setErrorMsg(null);
    setIsDeleting(true);

    try {
      if (offlineMode) {
        onDeleted(category.categoria_id);
        onClose();
        return;
      }

      await deleteCategory(category.categoria_id, category.revision_categoria);
      onDeleted(category.categoria_id);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.code === "ESTADO_INVALIDO" || err.status === 409) {
          setErrorMsg(
            "No se puede eliminar una categoría referenciada por publicaciones existentes. Reasigna o desvincula las publicaciones antes de eliminarla."
          );
        } else if (err.code === "REVISION_OBSOLETA") {
          setErrorMsg(
            "Conflicto de concurrencia: la categoría fue modificada por otro proceso. Recarga los datos antes de reintentar."
          );
        } else if (err.code === "EDICION_DESHABILITADA") {
          setErrorMsg("La edición editorial está deshabilitada en este sitio.");
        } else {
          setErrorMsg(err.message);
        }
      } else {
        setErrorMsg("Ocurrió un error inesperado al eliminar la categoría.");
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const hasAssociatedPublications = associatedCount > 0;

  return (
    <div className="pub-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="delete-cat-title">
      <div className="pub-alert-dialog card-surface" style={{ width: "min(100%, 32rem)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <div className="archive-warning-badge" aria-hidden="true">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              <line x1="10" y1="11" x2="10" y2="17" />
              <line x1="14" y1="11" x2="14" y2="17" />
            </svg>
          </div>
          <div>
            <h3 id="delete-cat-title">¿Eliminar categoría?</h3>
            <p style={{ fontSize: "0.825rem", color: "var(--text-muted)", margin: "0.15rem 0 0" }}>
              Revisión esperada: <strong>v{category.revision_categoria}</strong>
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="pub-form-alert pub-form-alert--error" role="alert">
            {errorMsg}
          </div>
        )}

        <p>
          Estás a punto de eliminar la categoría{" "}
          <strong>{category.nombre}</strong> (<code>{category.slug}</code>).
        </p>

        {hasAssociatedPublications ? (
          <div
            className="archive-callout"
            style={{
              borderRadius: "var(--radius-control)",
              display: "flex",
              flexDirection: "column",
              gap: "0.35rem",
            }}
          >
            <strong>⚠️ Bloqueo por integridad referencial</strong>
            <span>
              Esta categoría tiene <strong>{associatedCount} publicación(es)</strong> asignada(s).
              La API editorial rechaza la eliminación de taxonomías con artículos asociados para prevenir
              enlaces rotos e inconsistencias.
            </span>
          </div>
        ) : (
          <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
            Esta categoría no tiene publicaciones asociadas. La eliminación liberará el slug y no podrá deshacerse.
          </p>
        )}

        <div className="pub-alert-dialog__actions" style={{ marginTop: "1rem" }}>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClose}
            disabled={isDeleting}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={handleDelete}
            disabled={hasAssociatedPublications || isDeleting}
          >
            {isDeleting ? "Eliminando..." : "Eliminar definitivamente"}
          </button>
        </div>
      </div>
    </div>
  );
}
