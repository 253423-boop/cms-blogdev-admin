import { useEffect, useState } from "react";
import { ApiError, listSites, type Sitio } from "../../lib/api1";

export function SitiosManager() {
  const [sites, setSites] = useState<Sitio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listSites()
      .then((res) => {
        if (active) {
          setSites(res.items);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : "Error al cargar los sitios.");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <div className="panel-loading"><p>Cargando sitios configurados...</p></div>;
  }

  if (error) {
    return (
      <div className="panel-alert panel-alert--error" role="alert">
        <p><strong>Error:</strong> {error}</p>
        <p><small>Verifica tu sesión o la conexión con API 1.</small></p>
      </div>
    );
  }

  return (
    <div className="sitios-grid">
      {sites.length === 0 ? (
        <p className="empty-text">No se encontraron sitios registrados en API 1.</p>
      ) : (
        sites.map((site) => (
          <article className="site-card" key={site.sitio_id}>
            <header className="site-card__header">
              <div>
                <span className="site-card__badge">
                  {site.editorial_habilitado ? "Editorial activo" : "Inactivo"}
                </span>
                <h3 className="site-card__title">{site.nombre}</h3>
                <p className="site-card__slug">/{site.slug}</p>
              </div>
              <span className="site-card__revision">Rev. {site.revision_actual}</span>
            </header>

            <div className="site-card__body">
              <p className="site-card__uuid">
                <span className="label">ID:</span> <code>{site.sitio_id}</code>
              </p>
              {site.descripcion && <p className="site-card__desc">{site.descripcion}</p>}
            </div>

            <footer className="site-card__actions">
              <a
                className="btn btn--outline"
                href={`/panel/metricas/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
              >
                Ver métricas
              </a>
              <a
                className="btn btn--primary"
                href={`/panel/despliegue/?sitio_id=${encodeURIComponent(site.sitio_id)}`}
              >
                Publicar y desplegar
              </a>
            </footer>
          </article>
        ))
      )}
      <style>{`
        .sitios-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr)); gap: 1.5rem; margin-top: 1.5rem; }
        .site-card { background: var(--paper); border: 1px solid var(--line); border-radius: var(--radius); padding: 1.75rem; display: flex; flex-direction: column; justify-content: space-between; gap: 1.25rem; box-shadow: 0 0.5rem 1.5rem rgb(66 45 45 / .03); }
        .site-card__header { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; }
        .site-card__badge { display: inline-block; padding: 0.2rem 0.6rem; border-radius: 999px; font-size: 0.72rem; font-weight: 700; background: #e7efe8; color: #3e6049; text-transform: uppercase; letter-spacing: 0.05em; }
        .site-card__title { margin: 0.6rem 0 0.2rem; font-family: Georgia, serif; font-size: 1.6rem; font-weight: 500; }
        .site-card__slug { margin: 0; color: var(--rose-deep); font-weight: 600; font-size: 0.9rem; }
        .site-card__revision { font-size: 0.8rem; font-weight: 700; padding: 0.25rem 0.5rem; background: var(--canvas); border: 1px solid var(--line); border-radius: 0.4rem; color: var(--muted); }
        .site-card__body { font-size: 0.88rem; color: var(--muted); }
        .site-card__uuid { margin: 0; word-break: break-all; }
        .site-card__uuid code { background: var(--canvas); padding: 0.15rem 0.35rem; border-radius: 0.3rem; font-size: 0.8rem; color: var(--ink); }
        .site-card__desc { margin: 0.5rem 0 0; }
        .site-card__actions { display: flex; gap: 0.75rem; flex-wrap: wrap; margin-top: auto; }
        .btn { display: inline-flex; align-items: center; justify-content: center; padding: 0.6rem 1rem; border-radius: 0.6rem; font-size: 0.85rem; font-weight: 700; text-decoration: none; cursor: pointer; transition: all 0.18s ease; }
        .btn--primary { background: var(--rose-deep); color: #fff; border: 1px solid transparent; }
        .btn--primary:hover { opacity: 0.9; }
        .btn--outline { background: var(--paper); border: 1px solid var(--line); color: var(--ink); }
        .btn--outline:hover { background: var(--canvas); }
        .panel-loading, .panel-alert { padding: 2rem; border-radius: var(--radius); margin-top: 1.5rem; }
        .panel-loading { background: var(--paper); border: 1px solid var(--line); color: var(--muted); text-align: center; }
        .panel-alert--error { background: #fdf2f2; border: 1px solid #f8b4b4; color: #9b3434; }
      `}</style>
    </div>
  );
}
