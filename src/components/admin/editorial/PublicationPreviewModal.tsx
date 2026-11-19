import { useEffect, useState } from "react";
import { fetchPublicationPreviewHtml, type Publicacion } from "../../../lib/api1";
import { renderLocalPreviewHtml } from "./editorial-shared";

export interface PublicationPreviewModalProps {
  publication: Publicacion | null;
  onClose: () => void;
  offlineMode: boolean;
}

export function PublicationPreviewModal({
  publication,
  onClose,
  offlineMode,
}: PublicationPreviewModalProps) {
  if (!publication) return null;

  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewLoading, setPreviewLoading] = useState(true);
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");

  useEffect(() => {
    let active = true;
    setPreviewLoading(true);

    if (offlineMode) {
      setPreviewHtml(renderLocalPreviewHtml(publication));
      setPreviewLoading(false);
      return;
    }

    fetchPublicationPreviewHtml(publication.publicacion_id)
      .then((html) => {
        if (active) {
          setPreviewHtml(html);
          setPreviewLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setPreviewHtml(renderLocalPreviewHtml(publication));
          setPreviewLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [publication, offlineMode]);

  return (
    <div className="pub-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="preview-modal-title">
      <div className="pub-modal-card pub-modal-card--wide">
        <header className="pub-modal-header">
          <div>
            <span className="pub-modal-badge">Previsualización Segura</span>
            <h3 id="preview-modal-title" className="pub-modal-title">
              Vista previa: {publication.titulo || "Sin título"}
            </h3>
          </div>
          <div className="preview-header-controls">
            <div className="viewport-toggle" role="group" aria-label="Cambiar tamaño de pantalla">
              <button
                type="button"
                className={`viewport-btn ${viewport === "desktop" ? "viewport-btn--active" : ""}`}
                onClick={() => setViewport("desktop")}
                title="Vista escritorio"
              >
                Escritorio
              </button>
              <button
                type="button"
                className={`viewport-btn ${viewport === "tablet" ? "viewport-btn--active" : ""}`}
                onClick={() => setViewport("tablet")}
                title="Vista tableta"
              >
                Tableta
              </button>
              <button
                type="button"
                className={`viewport-btn ${viewport === "mobile" ? "viewport-btn--active" : ""}`}
                onClick={() => setViewport("mobile")}
                title="Vista móvil"
              >
                Móvil
              </button>
            </div>
            <button type="button" className="pub-modal-close" onClick={onClose} title="Cerrar">
              ✕
            </button>
          </div>
        </header>

        <div className={`pub-preview-body pub-preview-body--${viewport}`}>
          {previewLoading ? (
            <div className="pub-loading-state">
              <div className="pub-spinner" aria-hidden="true" />
              <p>Generando render de previsualización...</p>
            </div>
          ) : (
            <div className={`preview-frame-container preview-frame-container--${viewport}`}>
              <iframe
                className="pub-preview-iframe"
                srcDoc={previewHtml}
                title="Previsualización de publicación"
                sandbox="allow-same-origin"
              />
            </div>
          )}
        </div>

        <footer className="pub-modal-footer">
          <span className="preview-note">
            Renderizado aislado con directivas de seguridad CSP de API 1.
          </span>
          <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <a
              href={`/panel/previsualizacion/?id=${publication.publicacion_id}`}
              className="btn btn--subtle"
              style={{ textDecoration: "none" }}
            >
              Abrir en módulo completo
            </a>
            <button type="button" className="btn btn--outline" onClick={onClose}>
              Cerrar vista previa
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
