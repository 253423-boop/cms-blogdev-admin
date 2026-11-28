import type { Categoria, Publicacion } from "../../../lib/api1";
import { SLUG_REGEX } from "./editorial-shared";

export interface PublicationPublishModalProps {
  publication: Publicacion | null;
  categories: Categoria[];
  onClose: () => void;
  onConfirmPublish: (pub: Publicacion) => Promise<void>;
  isSaving: boolean;
}

export function PublicationPublishModal({
  publication,
  categories,
  onClose,
  onConfirmPublish,
  isSaving,
}: PublicationPublishModalProps) {
  if (!publication) return null;

  const category = categories.find((c) => c.categoria_id === publication.categoria_id);
  const categoryName = category ? category.nombre : "Sin categoría";

  const titleValid = Boolean(
    publication.titulo && publication.titulo.trim().length >= 5 && publication.titulo.trim().length <= 150
  );
  const slugValid = Boolean(publication.slug && SLUG_REGEX.test(publication.slug));
  const categoryValid = Boolean(publication.categoria_id);
  const contentValid = Boolean(publication.contenido && publication.contenido.trim().length > 0);

  const canPublish = titleValid && slugValid && categoryValid && contentValid;

  return (
    <div className="pub-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="publish-modal-title">
      <div className="pub-alert-dialog card-surface">
        <span className="pub-modal-badge badge--publish">Transición de Estado</span>
        <h3 id="publish-modal-title">¿Publicar este artículo en producción?</h3>
        <p>
          El borrador <strong>"{publication.titulo || 'Sin título'}"</strong> pasará al estado editorial <strong>PUBLICADA</strong>. La acción activará automáticamente el pipeline de compilación (Astro SSG) y despliegue a Vercel, confirmándose como <strong>DESPLEGADA</strong> al finalizar.
        </p>

        <div className="pub-checklist">
          <div className="checklist-item">
            <span className={`check-icon ${titleValid ? "check-icon--ok" : "check-icon--fail"}`}>
              {titleValid ? "✓" : "✗"}
            </span>
            <span>
              Título definido ({publication.titulo?.length ?? 0}/150 car.)
              {!titleValid && <small className="checklist-warn"> (Requerido entre 5 y 150 caracteres)</small>}
            </span>
          </div>

          <div className="checklist-item">
            <span className={`check-icon ${slugValid ? "check-icon--ok" : "check-icon--fail"}`}>
              {slugValid ? "✓" : "✗"}
            </span>
            <span>
              Slug permanente válido (/{publication.slug || 'sin-slug'})
              {!slugValid && <small className="checklist-warn"> (Formato: letras minúsculas, números y guiones)</small>}
            </span>
          </div>

          <div className="checklist-item">
            <span className={`check-icon ${categoryValid ? "check-icon--ok" : "check-icon--fail"}`}>
              {categoryValid ? "✓" : "✗"}
            </span>
            <span>
              Categoría temática: {categoryName}
              {!categoryValid && <small className="checklist-warn"> (Debe asignarse una categoría antes de publicar)</small>}
            </span>
          </div>

          <div className="checklist-item">
            <span className={`check-icon ${contentValid ? "check-icon--ok" : "check-icon--fail"}`}>
              {contentValid ? "✓" : "✗"}
            </span>
            <span>
              Contenido redactado
              {!contentValid && <small className="checklist-warn"> (El contenido no puede estar vacío)</small>}
            </span>
          </div>

          <div className="checklist-item">
            <span className="check-icon check-icon--ok">✓</span>
            <span>Control de concurrencia: Revisión v.{publication.revision_publicacion}</span>
          </div>
        </div>

        {!canPublish && (
          <div className="pub-checklist-blocker">
            ⚠️ Este borrador no cumple todos los requisitos de API 1 para publicarse. Por favor edítalo primero para corregir los puntos pendientes.
          </div>
        )}

        <div className="pub-alert-dialog__actions">
          <button type="button" className="btn btn--outline" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={!canPublish || isSaving}
            onClick={() => onConfirmPublish(publication)}
          >
            {isSaving ? "Publicando..." : "Confirmar y Publicar"}
          </button>
        </div>
      </div>
    </div>
  );
}
