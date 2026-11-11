import { useEffect, useState } from "react";
import {
  ApiError,
  fetchSiteMetrics,
  listSites,
  triggerSyncMetrics,
  type DailyMetric,
  type Sitio,
  type SyncMetricsResponse,
} from "../../lib/api1";

export function MetricasPanel() {
  const [sites, setSites] = useState<Sitio[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [metrics, setMetrics] = useState<DailyMetric[]>([]);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncMetricsResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Initialize site selection
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialSite = params.get("sitio_id");

    listSites()
      .then((res) => {
        setSites(res.items);
        if (res.items.length > 0) {
          const matched = res.items.find((s) => s.sitio_id === initialSite);
          setSelectedSiteId(matched ? matched.sitio_id : res.items[0].sitio_id);
        }
      })
      .catch((err) => {
        setErrorMessage(err instanceof ApiError ? err.message : "Error al obtener sitios.");
      });
  }, []);

  // Fetch metrics when selected site changes
  const loadMetrics = async (siteId: string) => {
    if (!siteId) return;
    setLoadingMetrics(true);
    setErrorMessage(null);
    try {
      const data = await fetchSiteMetrics(siteId);
      setMetrics(data.metricas);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setMetrics([]);
      } else {
        setErrorMessage(err instanceof ApiError ? err.message : "Error al consultar métricas.");
      }
    } finally {
      setLoadingMetrics(false);
    }
  };

  useEffect(() => {
    if (selectedSiteId) {
      loadMetrics(selectedSiteId);
    }
  }, [selectedSiteId]);

  // Handle on-demand sync
  const handleSync = async () => {
    if (!selectedSiteId) return;
    setSyncing(true);
    setSyncResult(null);
    setErrorMessage(null);
    try {
      const res = await triggerSyncMetrics(selectedSiteId, { source: "all" });
      setSyncResult(res);
      await loadMetrics(selectedSiteId);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setErrorMessage("Ya existe una sincronización en curso para este sitio. Espera a que termine.");
        } else if (err.status === 503) {
          setErrorMessage("El servicio de analítica (API 3) no está disponible actualmente.");
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage("Error de red al intentar sincronizar.");
      }
    } finally {
      setSyncing(false);
    }
  };

  const currentSite = sites.find((s) => s.sitio_id === selectedSiteId);

  return (
    <div className="metrics-panel">
      <header className="metrics-panel__toolbar">
        <div className="selector-group">
          <label htmlFor="site-select">Sitio seleccionado:</label>
          <select
            id="site-select"
            value={selectedSiteId}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            disabled={syncing}
          >
            {sites.map((s) => (
              <option key={s.sitio_id} value={s.sitio_id}>
                {s.nombre} (/{s.slug})
              </option>
            ))}
          </select>
        </div>

        <button
          className="btn btn--sync"
          onClick={handleSync}
          disabled={syncing || !selectedSiteId}
        >
          {syncing ? "Sincronizando con Google..." : "Sincronizar Métricas Ahora"}
        </button>
      </header>

      {syncResult && (
        <div className="alert alert--success" role="status">
          <h4>Sincronización completada exitosamente</h4>
          <p>
            Total de registros actualizados: <strong>{syncResult.total_records}</strong>
          </p>
          <ul>
            {syncResult.details.map((d) => (
              <li key={d.source}>
                <strong>{d.source.toUpperCase()}:</strong> {d.records_synced} registros ({d.status})
              </li>
            ))}
          </ul>
        </div>
      )}

      {errorMessage && (
        <div className="alert alert--error" role="alert">
          <p><strong>Aviso:</strong> {errorMessage}</p>
        </div>
      )}

      <section className="metrics-data">
        <div className="metrics-header">
          <h2>Métricas Consolidadas</h2>
          {currentSite && (
            <p className="site-info">
              Mostrando datos para <strong>{currentSite.nombre}</strong> (<code>{currentSite.sitio_id}</code>)
            </p>
          )}
        </div>

        {loadingMetrics ? (
          <div className="panel-loading"><p>Consultando métricas en API 1 / API 3...</p></div>
        ) : metrics.length === 0 ? (
          <div className="empty-state-box">
            <p className="empty-title">Sin registros en el rango consultado</p>
            <p className="empty-desc">
              Usa el botón <strong>"Sincronizar Métricas Ahora"</strong> para descargar métricas recientes de Google Analytics 4 y Google Search Console.
            </p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="metrics-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Fuente</th>
                  <th>Usuarios (GA4)</th>
                  <th>Sesiones</th>
                  <th>Vistas</th>
                  <th>Clics (GSC)</th>
                  <th>Impresiones</th>
                  <th>CTR</th>
                  <th>Posición</th>
                </tr>
              </thead>
              <tbody>
                {metrics.map((m, idx) => (
                  <tr key={`${m.metric_date}-${m.source}-${idx}`}>
                    <td><code>{m.metric_date}</code></td>
                    <td>
                      <span className={`source-tag source-tag--${m.source}`}>
                        {m.source}
                      </span>
                    </td>
                    <td>{m.users ?? "—"}</td>
                    <td>{m.sessions ?? "—"}</td>
                    <td>{m.page_views ?? "—"}</td>
                    <td>{m.clicks ?? "—"}</td>
                    <td>{m.impressions ?? "—"}</td>
                    <td>{m.click_through_rate != null ? `${(m.click_through_rate * 100).toFixed(1)}%` : "—"}</td>
                    <td>{m.average_position != null ? m.average_position.toFixed(1) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <style>{`
        .metrics-panel { margin-top: 1.5rem; display: flex; flex-direction: column; gap: 1.5rem; }
        .metrics-panel__toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; background: var(--paper); padding: 1.25rem 1.75rem; border: 1px solid var(--line); border-radius: var(--radius); }
        .selector-group { display: flex; align-items: center; gap: 0.75rem; font-weight: 600; font-size: 0.9rem; }
        .selector-group select { padding: 0.5rem 0.85rem; border: 1px solid var(--line); border-radius: 0.5rem; background: var(--canvas); color: var(--ink); font-weight: 500; }
        .btn { display: inline-flex; align-items: center; justify-content: center; padding: 0.65rem 1.25rem; border-radius: 0.6rem; font-size: 0.9rem; font-weight: 700; cursor: pointer; transition: all 0.18s ease; }
        .btn--sync { background: var(--rose-deep); color: #fff; border: 1px solid transparent; }
        .btn--sync:disabled { opacity: 0.6; cursor: wait; }
        .alert { padding: 1.25rem 1.5rem; border-radius: var(--radius); }
        .alert h4 { margin: 0 0 0.5rem; }
        .alert p { margin: 0; }
        .alert ul { margin: 0.5rem 0 0; padding-left: 1.25rem; }
        .alert--success { background: #edf7ee; border: 1px solid #c2e2c6; color: #23552a; }
        .alert--error { background: #fdf2f2; border: 1px solid #f8b4b4; color: #9b3434; }
        .metrics-data { background: var(--paper); border: 1px solid var(--line); border-radius: var(--radius); padding: 1.75rem; }
        .metrics-header { margin-bottom: 1.25rem; }
        .metrics-header h2 { margin: 0; font-family: Georgia, serif; font-size: 1.75rem; font-weight: 500; }
        .site-info { margin: 0.35rem 0 0; color: var(--muted); font-size: 0.9rem; }
        .site-info code { background: var(--canvas); padding: 0.1rem 0.3rem; border-radius: 0.3rem; }
        .table-responsive { overflow-x: auto; margin-top: 1rem; }
        .metrics-table { width: 100%; border-collapse: collapse; font-size: 0.88rem; text-align: left; }
        .metrics-table th, .metrics-table td { padding: 0.75rem 1rem; border-bottom: 1px solid var(--line); }
        .metrics-table th { background: var(--canvas); font-weight: 700; color: var(--muted); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
        .source-tag { padding: 0.2rem 0.5rem; border-radius: 0.3rem; font-size: 0.75rem; font-weight: 700; text-transform: uppercase; }
        .source-tag--ga4 { background: #e0f2fe; color: #0369a1; }
        .source-tag--search_console { background: #fef3c7; color: #b45309; }
        .panel-loading, .empty-state-box { padding: 3rem 1.5rem; text-align: center; color: var(--muted); }
        .empty-title { font-size: 1.1rem; font-weight: 600; color: var(--ink); margin: 0 0 0.5rem; }
        .empty-desc { max-width: 30rem; margin: 0 auto; line-height: 1.5; font-size: 0.9rem; }
      `}</style>
    </div>
  );
}
