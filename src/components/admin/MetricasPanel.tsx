import React, { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  fetchSiteMetrics,
  listSites,
  triggerSyncMetrics,
  type DailyMetric,
  type Sitio,
  type SyncMetricsResponse,
} from "../../lib/api1";
import {
  PREVIEW_METRICS_BLOGDEV,
  PREVIEW_METRICS_LANDING,
  PREVIEW_SITES,
} from "./editorial/editorial-shared";

type TimeRangeDays = 7 | 30 | 90;
type SourceFilter = "ALL" | "ga4" | "search_console";

export function MetricasPanel() {
  const [sites, setSites] = useState<Sitio[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [offlineMode, setOfflineMode] = useState<boolean>(false);
  const [sitesLoading, setSitesLoading] = useState<boolean>(true);

  // Filtros de tiempo y fuente
  const [timeRange, setTimeRange] = useState<TimeRangeDays>(30);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("ALL");

  // Métricas y estados de red
  const [metrics, setMetrics] = useState<DailyMetric[]>([]);
  const [loadingMetrics, setLoadingMetrics] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncResult, setSyncResult] = useState<SyncMetricsResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 1. Cargar sitios en el montaje inicial
  useEffect(() => {
    let active = true;
    setSitesLoading(true);

    const urlParams = new URLSearchParams(window.location.search);
    const initialSiteParam = urlParams.get("sitio_id");

    listSites()
      .then((res) => {
        if (!active) return;
        setSites(res.items);
        if (res.items.length > 0) {
          const matched =
            res.items.find((s) => s.sitio_id === initialSiteParam || s.slug === initialSiteParam) ??
            res.items.find((s) => s.slug === "blogdev" || s.sitio_id === "32ccad9c-7664-49b9-9b74-c06c6cca03e7") ??
            res.items[0];
          setSelectedSiteId(matched.sitio_id);
        }
      })
      .catch(() => {
        if (!active) return;
        setOfflineMode(true);
        setSites(PREVIEW_SITES);
        const matched =
          PREVIEW_SITES.find((s) => s.sitio_id === initialSiteParam || s.slug === initialSiteParam) ??
          PREVIEW_SITES.find((s) => s.slug === "blogdev" || s.sitio_id === "32ccad9c-7664-49b9-9b74-c06c6cca03e7") ??
          PREVIEW_SITES[0];
        setSelectedSiteId(matched.sitio_id);
      })
      .finally(() => {
        if (active) setSitesLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const currentSite = useMemo(() => sites.find((s) => s.sitio_id === selectedSiteId), [sites, selectedSiteId]);

  // 2. Cargar métricas al cambiar de sitio o periodo temporal
  const loadMetrics = async (siteId: string, days: TimeRangeDays) => {
    if (!siteId) return;
    setLoadingMetrics(true);
    setErrorMessage(null);

    // En modo offline (EC2 en reposo), utilizar datos simulados del sitio
    if (offlineMode) {
      const now = new Date();
      const cutoffDate = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
      const isBlogDev = siteId === "32ccad9c-7664-49b9-9b74-c06c6cca03e7" || siteId === PREVIEW_SITES[0].sitio_id || sites.find((s) => s.sitio_id === siteId)?.slug === "blogdev";
      const baseMetrics = isBlogDev ? PREVIEW_METRICS_BLOGDEV : PREVIEW_METRICS_LANDING;

      // Filtrar métricas por ventana de días
      const filtered = baseMetrics.filter((m) => {
        const mDate = new Date(m.metric_date);
        return mDate >= cutoffDate;
      });

      setMetrics(filtered);
      setLoadingMetrics(false);
      return;
    }

    try {
      const now = new Date();
      const fin = now.toISOString();
      const inicio = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

      const data = await fetchSiteMetrics(siteId, inicio, fin);
      setMetrics(data.metricas);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 404) {
          setMetrics([]);
        } else if (err.status === 401) {
          setErrorMessage("Sesión expirada. Inicia sesión nuevamente para consultar métricas.");
        } else if (err.status === 403) {
          setErrorMessage("No tienes permisos suficientes para consultar las métricas de este sitio.");
        } else if (err.status === 502 || err.status === 503 || err.status === 504) {
          setOfflineMode(true);
          const isBlogDev = siteId === "32ccad9c-7664-49b9-9b74-c06c6cca03e7" || siteId === PREVIEW_SITES[0].sitio_id || sites.find((s) => s.sitio_id === siteId)?.slug === "blogdev";
          setMetrics(isBlogDev ? PREVIEW_METRICS_BLOGDEV : PREVIEW_METRICS_LANDING);
        } else {
          setErrorMessage(err.message || "Error al consultar las métricas del sitio.");
        }
      } else {
        // Fallback local en caso de desconexión
        setOfflineMode(true);
        const isBlogDev = siteId === "32ccad9c-7664-49b9-9b74-c06c6cca03e7" || siteId === PREVIEW_SITES[0].sitio_id || sites.find((s) => s.sitio_id === siteId)?.slug === "blogdev";
        setMetrics(isBlogDev ? PREVIEW_METRICS_BLOGDEV : PREVIEW_METRICS_LANDING);
      }
    } finally {
      setLoadingMetrics(false);
    }
  };

  useEffect(() => {
    if (selectedSiteId) {
      loadMetrics(selectedSiteId, timeRange);
    }
  }, [selectedSiteId, timeRange, offlineMode]);

  // Manejar cambio de sitio
  const handleSiteChange = (newSiteId: string) => {
    setSelectedSiteId(newSiteId);
    setSyncResult(null);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("sitio_id", newSiteId);
        window.history.replaceState({}, "", url.toString());
      } catch {
        // Silencioso en entornos con restricciones de historial
      }
    }
  };

  // Manejar sincronización bajo demanda
  const handleSync = async () => {
    if (!selectedSiteId) return;
    setSyncing(true);
    setSyncResult(null);
    setErrorMessage(null);

    if (offlineMode) {
      // Simulación en modo local sin tocar red
      setTimeout(() => {
        setSyncResult({
          site_id: selectedSiteId,
          start_date: new Date(Date.now() - timeRange * 86400000).toISOString(),
          end_date: new Date().toISOString(),
          total_records: 28,
          details: [
            { source: "ga4", records_synced: 14, status: "OK", error: null },
            { source: "search_console", records_synced: 14, status: "OK", error: null },
          ],
        });
        setSyncing(false);
      }, 700);
      return;
    }

    try {
      const res = await triggerSyncMetrics(selectedSiteId, { source: "all" });
      setSyncResult(res);
      await loadMetrics(selectedSiteId, timeRange);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setErrorMessage("Ya existe una sincronización en curso para este sitio. Espera a que termine.");
        } else if (err.status === 503) {
          setErrorMessage("El servicio de analítica (API 3) no está disponible actualmente.");
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage("Error de red al intentar sincronizar con los proveedores de Google.");
      }
    } finally {
      setSyncing(false);
    }
  };

  // 3. Cálculos de Indicadores y Resúmenes (KPIs)
  const ga4Metrics = useMemo(() => metrics.filter((m) => m.source === "ga4"), [metrics]);
  const gscMetrics = useMemo(() => metrics.filter((m) => m.source === "search_console"), [metrics]);

  const kpis = useMemo(() => {
    // GA4 Totales
    const totalViews = ga4Metrics.reduce((sum, m) => sum + (m.page_views ?? 0), 0);
    const totalUsers = ga4Metrics.reduce((sum, m) => sum + (m.users ?? 0), 0);
    const totalSessions = ga4Metrics.reduce((sum, m) => sum + (m.sessions ?? 0), 0);

    // GSC Totales
    const totalClicks = gscMetrics.reduce((sum, m) => sum + (m.clicks ?? 0), 0);
    const totalImpressions = gscMetrics.reduce((sum, m) => sum + (m.impressions ?? 0), 0);

    const avgCtr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;

    const positions = gscMetrics
      .map((m) => m.average_position)
      .filter((p): p is number => p != null && p > 0);
    const avgPosition = positions.length > 0
      ? positions.reduce((sum, p) => sum + p, 0) / positions.length
      : 0;

    return {
      totalViews,
      totalUsers,
      totalSessions,
      totalClicks,
      totalImpressions,
      avgCtr: avgCtr > 0 ? `${avgCtr.toFixed(2)}%` : "—",
      avgPosition: avgPosition > 0 ? avgPosition.toFixed(1) : "—",
      hasGa4: ga4Metrics.length > 0,
      hasGsc: gscMetrics.length > 0,
    };
  }, [ga4Metrics, gscMetrics]);

  // 4. Preparación de series temporales ordenadas para gráficas
  const sortedDates = useMemo(() => {
    const datesSet = new Set<string>();
    metrics.forEach((m) => datesSet.add(m.metric_date));
    return Array.from(datesSet).sort();
  }, [metrics]);

  const trafficChartData = useMemo(() => {
    return sortedDates.map((d) => {
      const ga4 = ga4Metrics.find((m) => m.metric_date === d);
      return {
        date: d,
        views: ga4?.page_views ?? 0,
        users: ga4?.users ?? 0,
      };
    });
  }, [sortedDates, ga4Metrics]);

  const searchChartData = useMemo(() => {
    return sortedDates.map((d) => {
      const gsc = gscMetrics.find((m) => m.metric_date === d);
      return {
        date: d,
        impressions: gsc?.impressions ?? 0,
        clicks: gsc?.clicks ?? 0,
      };
    });
  }, [sortedDates, gscMetrics]);

  // Filtrado de la tabla detallada
  const filteredTableMetrics = useMemo(() => {
    if (sourceFilter === "ALL") return metrics;
    return metrics.filter((m) => m.source === sourceFilter);
  }, [metrics, sourceFilter]);

  // Helpers para gráficos SVG responsivos
  const maxViews = useMemo(() => Math.max(...trafficChartData.map((d) => d.views), 10), [trafficChartData]);
  const maxImpressions = useMemo(() => Math.max(...searchChartData.map((d) => d.impressions), 50), [searchChartData]);

  return (
    <div className="metricas-panel">
      {/* 1. Banner de demostración local / reposo */}
      {offlineMode && (
        <div
          role="status"
          style={{
            background: "#EFF6FF",
            border: "1px solid #BFDBFE",
            borderRadius: "var(--radius-control)",
            padding: "0.85rem 1.25rem",
            marginBottom: "1rem",
            color: "#1E40AF",
            display: "flex",
            alignItems: "center",
            gap: "0.75rem",
            fontSize: "0.875rem",
          }}
        >
          <span style={{ fontSize: "1.1rem" }} aria-hidden="true">
            ℹ️
          </span>
          <div>
            <strong>Modo de demostración local activo.</strong> La instancia backend en AWS EC2 se encuentra en reposo.
            Se muestran métricas analíticas simuladas para inspección visual sin consultar los servicios externos de Google.
          </div>
        </div>
      )}

      {/* 2. Banner de Alertas / Errores */}
      {errorMessage && (
        <div
          role="alert"
          style={{
            background: "#FEF2F2",
            border: "1px solid #FECACA",
            borderRadius: "var(--radius-control)",
            padding: "0.85rem 1.25rem",
            marginBottom: "1rem",
            color: "#991B1B",
            fontSize: "0.875rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>
            <strong>Aviso de analítica:</strong> {errorMessage}
          </span>
          <button
            type="button"
            className="btn btn--subtle btn--sm"
            onClick={() => setErrorMessage(null)}
          >
            Cerrar
          </button>
        </div>
      )}

      {/* 3. Barra Superior de Control: Selector de Sitio, Filtros Temporales y Sincronización */}
      <div className="card-surface" style={{ padding: "1.25rem", marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          {/* Selector de Sitio */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <div>
              <label htmlFor="site-select" style={{ display: "block", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--text-muted)", fontWeight: 700, marginBottom: "0.25rem" }}>
                Sitio Seleccionado
              </label>
              <select
                id="site-select"
                value={selectedSiteId}
                onChange={(e) => handleSiteChange(e.target.value)}
                disabled={sitesLoading || syncing}
                className="pub-select"
                style={{ fontWeight: 600, minWidth: "240px" }}
              >
                {sites.map((s) => (
                  <option key={s.sitio_id} value={s.sitio_id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
            </div>

            {currentSite && (
              <span
                style={{
                  alignSelf: "flex-end",
                  marginBottom: "4px",
                  padding: "0.3rem 0.65rem",
                  borderRadius: "999px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  background: currentSite.editorial_habilitado ? "#DEF7EC" : "#F3F4F6",
                  color: currentSite.editorial_habilitado ? "#03543F" : "#4B5563",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                }}
              >
                <span>{currentSite.editorial_habilitado ? "●" : "○"}</span>
                <span>{currentSite.nombre}</span>
              </span>
            )}
          </div>

          {/* Filtro de Rango Temporal */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <div style={{ display: "flex", background: "var(--bg-secondary)", padding: "0.2rem", borderRadius: "var(--radius-control)", gap: "0.2rem" }}>
              {[7, 30, 90].map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setTimeRange(days as TimeRangeDays)}
                  style={{
                    padding: "0.35rem 0.75rem",
                    border: 0,
                    borderRadius: "4px",
                    fontSize: "0.775rem",
                    fontWeight: timeRange === days ? 700 : 500,
                    background: timeRange === days ? "var(--bg-surface)" : "transparent",
                    color: timeRange === days ? "var(--brand)" : "var(--text-secondary)",
                    cursor: "pointer",
                    boxShadow: timeRange === days ? "0 1px 2px rgba(0,0,0,0.05)" : "none",
                  }}
                >
                  {days === 7 ? "7 días" : days === 30 ? "30 días" : "90 días"}
                </button>
              ))}
            </div>

            {/* Botón de Sincronización Bajo Demanda */}
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleSync}
              disabled={syncing || !selectedSiteId}
              aria-label="Sincronizar con Google"
              style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.45rem 0.9rem", fontSize: "0.85rem" }}
            >
              <span>{syncing ? "↻" : "⚡"}</span>
              <span>{syncing ? "Actualizando..." : "Actualizar métricas"}</span>
            </button>
          </div>
        </div>

        {/* Alerta de Sincronización Exitosa */}
        {syncResult && (
          <div
            role="status"
            style={{
              marginTop: "1rem",
              padding: "0.75rem 1rem",
              background: "#F0FDF4",
              border: "1px solid #BBF7D0",
              borderRadius: "var(--radius-control)",
              fontSize: "0.85rem",
              color: "#166534",
            }}
          >
            <strong>Sincronización completada exitosamente:</strong> Se procesaron{" "}
            <strong>{syncResult.total_records}</strong> registros analíticos en MongoDB Atlas para el sitio seleccionado.
          </div>
        )}
      </div>

      {/* 4. Bloques de Indicadores KPI (GA4 + Search Console) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem", marginBottom: "1.25rem" }}>
        {/* BLOQUE GOOGLE ANALYTICS 4 */}
        <div className="card-surface" style={{ padding: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#0369A1", fontWeight: 700 }}>
              Google Analytics 4 • Tráfico
            </span>
            <span style={{ fontSize: "0.75rem", background: "#E0F2FE", color: "#0369A1", padding: "0.15rem 0.5rem", borderRadius: "999px", fontWeight: 700 }}>
              {kpis.hasGa4 ? (offlineMode ? "Datos de demostración" : "Datos Activos") : "Sin Datos"}
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem", textAlign: "center" }}>
            <div style={{ padding: "0.75rem 0.5rem", background: "var(--bg-secondary)", borderRadius: "var(--radius-control)" }}>
              <span style={{ display: "block", fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.25rem" }}>Vistas</span>
              <strong style={{ fontSize: "1.45rem", fontFamily: "var(--font-serif)", color: "var(--text-primary)" }}>
                {loadingMetrics ? "..." : kpis.hasGa4 ? kpis.totalViews.toLocaleString("es-MX") : "—"}
              </strong>
            </div>

            <div style={{ padding: "0.75rem 0.5rem", background: "var(--bg-secondary)", borderRadius: "var(--radius-control)" }}>
              <span
                style={{ display: "block", fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.25rem" }}
                title="Suma acumulada de usuarios activos diarios del período (métrica no aditiva entre días)"
              >
                Usuarios Activos (Diarios)
              </span>
              <strong style={{ fontSize: "1.45rem", fontFamily: "var(--font-serif)", color: "var(--text-primary)" }}>
                {loadingMetrics ? "..." : kpis.hasGa4 ? kpis.totalUsers.toLocaleString("es-MX") : "—"}
              </strong>
            </div>

            <div style={{ padding: "0.75rem 0.5rem", background: "var(--bg-secondary)", borderRadius: "var(--radius-control)" }}>
              <span style={{ display: "block", fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "0.25rem" }}>Sesiones</span>
              <strong style={{ fontSize: "1.45rem", fontFamily: "var(--font-serif)", color: "var(--text-primary)" }}>
                {loadingMetrics ? "..." : kpis.hasGa4 ? kpis.totalSessions.toLocaleString("es-MX") : "—"}
              </strong>
            </div>
          </div>
        </div>

        {/* BLOQUE GOOGLE SEARCH CONSOLE */}
        <div className="card-surface" style={{ padding: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#B45309", fontWeight: 700 }}>
              Google Search Console • Búsqueda
            </span>
            <span style={{ fontSize: "0.75rem", background: "#FEF3C7", color: "#B45309", padding: "0.15rem 0.5rem", borderRadius: "999px", fontWeight: 700 }}>
              {kpis.hasGsc ? (offlineMode ? "Datos de demostración" : "Datos Activos") : "Sin Datos"}
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "0.5rem", textAlign: "center" }}>
            <div style={{ padding: "0.75rem 0.25rem", background: "var(--bg-secondary)", borderRadius: "var(--radius-control)" }}>
              <span style={{ display: "block", fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: "0.25rem" }}>Clics</span>
              <strong style={{ fontSize: "1.35rem", fontFamily: "var(--font-serif)", color: "var(--text-primary)" }}>
                {loadingMetrics ? "..." : kpis.hasGsc ? kpis.totalClicks.toLocaleString("es-MX") : "—"}
              </strong>
            </div>

            <div style={{ padding: "0.75rem 0.25rem", background: "var(--bg-secondary)", borderRadius: "var(--radius-control)" }}>
              <span style={{ display: "block", fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: "0.25rem" }}>Impresiones</span>
              <strong style={{ fontSize: "1.35rem", fontFamily: "var(--font-serif)", color: "var(--text-primary)" }}>
                {loadingMetrics ? "..." : kpis.hasGsc ? kpis.totalImpressions.toLocaleString("es-MX") : "—"}
              </strong>
            </div>

            <div style={{ padding: "0.75rem 0.25rem", background: "var(--bg-secondary)", borderRadius: "var(--radius-control)" }}>
              <span style={{ display: "block", fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: "0.25rem" }}>CTR Medio</span>
              <strong style={{ fontSize: "1.35rem", fontFamily: "var(--font-serif)", color: "var(--text-primary)" }}>
                {loadingMetrics ? "..." : kpis.avgCtr}
              </strong>
            </div>

            <div style={{ padding: "0.75rem 0.25rem", background: "var(--bg-secondary)", borderRadius: "var(--radius-control)" }}>
              <span style={{ display: "block", fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: "0.25rem" }}>Posición</span>
              <strong style={{ fontSize: "1.35rem", fontFamily: "var(--font-serif)", color: "var(--text-primary)" }}>
                {loadingMetrics ? "..." : kpis.avgPosition}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Gráficas de Rendimiento (Visualizaciones SVG) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: "1.25rem", marginBottom: "1.25rem" }}>
        {/* GRÁFICA 1: Tráfico (GA4) */}
        <div className="card-surface" style={{ padding: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--text-primary)" }}>
                Evolución de Tráfico (GA4)
              </h3>
              <p style={{ margin: "0.2rem 0 0", fontSize: "0.775rem", color: "var(--text-muted)" }}>
                Vistas de página y usuarios activos por día
              </p>
            </div>
            <div style={{ display: "flex", gap: "0.75rem", fontSize: "0.725rem", fontWeight: 600 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#4A234C" }} />
                Vistas
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#0284C7" }} />
                Usuarios
              </span>
            </div>
          </div>

          {loadingMetrics ? (
            <div style={{ height: "180px", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: "0.85rem" }}>
              Cargando gráfica de tráfico...
            </div>
          ) : trafficChartData.length === 0 ? (
            <div style={{ height: "180px", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: "0.85rem" }}>
              Sin datos de tráfico en este periodo
            </div>
          ) : (
            <div style={{ width: "100%", height: "200px" }}>
              <svg width="100%" height="100%" viewBox="0 0 500 180" preserveAspectRatio="none" style={{ overflow: "visible" }}>
                {/* Escalas numéricas en el eje Y */}
                <text x="8" y="16" fill="#94A3B8" fontSize="10" fontFamily="sans-serif" fontWeight="600">{maxViews}</text>
                <text x="8" y="86" fill="#94A3B8" fontSize="10" fontFamily="sans-serif" fontWeight="600">{Math.round(maxViews / 2)}</text>
                <text x="8" y="156" fill="#94A3B8" fontSize="10" fontFamily="sans-serif" fontWeight="600">0</text>

                {/* Líneas guía horizontales */}
                <line x1="38" y1="20" x2="500" y2="20" stroke="#EAE7EC" strokeDasharray="3 3" />
                <line x1="38" y1="90" x2="500" y2="90" stroke="#EAE7EC" strokeDasharray="3 3" />
                <line x1="38" y1="160" x2="500" y2="160" stroke="#EAE7EC" />

                {/* Polilínea de Vistas de página (#4A234C) */}
                <polyline
                  fill="none"
                  stroke="#4A234C"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={trafficChartData
                    .map((d, i) => {
                      const x = (i / Math.max(trafficChartData.length - 1, 1)) * 450 + 40;
                      const y = 160 - (d.views / maxViews) * 140;
                      return `${x},${y}`;
                    })
                    .join(" ")}
                />

                {/* Polilínea de Usuarios activos (#0284C7) */}
                <polyline
                  fill="none"
                  stroke="#0284C7"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={trafficChartData
                    .map((d, i) => {
                      const x = (i / Math.max(trafficChartData.length - 1, 1)) * 450 + 40;
                      const y = 160 - (d.users / maxViews) * 140;
                      return `${x},${y}`;
                    })
                    .join(" ")}
                />

                {/* Puntos interactivos */}
                {trafficChartData.map((d, i) => {
                  const x = (i / Math.max(trafficChartData.length - 1, 1)) * 450 + 40;
                  const y = 160 - (d.views / maxViews) * 140;
                  return (
                    <circle key={d.date} cx={x} cy={y} r="3" fill="#4A234C">
                      <title>{`${d.date}: ${d.views} vistas, ${d.users} usuarios`}</title>
                    </circle>
                  );
                })}
              </svg>

              {/* Etiquetas de fechas en eje X */}
              {trafficChartData.length > 1 ? (
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.5rem", paddingLeft: "2.5rem", fontSize: "0.7rem", color: "var(--text-muted)" }}>
                  <span>{trafficChartData[0]?.date}</span>
                  {trafficChartData.length > 2 && (
                    <span>{trafficChartData[Math.floor(trafficChartData.length / 2)]?.date}</span>
                  )}
                  <span>{trafficChartData[trafficChartData.length - 1]?.date}</span>
                </div>
              ) : (
                <div style={{ textAlign: "center", marginTop: "0.5rem", fontSize: "0.7rem", color: "var(--text-muted)" }}>
                  <span>{trafficChartData[0]?.date}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* GRÁFICA 2: Búsqueda (Google Search Console) */}
        <div className="card-surface" style={{ padding: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <div>
              <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--text-primary)" }}>
                Rendimiento en Búsqueda (GSC)
              </h3>
              <p style={{ margin: "0.2rem 0 0", fontSize: "0.775rem", color: "var(--text-muted)" }}>
                Impresiones y clics orgánicos desde Google
              </p>
            </div>
            <div style={{ display: "flex", gap: "0.75rem", fontSize: "0.725rem", fontWeight: 600 }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#D97706" }} />
                Impresiones
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#059669" }} />
                Clics
              </span>
            </div>
          </div>

          {loadingMetrics ? (
            <div style={{ height: "180px", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: "0.85rem" }}>
              Cargando gráfica de búsqueda...
            </div>
          ) : searchChartData.length === 0 || kpis.totalImpressions === 0 ? (
            <div style={{ height: "180px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", color: "var(--text-muted)", fontSize: "0.85rem", gap: "0.35rem" }}>
              <p style={{ margin: 0, fontWeight: 600 }}>Sin datos de búsqueda en este período</p>
              <p style={{ margin: 0, fontSize: "0.775rem" }}>Google Search Console registrará consultas cuando el sitio empiece a recibir impresiones orgánicas.</p>
            </div>
          ) : (
            <div style={{ width: "100%", height: "200px" }}>
              <svg width="100%" height="100%" viewBox="0 0 500 180" preserveAspectRatio="none" style={{ overflow: "visible" }}>
                {/* Escalas numéricas en el eje Y */}
                <text x="8" y="16" fill="#94A3B8" fontSize="10" fontFamily="sans-serif" fontWeight="600">{maxImpressions}</text>
                <text x="8" y="86" fill="#94A3B8" fontSize="10" fontFamily="sans-serif" fontWeight="600">{Math.round(maxImpressions / 2)}</text>
                <text x="8" y="156" fill="#94A3B8" fontSize="10" fontFamily="sans-serif" fontWeight="600">0</text>

                {/* Líneas guía horizontales */}
                <line x1="38" y1="20" x2="500" y2="20" stroke="#EAE7EC" strokeDasharray="3 3" />
                <line x1="38" y1="90" x2="500" y2="90" stroke="#EAE7EC" strokeDasharray="3 3" />
                <line x1="38" y1="160" x2="500" y2="160" stroke="#EAE7EC" />

                {/* Barras de Clics (#059669) */}
                {searchChartData.map((d, i) => {
                  const x = (i / Math.max(searchChartData.length - 1, 1)) * 450 + 37;
                  const barHeight = Math.max((d.clicks / (maxImpressions * 0.2)) * 140, 2);
                  return (
                    <rect
                      key={`bar-${d.date}`}
                      x={x - 3}
                      y={160 - Math.min(barHeight, 140)}
                      width="6"
                      height={Math.min(barHeight, 140)}
                      fill="#059669"
                      rx="1"
                    >
                      <title>{`${d.date}: ${d.clicks} clics`}</title>
                    </rect>
                  );
                })}

                {/* Polilínea de Impresiones (#D97706) */}
                <polyline
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={searchChartData
                    .map((d, i) => {
                      const x = (i / Math.max(searchChartData.length - 1, 1)) * 450 + 40;
                      const y = 160 - (d.impressions / maxImpressions) * 140;
                      return `${x},${y}`;
                    })
                    .join(" ")}
                />

                {/* Puntos interactivos de impresiones */}
                {searchChartData.map((d, i) => {
                  const x = (i / Math.max(searchChartData.length - 1, 1)) * 450 + 40;
                  const y = 160 - (d.impressions / maxImpressions) * 140;
                  return (
                    <circle key={d.date} cx={x} cy={y} r="3" fill="#D97706">
                      <title>{`${d.date}: ${d.impressions} impresiones, ${d.clicks} clics`}</title>
                    </circle>
                  );
                })}
              </svg>

              {/* Fechas en eje X */}
              {searchChartData.length > 1 ? (
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.5rem", paddingLeft: "2.5rem", fontSize: "0.7rem", color: "var(--text-muted)" }}>
                  <span>{searchChartData[0]?.date}</span>
                  {searchChartData.length > 2 && (
                    <span>{searchChartData[Math.floor(searchChartData.length / 2)]?.date}</span>
                  )}
                  <span>{searchChartData[searchChartData.length - 1]?.date}</span>
                </div>
              ) : (
                <div style={{ textAlign: "center", marginTop: "0.5rem", fontSize: "0.7rem", color: "var(--text-muted)" }}>
                  <span>{searchChartData[0]?.date}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 6. Tabla Cronológica Detallada con Filtro por Fuente */}
      <div className="card-surface" style={{ padding: "1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.75rem" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: "var(--text-primary)" }}>
              Historial de métricas
            </h3>
            <p style={{ margin: "0.2rem 0 0", fontSize: "0.8rem", color: "var(--text-muted)" }}>
              {offlineMode
                ? `${filteredTableMetrics.length} registros de ejemplo para previsualización local`
                : `${filteredTableMetrics.length} registros cronológicos almacenados en MongoDB Atlas`}
            </p>
          </div>

          <div style={{ display: "flex", gap: "0.4rem" }}>
            <button
              type="button"
              className={`btn btn--sm ${sourceFilter === "ALL" ? "btn--primary" : "btn--outline"}`}
              onClick={() => setSourceFilter("ALL")}
            >
              Todas ({metrics.length})
            </button>
            <button
              type="button"
              className={`btn btn--sm ${sourceFilter === "ga4" ? "btn--primary" : "btn--outline"}`}
              onClick={() => setSourceFilter("ga4")}
            >
              Solo GA4 ({ga4Metrics.length})
            </button>
            <button
              type="button"
              className={`btn btn--sm ${sourceFilter === "search_console" ? "btn--primary" : "btn--outline"}`}
              onClick={() => setSourceFilter("search_console")}
            >
              Solo Search Console ({gscMetrics.length})
            </button>
          </div>
        </div>

        {loadingMetrics ? (
          <div style={{ padding: "3rem 1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
            <div className="pub-spinner" style={{ margin: "0 auto 0.5rem" }} />
            <p style={{ fontSize: "0.85rem" }}>Consultando métricas en API 1 / API 3...</p>
          </div>
        ) : filteredTableMetrics.length === 0 ? (
          <div style={{ padding: "3rem 1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
            <p style={{ fontSize: "1rem", fontWeight: 600, color: "var(--text-primary)", margin: "0 0 0.5rem" }}>
              Sin registros en el rango consultado
            </p>
            <p style={{ fontSize: "0.85rem", maxWidth: "26rem", margin: "0 auto 1rem", lineHeight: 1.5 }}>
              No se han sincronizado eventos para este sitio en los últimos {timeRange} días. Utiliza el botón superior para sincronizar con Google.
            </p>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={handleSync}
              disabled={syncing}
            >
              {syncing ? "Sincronizando..." : "Sincronizar métricas ahora"}
            </button>
          </div>
        ) : (
          <div className="table-responsive" style={{ overflowX: "auto" }}>
            <table className="metrics-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--bg-secondary)" }}>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "left", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Fecha</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "left", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Fuente</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "right", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Usuarios</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "right", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Sesiones</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "right", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Vistas</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "right", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Clics</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "right", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Impresiones</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "right", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>CTR</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "right", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Posición</th>
                </tr>
              </thead>
              <tbody>
                {filteredTableMetrics.map((m, idx) => (
                  <tr
                    key={`${m.metric_date}-${m.source}-${idx}`}
                    style={{ borderBottom: "1px solid var(--border-subtle)" }}
                  >
                    <td style={{ padding: "0.65rem 0.85rem", fontWeight: 600 }}>
                      <code>{m.metric_date}</code>
                    </td>
                    <td style={{ padding: "0.65rem 0.85rem" }}>
                      <span
                        style={{
                          padding: "0.2rem 0.5rem",
                          borderRadius: "4px",
                          fontSize: "0.7rem",
                          fontWeight: 700,
                          background: m.source === "ga4" ? "#E0F2FE" : "#FEF3C7",
                          color: m.source === "ga4" ? "#0369A1" : "#B45309",
                          textTransform: "uppercase",
                        }}
                      >
                        {m.source === "ga4" ? "GA4" : "Search Console"}
                      </span>
                    </td>
                    <td style={{ padding: "0.65rem 0.85rem", textAlign: "right" }}>{m.users != null ? m.users.toLocaleString("es-MX") : "—"}</td>
                    <td style={{ padding: "0.65rem 0.85rem", textAlign: "right" }}>{m.sessions != null ? m.sessions.toLocaleString("es-MX") : "—"}</td>
                    <td style={{ padding: "0.65rem 0.85rem", textAlign: "right", fontWeight: 600 }}>{m.page_views != null ? m.page_views.toLocaleString("es-MX") : "—"}</td>
                    <td style={{ padding: "0.65rem 0.85rem", textAlign: "right", fontWeight: 600 }}>{m.clicks != null ? m.clicks.toLocaleString("es-MX") : "—"}</td>
                    <td style={{ padding: "0.65rem 0.85rem", textAlign: "right" }}>{m.impressions != null ? m.impressions.toLocaleString("es-MX") : "—"}</td>
                    <td style={{ padding: "0.65rem 0.85rem", textAlign: "right" }}>{m.click_through_rate != null ? `${(m.click_through_rate * 100).toFixed(1)}%` : "—"}</td>
                    <td style={{ padding: "0.65rem 0.85rem", textAlign: "right" }}>{m.average_position != null ? m.average_position.toFixed(1) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <style>{`
        .metricas-panel {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }
      `}</style>
    </div>
  );
}
