import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ApiError,
  fetchActivities,
  generateIdempotencyKey,
  getConstruction,
  getDeployment,
  listSites,
  requestConstruction,
  requestDeployment,
  type ActividadItem,
  type OrdenDespliegue,
  type Sitio,
  type SolicitudConstruccion,
} from "../../lib/api1";
import {
  formatDate,
  PREVIEW_ACTIVITIES_BLOGDEV,
  PREVIEW_ACTIVITIES_LANDING,
  PREVIEW_CONSTRUCTIONS_BLOGDEV,
  PREVIEW_CONSTRUCTIONS_LANDING,
  PREVIEW_DEPLOYMENTS_BLOGDEV,
  PREVIEW_DEPLOYMENTS_LANDING,
  PREVIEW_SITES,
} from "./editorial/editorial-shared";

type HistoryFilter = "ALL" | "DEPLOY" | "BUILD";
type DemoScenario = "SUCCESS" | "IN_PROGRESS" | "FAILED" | "EMPTY";

const MAX_POLL_ITERATIONS = 90; // 90 * 2000ms = 180s (3 minutos)
const MAX_CONSECUTIVE_NETWORK_ERRORS = 3;

interface DesplieguePanelProps {
  pollingInterval?: number;
}

export function DesplieguePanel({ pollingInterval = 2000 }: DesplieguePanelProps = {}) {
  const [sites, setSites] = useState<Sitio[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [sitesLoading, setSitesLoading] = useState<boolean>(true);
  const [offlineMode, setOfflineMode] = useState<boolean>(false);

  // Estados de despliegue actual y construcción
  const [activeConstruction, setActiveConstruction] = useState<SolicitudConstruccion | null>(null);
  const [activeDeployment, setActiveDeployment] = useState<OrdenDespliegue | null>(null);

  // Historial de actividad
  const [historyItems, setHistoryItems] = useState<ActividadItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("ALL");

  // Control de ejecución y confirmación
  const [showConfirmModal, setShowConfirmModal] = useState<boolean>(false);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [executionStep, setExecutionStep] = useState<"IDLE" | "BUILDING" | "DEPLOYING" | "COMPLETED" | "FAILED">("IDLE");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Escenario de demostración local
  const [demoScenario, setDemoScenario] = useState<DemoScenario>("SUCCESS");

  const mountedRef = useRef<boolean>(true);
  const activePollingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeOperationIdRef = useRef<string | null>(null);
  const activeDeployIdempotencyKeyRef = useRef<string | null>(null);

  const cleanupPolling = () => {
    if (activePollingTimeoutRef.current) {
      clearTimeout(activePollingTimeoutRef.current);
      activePollingTimeoutRef.current = null;
    }
    activeOperationIdRef.current = null;
    activeDeployIdempotencyKeyRef.current = null;
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupPolling();
    };
  }, []);

  // 1. Cargar sitios en el montaje inicial
  useEffect(() => {
    let active = true;
    setSitesLoading(true);

    const urlParams = new URLSearchParams(window.location.search);
    const initialSiteParam = urlParams.get("sitio_id");
    if (urlParams.get("modal") === "confirm") {
      setShowConfirmModal(true);
    }

    listSites()
      .then((res) => {
        if (!active) return;
        setSites(res.items);
        if (res.items.length > 0) {
          const matched = res.items.find((s) => s.sitio_id === initialSiteParam) ?? res.items[0];
          setSelectedSiteId(matched.sitio_id);
        }
      })
      .catch(() => {
        if (!active) return;
        setOfflineMode(true);
        setSites(PREVIEW_SITES);
        const matched = PREVIEW_SITES.find((s) => s.sitio_id === initialSiteParam) ?? PREVIEW_SITES[0];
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

  // 2. Cargar estado y registros de actividad para el sitio seleccionado
  const loadSiteDeploymentState = async (siteId: string) => {
    if (!siteId) return;
    cleanupPolling();
    setLoadingHistory(true);
    setErrorMessage(null);

    if (offlineMode) {
      const isBlogDev = siteId === PREVIEW_SITES[0].sitio_id;
      if (demoScenario === "SUCCESS") {
        setActiveConstruction(isBlogDev ? PREVIEW_CONSTRUCTIONS_BLOGDEV[0] : PREVIEW_CONSTRUCTIONS_LANDING[0]);
        setActiveDeployment(isBlogDev ? PREVIEW_DEPLOYMENTS_BLOGDEV[0] : PREVIEW_DEPLOYMENTS_LANDING[0]);
        setHistoryItems(isBlogDev ? PREVIEW_ACTIVITIES_BLOGDEV : PREVIEW_ACTIVITIES_LANDING);
        setExecutionStep("COMPLETED");
      } else if (demoScenario === "IN_PROGRESS") {
        setActiveConstruction({
          solicitud_id: "demo-build-in-progress",
          sitio_id: siteId,
          revision_sitio: currentSite?.revision_actual ?? 14,
          estado: "GENERADA",
          artefacto_id: "art-demo-ssg-build",
          checksum_artefacto: "1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef",
          creado_en: new Date(Date.now() - 30000).toISOString(),
        });
        setActiveDeployment({
          orden_id: "demo-order-in-progress",
          solicitud_id: "demo-build-in-progress",
          sitio_id: siteId,
          revision_sitio: currentSite?.revision_actual ?? 14,
          estado: "EN_PROCESO",
          despliegue_externo_id: "dpl_vercel_in_progress",
          creado_en: new Date().toISOString(),
        });
        setHistoryItems(isBlogDev ? PREVIEW_ACTIVITIES_BLOGDEV : PREVIEW_ACTIVITIES_LANDING);
        setExecutionStep("DEPLOYING");
      } else if (demoScenario === "FAILED") {
        setActiveConstruction({
          solicitud_id: "demo-build-failed",
          sitio_id: siteId,
          revision_sitio: currentSite?.revision_actual ?? 14,
          estado: "FALLIDA",
          ultimo_error: "Error en compilación Astro SSG: no se pudo resolver el módulo de estilos.",
          creado_en: new Date(Date.now() - 60000).toISOString(),
        });
        setActiveDeployment(null);
        setHistoryItems(isBlogDev ? PREVIEW_ACTIVITIES_BLOGDEV : PREVIEW_ACTIVITIES_LANDING);
        setExecutionStep("FAILED");
      } else if (demoScenario === "EMPTY") {
        setActiveConstruction(null);
        setActiveDeployment(null);
        setHistoryItems([]);
        setExecutionStep("IDLE");
      }
      setLoadingHistory(false);
      return;
    }

    try {
      const actRes = await fetchActivities({ sitio_id: siteId, modulo: "DESPLIEGUE", limit: 30 });
      setHistoryItems(actRes.items);

      // Si hay actividad reciente de orden de despliegue, consultar su estado
      const lastDeployActivity = actRes.items.find((a) => a.tipo_accion === "DESPLIEGUE_SOLICITADO");
      if (lastDeployActivity?.recurso_id) {
        try {
          const deployOrder = await getDeployment(lastDeployActivity.recurso_id);
          setActiveDeployment(deployOrder);
          if (deployOrder.solicitud_id) {
            const construction = await getConstruction(deployOrder.solicitud_id);
            setActiveConstruction(construction);
          }
          if (deployOrder.estado === "PENDIENTE" || deployOrder.estado === "EN_PROCESO") {
            const resumeOpId = `resume-${deployOrder.orden_id}`;
            activeOperationIdRef.current = resumeOpId;
            setIsExecuting(true);
            setExecutionStep("DEPLOYING");
            pollDeployment(deployOrder.orden_id, deployOrder.solicitud_id, siteId, resumeOpId, 0);
          }
        } catch {
          // Si no se puede obtener el detalle específico, se conserva la información de actividad
        }
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setErrorMessage("Sesión expirada. Inicia sesión para supervisar el despliegue.");
        } else if (err.status === 403) {
          setErrorMessage("No tienes permisos suficientes para supervisar este sitio.");
        } else if (err.status === 502 || err.status === 503 || err.status === 504) {
          setOfflineMode(true);
          const isBlogDev = siteId === PREVIEW_SITES[0].sitio_id;
          setActiveConstruction(isBlogDev ? PREVIEW_CONSTRUCTIONS_BLOGDEV[0] : PREVIEW_CONSTRUCTIONS_LANDING[0]);
          setActiveDeployment(isBlogDev ? PREVIEW_DEPLOYMENTS_BLOGDEV[0] : PREVIEW_DEPLOYMENTS_LANDING[0]);
          setHistoryItems(isBlogDev ? PREVIEW_ACTIVITIES_BLOGDEV : PREVIEW_ACTIVITIES_LANDING);
        } else {
          setErrorMessage(err.message || "Error al consultar el historial de despliegue.");
        }
      } else {
        setOfflineMode(true);
        const isBlogDev = siteId === PREVIEW_SITES[0].sitio_id;
        setActiveConstruction(isBlogDev ? PREVIEW_CONSTRUCTIONS_BLOGDEV[0] : PREVIEW_CONSTRUCTIONS_LANDING[0]);
        setActiveDeployment(isBlogDev ? PREVIEW_DEPLOYMENTS_BLOGDEV[0] : PREVIEW_DEPLOYMENTS_LANDING[0]);
        setHistoryItems(isBlogDev ? PREVIEW_ACTIVITIES_BLOGDEV : PREVIEW_ACTIVITIES_LANDING);
      }
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (selectedSiteId) {
      loadSiteDeploymentState(selectedSiteId);
    }
  }, [selectedSiteId, offlineMode, demoScenario]);

  // 3. Manejo de cambio de sitio
  const handleSiteChange = (newSiteId: string) => {
    cleanupPolling();
    setIsExecuting(false);
    setExecutionStep("IDLE");
    setSelectedSiteId(newSiteId);
    setErrorMessage(null);
    setSuccessMessage(null);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("sitio_id", newSiteId);
        window.history.replaceState({}, "", url.toString());
      } catch {
        // Silencioso
      }
    }
  };

  // 4. Utilidades y Polling asíncrono controlado
  const refreshHistory = (sitioId: string) => {
    fetchActivities({ sitio_id: sitioId, modulo: "DESPLIEGUE", limit: 30 })
      .then((res) => {
        if (mountedRef.current) {
          setHistoryItems(res.items);
        }
      })
      .catch(() => {});
  };

  const handleApiError = (err: unknown, defaultMessage: string) => {
    const apiErr =
      err instanceof ApiError
        ? err
        : typeof err === "object" && err !== null && "status" in err
          ? (err as ApiError)
          : null;

    if (apiErr) {
      if (apiErr.status === 409) {
        setErrorMessage(
          apiErr.code === "DESPLIEGUE_EN_CURSO" || apiErr.message?.includes("DESPLIEGUE_EN_CURSO")
            ? "Ya existe un despliegue en curso o la revisión indicada no está lista para publicar."
            : apiErr.message || "Conflicto de concurrencia: Ya existe un despliegue en curso."
        );
      } else if (apiErr.status === 401) {
        setErrorMessage("Sesión expirada. Inicia sesión nuevamente para desplegar.");
      } else if (apiErr.status === 403) {
        setErrorMessage("No tienes permisos suficientes para autorizar el despliegue.");
      } else {
        setErrorMessage(apiErr.message || defaultMessage);
      }
    } else if (err instanceof Error) {
      setErrorMessage(err.message || defaultMessage);
    } else {
      setErrorMessage(defaultMessage);
    }
  };

  // 4a. Polling de orden de despliegue en API 1
  const pollDeployment = (
    ordenId: string,
    solicitudId: string,
    sitioId: string,
    operationId: string,
    consecutiveErrors = 0,
    pollIteration = 0
  ) => {
    activePollingTimeoutRef.current = setTimeout(async () => {
      if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;

      try {
        const deploy = await getDeployment(ordenId);
        if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;

        setActiveDeployment(deploy);

        if (deploy.estado === "DESPLEGADA") {
          cleanupPolling();
          setIsExecuting(false);
          setExecutionStep("COMPLETED");
          setSuccessMessage(`Sitio desplegado exitosamente en Vercel.`);
          refreshHistory(sitioId);
        } else if (deploy.estado === "FALLIDA") {
          cleanupPolling();
          setIsExecuting(false);
          setExecutionStep("FAILED");
          setErrorMessage(deploy.ultimo_error || "El despliegue falló durante la publicación.");
        } else if (deploy.estado === "PENDIENTE" || deploy.estado === "EN_PROCESO") {
          if (pollIteration >= MAX_POLL_ITERATIONS) {
            cleanupPolling();
            setIsExecuting(false);
            setExecutionStep("FAILED");
            setErrorMessage("Tiempo de espera agotado durante la publicación en Vercel.");
            return;
          }
          pollDeployment(ordenId, solicitudId, sitioId, operationId, 0, pollIteration + 1);
        } else {
          cleanupPolling();
          setIsExecuting(false);
          setExecutionStep("FAILED");
          setErrorMessage(`Estado desconocido de despliegue recibido: ${deploy.estado}`);
        }
      } catch (err: unknown) {
        if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;
        if (consecutiveErrors < MAX_CONSECUTIVE_NETWORK_ERRORS) {
          pollDeployment(ordenId, solicitudId, sitioId, operationId, consecutiveErrors + 1, pollIteration);
        } else {
          cleanupPolling();
          setIsExecuting(false);
          setExecutionStep("FAILED");
          handleApiError(err, "Error de conexión durante el seguimiento del despliegue.");
        }
      }
    }, pollingInterval);
  };

  // 4b. Proceder a solicitar despliegue únicamente cuando la construcción esté GENERADA con artefacto válido
  const proceedToDeploy = async (
    constr: SolicitudConstruccion,
    sitioId: string,
    revisionSitio: number,
    operationId: string
  ) => {
    if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;

    if (constr.estado !== "GENERADA") {
      cleanupPolling();
      setIsExecuting(false);
      setExecutionStep("FAILED");
      setErrorMessage(`No se puede desplegar una compilación en estado ${constr.estado}.`);
      return;
    }

    if (!constr.artefacto_id || !constr.checksum_artefacto) {
      cleanupPolling();
      setIsExecuting(false);
      setExecutionStep("FAILED");
      setErrorMessage("La compilación no generó un artefacto válido con checksum para desplegar.");
      return;
    }

    setExecutionStep("DEPLOYING");

    let deployRes: OrdenDespliegue;
    try {
      deployRes = await requestDeployment(
        sitioId,
        constr.solicitud_id,
        revisionSitio,
        activeDeployIdempotencyKeyRef.current ?? undefined
      );
    } catch (err: unknown) {
      if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;
      cleanupPolling();
      setIsExecuting(false);
      setExecutionStep("FAILED");
      handleApiError(err, "Error al procesar la solicitud de despliegue.");
      return;
    }

    if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;
    setActiveDeployment(deployRes);

    if (deployRes.estado === "DESPLEGADA") {
      cleanupPolling();
      setIsExecuting(false);
      setExecutionStep("COMPLETED");
      setSuccessMessage(`Sitio desplegado exitosamente en Vercel.`);
      refreshHistory(sitioId);
    } else if (deployRes.estado === "FALLIDA") {
      cleanupPolling();
      setIsExecuting(false);
      setExecutionStep("FAILED");
      setErrorMessage(deployRes.ultimo_error || "El despliegue falló durante la publicación.");
    } else if (deployRes.estado === "PENDIENTE" || deployRes.estado === "EN_PROCESO") {
      // Estado PENDIENTE o EN_PROCESO: iniciar seguimiento de la orden de despliegue
      pollDeployment(deployRes.orden_id, constr.solicitud_id, sitioId, operationId, 0, 0);
    } else {
      cleanupPolling();
      setIsExecuting(false);
      setExecutionStep("FAILED");
      setErrorMessage(`Estado desconocido de despliegue recibido: ${deployRes.estado}`);
    }
  };

  // 4c. Polling de solicitud de construcción en API 1
  const pollConstruction = (
    solicitudId: string,
    sitioId: string,
    revisionSitio: number,
    operationId: string,
    consecutiveErrors = 0,
    pollIteration = 0
  ) => {
    activePollingTimeoutRef.current = setTimeout(async () => {
      if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;

      try {
        const constr = await getConstruction(solicitudId);
        if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;

        setActiveConstruction(constr);

        if (constr.estado === "GENERADA") {
          await proceedToDeploy(constr, sitioId, revisionSitio, operationId);
        } else if (constr.estado === "FALLIDA") {
          cleanupPolling();
          setIsExecuting(false);
          setExecutionStep("FAILED");
          setErrorMessage(constr.ultimo_error || "La compilación SSG en API 2 falló.");
        } else if (constr.estado === "PENDIENTE" || constr.estado === "EN_PROCESO") {
          if (pollIteration >= MAX_POLL_ITERATIONS) {
            cleanupPolling();
            setIsExecuting(false);
            setExecutionStep("FAILED");
            setErrorMessage("Tiempo de espera agotado durante la compilación en API 2.");
            return;
          }
          pollConstruction(solicitudId, sitioId, revisionSitio, operationId, 0, pollIteration + 1);
        } else {
          cleanupPolling();
          setIsExecuting(false);
          setExecutionStep("FAILED");
          setErrorMessage(`Estado desconocido de compilación recibido: ${constr.estado}`);
        }
      } catch (err: unknown) {
        if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;
        if (consecutiveErrors < MAX_CONSECUTIVE_NETWORK_ERRORS) {
          pollConstruction(solicitudId, sitioId, revisionSitio, operationId, consecutiveErrors + 1, pollIteration);
        } else {
          cleanupPolling();
          setIsExecuting(false);
          setExecutionStep("FAILED");
          handleApiError(err, "Error de conexión durante la compilación en API 2.");
        }
      }
    }, pollingInterval);
  };

  // 5. Iniciar ejecución del despliegue (Confirmado por el usuario)
  const handleConfirmDeploy = async () => {
    if (!currentSite || isExecuting || isDeployLocked) return;
    cleanupPolling();
    setShowConfirmModal(false);
    setIsExecuting(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    setExecutionStep("BUILDING");

    if (offlineMode) {
      // Simulación local segura sin llamadas a red
      const timeout1 = setTimeout(() => {
        if (!mountedRef.current) return;
        setExecutionStep("DEPLOYING");
        setActiveConstruction({
          solicitud_id: "demo-build-auto",
          sitio_id: currentSite.sitio_id,
          revision_sitio: currentSite.revision_actual,
          estado: "GENERADA",
          artefacto_id: `art-${currentSite.slug}-v${currentSite.revision_actual}`,
          checksum_artefacto: "abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
          creado_en: new Date().toISOString(),
        });

        const timeout2 = setTimeout(() => {
          if (!mountedRef.current) return;
          setExecutionStep("COMPLETED");
          setIsExecuting(false);
          setActiveDeployment({
            orden_id: "demo-order-auto",
            solicitud_id: "demo-build-auto",
            sitio_id: currentSite.sitio_id,
            revision_sitio: currentSite.revision_actual,
            estado: "DESPLEGADA",
            despliegue_externo_id: `dpl_${currentSite.slug}_simulated_ready`,
            destino_activado: currentSite.url_publica || `https://${currentSite.slug}.vercel.app`,
            creado_en: new Date().toISOString(),
          });
          setSuccessMessage(`Despliegue simulado exitosamente para ${currentSite.nombre} (Revisión ${currentSite.revision_actual}).`);
        }, 1200);
        activePollingTimeoutRef.current = timeout2;
      }, 1000);
      activePollingTimeoutRef.current = timeout1;
      return;
    }

    let operationId: string;
    let deployIdempotencyKey: string;
    try {
      operationId = generateIdempotencyKey();
      deployIdempotencyKey = generateIdempotencyKey();
    } catch {
      cleanupPolling();
      setIsExecuting(false);
      setExecutionStep("FAILED");
      setErrorMessage("Entorno no seguro: No es posible generar claves criptográficas de idempotencia.");
      return;
    }

    activeOperationIdRef.current = operationId;
    activeDeployIdempotencyKeyRef.current = deployIdempotencyKey;

    try {
      // Paso 1: Solicitar Construcción SSG en API 2 (a través de API 1)
      const buildRes = await requestConstruction(currentSite.sitio_id, currentSite.revision_actual);
      if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;

      setActiveConstruction(buildRes);

      if (buildRes.estado === "GENERADA") {
        await proceedToDeploy(buildRes, currentSite.sitio_id, currentSite.revision_actual, operationId);
      } else if (buildRes.estado === "FALLIDA") {
        cleanupPolling();
        setIsExecuting(false);
        setExecutionStep("FAILED");
        setErrorMessage(buildRes.ultimo_error || "La compilación SSG falló.");
      } else if (buildRes.estado === "PENDIENTE" || buildRes.estado === "EN_PROCESO") {
        // Estado PENDIENTE o EN_PROCESO: iniciar polling hasta GENERADA
        pollConstruction(buildRes.solicitud_id, currentSite.sitio_id, currentSite.revision_actual, operationId, 0, 0);
      } else {
        cleanupPolling();
        setIsExecuting(false);
        setExecutionStep("FAILED");
        setErrorMessage(`Estado desconocido de compilación recibido: ${buildRes.estado}`);
      }
    } catch (err: unknown) {
      if (!mountedRef.current || activeOperationIdRef.current !== operationId) return;
      cleanupPolling();
      setIsExecuting(false);
      setExecutionStep("FAILED");
      handleApiError(err, "Error de conexión al comunicar con API 1.");
    }
  };

  // 6. Filtrado del historial
  const filteredHistory = useMemo(() => {
    if (historyFilter === "ALL") return historyItems;
    if (historyFilter === "DEPLOY") return historyItems.filter((h) => h.tipo_accion === "DESPLIEGUE_SOLICITADO");
    return historyItems.filter((h) => h.tipo_accion === "CONSTRUCCION_SOLICITADA");
  }, [historyItems, historyFilter]);

  const deployCount = useMemo(() => historyItems.filter((h) => h.tipo_accion === "DESPLIEGUE_SOLICITADO").length, [historyItems]);
  const buildCount = useMemo(() => historyItems.filter((h) => h.tipo_accion === "CONSTRUCCION_SOLICITADA").length, [historyItems]);

  const isDeployLocked =
    currentSite?.despliegue_bloqueado_por != null ||
    isExecuting ||
    activeDeployment?.estado === "PENDIENTE" ||
    activeDeployment?.estado === "EN_PROCESO" ||
    activeConstruction?.estado === "PENDIENTE" ||
    activeConstruction?.estado === "EN_PROCESO";

  return (
    <div className="despliegue-panel">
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
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "0.75rem",
            fontSize: "0.875rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <span style={{ fontSize: "1.1rem" }} aria-hidden="true">
              ℹ️
            </span>
            <div>
              <strong>Modo de demostración local activo.</strong> La instancia backend en AWS EC2 se encuentra en reposo.
              Los datos mostrados corresponden a registros simulados para supervisión de la interfaz sin mutaciones en producción.
            </div>
          </div>

          {/* Selector de escenario para pruebas visuales en modo local */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#1E40AF" }}>Escenario:</span>
            <button
              type="button"
              className={`btn btn--sm ${demoScenario === "SUCCESS" ? "btn--primary" : "btn--subtle"}`}
              style={{ fontSize: "0.725rem", padding: "0.2rem 0.5rem" }}
              onClick={() => setDemoScenario("SUCCESS")}
            >
              Éxito
            </button>
            <button
              type="button"
              className={`btn btn--sm ${demoScenario === "IN_PROGRESS" ? "btn--primary" : "btn--subtle"}`}
              style={{ fontSize: "0.725rem", padding: "0.2rem 0.5rem" }}
              onClick={() => setDemoScenario("IN_PROGRESS")}
            >
              En curso
            </button>
            <button
              type="button"
              className={`btn btn--sm ${demoScenario === "FAILED" ? "btn--primary" : "btn--subtle"}`}
              style={{ fontSize: "0.725rem", padding: "0.2rem 0.5rem" }}
              onClick={() => setDemoScenario("FAILED")}
            >
              Fallo
            </button>
            <button
              type="button"
              className={`btn btn--sm ${demoScenario === "EMPTY" ? "btn--primary" : "btn--subtle"}`}
              style={{ fontSize: "0.725rem", padding: "0.2rem 0.5rem" }}
              onClick={() => setDemoScenario("EMPTY")}
            >
              Vacío
            </button>
          </div>
        </div>
      )}

      {/* 2. Banner de Error */}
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
            <strong>Aviso de despliegue:</strong> {errorMessage}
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

      {/* 3. Banner de Éxito */}
      {successMessage && (
        <div
          role="status"
          style={{
            background: "#F0FDF4",
            border: "1px solid #BBF7D0",
            borderRadius: "var(--radius-control)",
            padding: "0.85rem 1.25rem",
            marginBottom: "1rem",
            color: "#166534",
            fontSize: "0.875rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>
            <strong>Resultado:</strong> {successMessage}
          </span>
          <button
            type="button"
            className="btn btn--subtle btn--sm"
            onClick={() => setSuccessMessage(null)}
          >
            Cerrar
          </button>
        </div>
      )}

      {/* 4. Barra Superior de Control: Selector de Sitio, Detalles y Disparador */}
      <div className="card-surface" style={{ padding: "1.25rem", marginBottom: "1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
          {/* Selector de Sitio */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <div>
              <label
                htmlFor="deploy-site-select"
                style={{
                  display: "block",
                  fontSize: "0.75rem",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "var(--text-muted)",
                  fontWeight: 700,
                  marginBottom: "0.25rem",
                }}
              >
                Sitio Seleccionado
              </label>
              <select
                id="deploy-site-select"
                value={selectedSiteId}
                onChange={(e) => handleSiteChange(e.target.value)}
                disabled={sitesLoading || isExecuting}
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
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", alignSelf: "flex-end", marginBottom: "4px" }}>
                <span
                  style={{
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

                <span
                  style={{
                    padding: "0.3rem 0.65rem",
                    borderRadius: "999px",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    background: "var(--bg-secondary)",
                    color: "var(--brand)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  Rev. {currentSite.revision_actual}
                </span>

                {currentSite.url_publica && (
                  <a
                    href={currentSite.url_publica}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--subtle btn--sm"
                    style={{ fontSize: "0.75rem", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
                  >
                    <span>Ver en producción</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Indicador de Despliegue Automático */}
          <div>
            <span
              className="pub-status-pill pub-status-pill--publicada"
              style={{ fontSize: "0.825rem", padding: "0.35rem 0.85rem" }}
            >
              <span className="status-dot" aria-hidden="true" />
              <span>Publicación automática activa</span>
            </span>
          </div>
        </div>

        {/* Opciones avanzadas de recuperación */}
        <details
          className="deploy-recovery-options"
          style={{
            marginTop: "1rem",
            paddingTop: "0.75rem",
            borderTop: "1px solid var(--border-subtle)",
          }}
        >
          <summary
            style={{
              fontSize: "0.825rem",
              color: "var(--text-muted)",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Opciones de recuperación (Re-despliegue manual forzado)
          </summary>
          <div
            style={{
              marginTop: "0.75rem",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "1rem",
              background: "var(--bg-secondary)",
              padding: "0.85rem 1rem",
              borderRadius: "var(--radius-control)",
            }}
          >
            <p style={{ margin: 0, fontSize: "0.825rem", color: "var(--text-secondary)", maxWidth: "34rem" }}>
              El CMS publica automáticamente tus cambios al editar o publicar un artículo. Utiliza esta opción únicamente para forzar la re-compilación completa y re-sincronización de tu sitio en Vercel.
            </p>
            <button
              type="button"
              className="btn btn--secondary"
              aria-label="Ejecutar despliegue"
              onClick={() => setShowConfirmModal(true)}
              disabled={isDeployLocked || !currentSite}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
                padding: "0.4rem 0.85rem",
                fontSize: "0.825rem",
              }}
            >
              <span>{isDeployLocked ? "↻" : "🚀"}</span>
              <span>{isDeployLocked ? "Desplegando..." : "Forzar despliegue"}</span>
            </button>
          </div>
        </details>
      </div>

      {/* 4.5. Flujo de Publicación Automática (Línea de tiempo de 4 pasos) */}
      <div className="card-surface" style={{ padding: "1.25rem 1.5rem", marginBottom: "1.25rem" }}>
        <h3 style={{ fontSize: "0.85rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--brand)", fontWeight: 700, margin: "0 0 1rem" }}>
          Flujo de Publicación Automática
        </h3>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", position: "relative" }}>
          {/* Paso 1: Contenido guardado */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", flex: 1, zIndex: 1 }}>
            <div style={{ width: "2.1rem", height: "2.1rem", borderRadius: "50%", background: "#DEF7EC", color: "#03543F", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: "0.85rem", marginBottom: "0.35rem" }}>
              ✓
            </div>
            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-primary)" }}>1. Guardado</span>
            <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Contenido listo</span>
          </div>

          <div style={{ flex: 1, height: "2px", background: activeConstruction ? "#DEF7EC" : "var(--border)", margin: "0 -0.5rem 1.25rem" }} />

          {/* Paso 2: Generando sitio web */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", flex: 1, zIndex: 1 }}>
            <div style={{
              width: "2.1rem",
              height: "2.1rem",
              borderRadius: "50%",
              background: activeConstruction?.estado === "GENERADA" ? "#DEF7EC" : executionStep === "BUILDING" || activeConstruction?.estado === "EN_PROCESO" ? "#FEF08A" : "var(--bg-secondary)",
              color: activeConstruction?.estado === "GENERADA" ? "#03543F" : executionStep === "BUILDING" ? "#713F12" : "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: "0.85rem",
              marginBottom: "0.35rem",
              border: "1px solid var(--border)"
            }}>
              {activeConstruction?.estado === "GENERADA" ? "✓" : "2"}
            </div>
            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-primary)" }}>2. Generando</span>
            <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Astro SSG</span>
          </div>

          <div style={{ flex: 1, height: "2px", background: activeDeployment?.estado === "DESPLEGADA" ? "#DEF7EC" : "var(--border)", margin: "0 -0.5rem 1.25rem" }} />

          {/* Paso 3: Publicando en Internet */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", flex: 1, zIndex: 1 }}>
            <div style={{
              width: "2.1rem",
              height: "2.1rem",
              borderRadius: "50%",
              background: activeDeployment?.estado === "DESPLEGADA" ? "#DEF7EC" : executionStep === "DEPLOYING" || activeDeployment?.estado === "EN_PROCESO" ? "#FEF08A" : "var(--bg-secondary)",
              color: activeDeployment?.estado === "DESPLEGADA" ? "#03543F" : executionStep === "DEPLOYING" ? "#713F12" : "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: "0.85rem",
              marginBottom: "0.35rem",
              border: "1px solid var(--border)"
            }}>
              {activeDeployment?.estado === "DESPLEGADA" ? "✓" : "3"}
            </div>
            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-primary)" }}>3. Publicando</span>
            <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Vercel</span>
          </div>

          <div style={{ flex: 1, height: "2px", background: activeDeployment?.estado === "DESPLEGADA" ? "#DEF7EC" : "var(--border)", margin: "0 -0.5rem 1.25rem" }} />

          {/* Paso 4: Sitio actualizado */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", flex: 1, zIndex: 1 }}>
            <div style={{
              width: "2.1rem",
              height: "2.1rem",
              borderRadius: "50%",
              background: activeDeployment?.estado === "DESPLEGADA" ? "#DEF7EC" : "var(--bg-secondary)",
              color: activeDeployment?.estado === "DESPLEGADA" ? "#03543F" : "var(--text-muted)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 700,
              fontSize: "0.85rem",
              marginBottom: "0.35rem",
              border: "1px solid var(--border)"
            }}>
              {activeDeployment?.estado === "DESPLEGADA" ? "✓" : "4"}
            </div>
            <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-primary)" }}>4. En línea</span>
            <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>Sitio en Internet</span>
          </div>
        </div>
      </div>

      {/* 5. Estado Actual del Pipeline (Separación Clara Astro SSG vs Vercel) */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.25rem", marginBottom: "1.25rem" }}>
        {/* FASE 1: GENERACIÓN ESTÁTICA ASTRO SSG */}
        <div className="card-surface" style={{ padding: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--brand)", fontWeight: 700 }}>
              Fase 1 • Compilación Astro SSG (API 2)
            </span>
            <span
              style={{
                fontSize: "0.75rem",
                padding: "0.2rem 0.55rem",
                borderRadius: "999px",
                fontWeight: 700,
                background:
                  activeConstruction?.estado === "GENERADA"
                    ? "#DEF7EC"
                    : activeConstruction?.estado === "FALLIDA"
                    ? "#FDE8E8"
                    : activeConstruction?.estado === "EN_PROCESO" || executionStep === "BUILDING"
                    ? "#FEF08A"
                    : "var(--bg-secondary)",
                color:
                  activeConstruction?.estado === "GENERADA"
                    ? "#03543F"
                    : activeConstruction?.estado === "FALLIDA"
                    ? "#9B1C1C"
                    : activeConstruction?.estado === "EN_PROCESO" || executionStep === "BUILDING"
                    ? "#713F12"
                    : "var(--text-muted)",
              }}
            >
              {executionStep === "BUILDING" ? "COMPILANDO" : activeConstruction?.estado || "SIN SOLICITUD"}
            </span>
          </div>

          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.15rem", fontFamily: "var(--font-serif)", color: "var(--text-primary)" }}>
            Generación del Artefacto
          </h3>
          <p style={{ margin: "0 0 1rem", fontSize: "0.825rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
            API 2 compila el contenido editorial mediante Astro SSG para producir un artefacto estático inmutable con checksum SHA-256.
          </p>

          <details style={{ background: "var(--bg-secondary)", borderRadius: "var(--radius-control)", padding: "0.75rem 1rem", fontSize: "0.8rem", cursor: "pointer" }}>
            <summary style={{ fontWeight: 600, color: "var(--text-muted)", marginBottom: "0.35rem" }}>
              Detalles avanzados de compilación
            </summary>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginTop: "0.5rem", cursor: "default" }}>
              <div>
                <span style={{ color: "var(--text-muted)" }}>ID Solicitud: </span>
                <code>{activeConstruction?.solicitud_id || "—"}</code>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>Artefacto ID: </span>
                <code>{activeConstruction?.artefacto_id || "—"}</code>
              </div>
              {activeConstruction?.checksum_artefacto && (
                <div>
                  <span style={{ color: "var(--text-muted)" }}>Checksum: </span>
                  <code title={activeConstruction.checksum_artefacto}>
                    {activeConstruction.checksum_artefacto.slice(0, 16)}...
                  </code>
                </div>
              )}
              {activeConstruction?.ultimo_error && (
                <div style={{ color: "#DC2626", marginTop: "0.25rem" }}>
                  <strong>Error: </strong> {activeConstruction.ultimo_error}
                </div>
              )}
            </div>
          </details>
        </div>

        {/* FASE 2: ENTREGA Y PUBLICACIÓN EN VERCEL */}
        <div className="card-surface" style={{ padding: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "#0369A1", fontWeight: 700 }}>
              Fase 2 • Publicación en Vercel
            </span>
            <span
              style={{
                fontSize: "0.75rem",
                padding: "0.2rem 0.55rem",
                borderRadius: "999px",
                fontWeight: 700,
                background:
                  activeDeployment?.estado === "DESPLEGADA"
                    ? "#DEF7EC"
                    : activeDeployment?.estado === "FALLIDA"
                    ? "#FDE8E8"
                    : activeDeployment?.estado === "EN_PROCESO" || executionStep === "DEPLOYING"
                    ? "#FEF08A"
                    : "var(--bg-secondary)",
                color:
                  activeDeployment?.estado === "DESPLEGADA"
                    ? "#03543F"
                    : activeDeployment?.estado === "FALLIDA"
                    ? "#9B1C1C"
                    : activeDeployment?.estado === "EN_PROCESO" || executionStep === "DEPLOYING"
                    ? "#713F12"
                    : "var(--text-muted)",
              }}
            >
              {executionStep === "DEPLOYING" ? "DESPLEGANDO" : activeDeployment?.estado || "SIN ORDEN"}
            </span>
          </div>

          <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.15rem", fontFamily: "var(--font-serif)", color: "var(--text-primary)" }}>
            Despliegue a Producción
          </h3>
          <p style={{ margin: "0 0 1rem", fontSize: "0.825rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
            Promueve el artefacto validado hacia el entorno de Vercel y activa el tráfico hacia el dominio oficial.
          </p>

          <div style={{ marginBottom: "0.75rem", fontSize: "0.85rem" }}>
            <span style={{ color: "var(--text-muted)", display: "block", fontSize: "0.75rem", marginBottom: "0.2rem" }}>URL del Sitio en Internet:</span>
            {activeDeployment?.destino_activado || currentSite?.url_publica ? (
              <a
                href={activeDeployment?.destino_activado || currentSite?.url_publica || "#"}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "var(--brand)", fontWeight: 700, textDecoration: "underline", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
              >
                <span>{activeDeployment?.destino_activado || currentSite?.url_publica}</span>
                <span aria-hidden="true">↗</span>
              </a>
            ) : (
              <span>—</span>
            )}
          </div>

          <details style={{ background: "var(--bg-secondary)", borderRadius: "var(--radius-control)", padding: "0.75rem 1rem", fontSize: "0.8rem", cursor: "pointer" }}>
            <summary style={{ fontWeight: 600, color: "var(--text-muted)", marginBottom: "0.35rem" }}>
              Detalles avanzados de publicación
            </summary>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", marginTop: "0.5rem", cursor: "default" }}>
              <div>
                <span style={{ color: "var(--text-muted)" }}>ID Orden: </span>
                <code>{activeDeployment?.orden_id || "—"}</code>
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>ID Vercel: </span>
                <code>{activeDeployment?.despliegue_externo_id || "—"}</code>
              </div>
              {activeDeployment?.ultimo_error && (
                <div style={{ color: "#DC2626", marginTop: "0.25rem" }}>
                  <strong>Error: </strong> {activeDeployment.ultimo_error}
                </div>
              )}
            </div>
          </details>
        </div>
      </div>

      {/* 6. Tabla de Historial de Despliegues */}
      <div className="card-surface" style={{ padding: "1.25rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.75rem" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: "var(--text-primary)" }}>
              Historial de Despliegues
            </h3>
            <p style={{ margin: "0.2rem 0 0", fontSize: "0.8rem", color: "var(--text-muted)" }}>
              Registro cronológico de compilaciones estáticas y entregas a producción para {currentSite?.nombre}.
            </p>
          </div>

          <div style={{ display: "flex", gap: "0.4rem" }}>
            <button
              type="button"
              className={`btn btn--sm ${historyFilter === "ALL" ? "btn--primary" : "btn--outline"}`}
              onClick={() => setHistoryFilter("ALL")}
            >
              Todos ({historyItems.length})
            </button>
            <button
              type="button"
              className={`btn btn--sm ${historyFilter === "DEPLOY" ? "btn--primary" : "btn--outline"}`}
              onClick={() => setHistoryFilter("DEPLOY")}
            >
              Solo Despliegues ({deployCount})
            </button>
            <button
              type="button"
              className={`btn btn--sm ${historyFilter === "BUILD" ? "btn--primary" : "btn--outline"}`}
              onClick={() => setHistoryFilter("BUILD")}
            >
              Solo Compilaciones ({buildCount})
            </button>
          </div>
        </div>

        {loadingHistory ? (
          <div style={{ padding: "3rem 1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
            <div className="pub-spinner" style={{ margin: "0 auto 0.5rem" }} />
            <p style={{ fontSize: "0.85rem" }}>Consultando registros de despliegue en API 1...</p>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div style={{ padding: "3rem 1.5rem", textAlign: "center", color: "var(--text-muted)" }}>
            <p style={{ fontSize: "1rem", fontWeight: 600, color: "var(--text-primary)", margin: "0 0 0.5rem" }}>
              Sin registros en el historial
            </p>
            <p style={{ fontSize: "0.85rem", maxWidth: "26rem", margin: "0 auto 1rem", lineHeight: 1.5 }}>
              No se han registrado ejecuciones de despliegue ni compilación para este sitio. Utiliza el botón superior para ejecutar un nuevo despliegue.
            </p>
          </div>
        ) : (
          <div className="table-responsive" style={{ overflowX: "auto" }}>
            <table className="deploy-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--bg-secondary)" }}>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "left", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Fecha</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "left", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Tipo</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "left", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Revisión</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "left", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Usuario</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "left", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Identificador</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "left", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Estado</th>
                  <th style={{ padding: "0.6rem 0.85rem", textAlign: "right", fontWeight: 700, fontSize: "0.725rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Enlace</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.map((item) => {
                  const isDeploy = item.tipo_accion.startsWith("DESPLIEGUE_");
                  const revision = item.metadatos?.revision_sitio != null ? String(item.metadatos.revision_sitio) : "—";
                  
                  // Mapeo inteligente y veraz de estado
                  let displayEstado = "PENDIENTE";
                  const rawMetaEstado = item.metadatos?.estado;
                  const itemAction = item.tipo_accion;
                  const resultState = item.estado_resultado;

                  if (
                    itemAction.endsWith("_COMPLETADO") ||
                    rawMetaEstado === "DESPLEGADA" ||
                    rawMetaEstado === "GENERADA" ||
                    (resultState === "EXITO" && rawMetaEstado !== "FALLIDA" && rawMetaEstado !== "ERROR") ||
                    ((currentSite?.revision_actual ?? 0) >= Number(revision) && Number(revision) > 0 && resultState === "EXITO")
                  ) {
                    displayEstado = isDeploy ? "DESPLEGADA" : "GENERADA";
                  } else if (
                    itemAction.endsWith("_FALLIDA") ||
                    rawMetaEstado === "FALLIDA" ||
                    rawMetaEstado === "ERROR" ||
                    resultState === "FALLIDO" ||
                    resultState === "ERROR"
                  ) {
                    displayEstado = "FALLIDA";
                  } else if (rawMetaEstado === "EN_PROCESO" || resultState === "EN_PROCESO") {
                    displayEstado = "EN_PROCESO";
                  } else {
                    displayEstado = (typeof rawMetaEstado === "string" ? rawMetaEstado : null) || resultState || "PENDIENTE";
                  }

                  return (
                    <tr key={item.actividad_id} style={{ borderBottom: "1px solid var(--border-subtle)" }}>
                      <td style={{ padding: "0.65rem 0.85rem", whiteSpace: "nowrap" }}>
                        {formatDate(item.creado_en)}
                      </td>
                      <td style={{ padding: "0.65rem 0.85rem" }}>
                        <span
                          style={{
                            padding: "0.2rem 0.5rem",
                            borderRadius: "4px",
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            background: isDeploy ? "#E0F2FE" : "#F3E8FF",
                            color: isDeploy ? "#0369A1" : "#6B21A8",
                          }}
                        >
                          {isDeploy ? "Despliegue Vercel" : "Compilación SSG"}
                        </span>
                      </td>
                      <td style={{ padding: "0.65rem 0.85rem", fontWeight: 600 }}>
                        Rev. {revision}
                      </td>
                      <td style={{ padding: "0.65rem 0.85rem", color: "var(--text-secondary)" }}>
                        {item.usuario_email || "Sistema"}
                      </td>
                      <td style={{ padding: "0.65rem 0.85rem" }}>
                        <code style={{ fontSize: "0.75rem" }}>
                          {item.recurso_id ? item.recurso_id.slice(0, 18) : "—"}
                        </code>
                      </td>
                      <td style={{ padding: "0.65rem 0.85rem" }}>
                        <span
                          style={{
                            padding: "0.2rem 0.5rem",
                            borderRadius: "4px",
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            background:
                              displayEstado === "DESPLEGADA" || displayEstado === "GENERADA" || displayEstado === "EXITO"
                                ? "#DEF7EC"
                                : displayEstado === "FALLIDA" || displayEstado === "ERROR"
                                ? "#FDE8E8"
                                : displayEstado === "EN_PROCESO"
                                ? "#FEF08A"
                                : "#F3F4F6",
                            color:
                              displayEstado === "DESPLEGADA" || displayEstado === "GENERADA" || displayEstado === "EXITO"
                                ? "#03543F"
                                : displayEstado === "FALLIDA" || displayEstado === "ERROR"
                                ? "#9B1C1C"
                                : displayEstado === "EN_PROCESO"
                                ? "#713F12"
                                : "#4B5563",
                          }}
                        >
                          {displayEstado}
                        </span>
                      </td>
                      <td style={{ padding: "0.65rem 0.85rem", textAlign: "right" }}>
                        {isDeploy && (displayEstado === "DESPLEGADA" || displayEstado === "EXITO") && currentSite?.url_publica ? (
                          <a
                            href={currentSite.url_publica}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ color: "var(--brand)", fontWeight: 600, textDecoration: "none" }}
                          >
                            Visitar ↗
                          </a>
                        ) : (
                          <span style={{ color: "var(--text-muted)" }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 7. Modal de Confirmación Explícita */}
      {showConfirmModal && currentSite && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "1rem",
          }}
        >
          <div
            className="card-surface"
            style={{
              maxWidth: "500px",
              width: "100%",
              padding: "1.75rem",
              borderRadius: "var(--radius-card)",
              boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
            }}
          >
            <h2
              id="confirm-modal-title"
              style={{
                margin: "0 0 0.75rem",
                fontSize: "1.45rem",
                fontFamily: "var(--font-serif)",
                color: "var(--text-primary)",
              }}
            >
              Confirmar Despliegue de Producción
            </h2>

            <p style={{ margin: "0 0 1.25rem", fontSize: "0.885rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
              ¿Estás seguro de que deseas iniciar el despliegue del sitio <strong>{currentSite.nombre}</strong>?
            </p>

            <div
              style={{
                background: "var(--bg-secondary)",
                padding: "0.85rem 1rem",
                borderRadius: "var(--radius-control)",
                marginBottom: "1.25rem",
                fontSize: "0.825rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.4rem",
              }}
            >
              <div>
                <span style={{ color: "var(--text-muted)" }}>Sitio destino: </span>
                <strong>{currentSite.nombre}</strong> (<code>/{currentSite.slug}</code>)
              </div>
              <div>
                <span style={{ color: "var(--text-muted)" }}>Revisión pública vigente: </span>
                <strong>Rev. {currentSite.revision_actual}</strong>
              </div>
              {currentSite.url_publica && (
                <div>
                  <span style={{ color: "var(--text-muted)" }}>URL pública en Vercel: </span>
                  <code>{currentSite.url_publica}</code>
                </div>
              )}
            </div>

            <div
              style={{
                background: "#FFFBEB",
                border: "1px solid #FDE68A",
                padding: "0.75rem",
                borderRadius: "var(--radius-control)",
                fontSize: "0.8rem",
                color: "#92400E",
                marginBottom: "1.5rem",
                lineHeight: 1.45,
              }}
            >
              <strong>Flujo de entrega:</strong> Se iniciará la compilación estática (Astro SSG en API 2) y posteriormente se publicará el artefacto en Vercel. Este proceso no puede cancelarse una vez comenzado.
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
              <button
                type="button"
                className="btn btn--subtle"
                onClick={() => setShowConfirmModal(false)}
                disabled={isExecuting}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn--primary"
                onClick={handleConfirmDeploy}
                disabled={isExecuting}
              >
                Confirmar y ejecutar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
