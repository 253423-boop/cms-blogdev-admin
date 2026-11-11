import { useEffect, useState } from "react";
import {
  ApiError,
  listSites,
  requestConstruction,
  requestDeployment,
  type OrdenDespliegue,
  type Sitio,
  type SolicitudConstruccion,
} from "../../lib/api1";

export function DesplieguePanel() {
  const [sites, setSites] = useState<Sitio[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>("");
  const [building, setBuilding] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [constructionResult, setConstructionResult] = useState<SolicitudConstruccion | null>(null);
  const [deploymentResult, setDeploymentResult] = useState<OrdenDespliegue | null>(null);
  const [artifactInput, setArtifactInput] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const currentSite = sites.find((s) => s.sitio_id === selectedSiteId);

  const handleBuild = async () => {
    if (!currentSite) return;
    setBuilding(true);
    setErrorMessage(null);
    setConstructionResult(null);
    try {
      const res = await requestConstruction(currentSite.sitio_id, currentSite.revision_actual);
      setConstructionResult(res);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Error al solicitar construcción en API 2.");
    } finally {
      setBuilding(false);
    }
  };

  const handleDeploy = async () => {
    if (!currentSite || !artifactInput.trim()) {
      setErrorMessage("Por favor ingresa un ID de artefacto generado para desplegar.");
      return;
    }
    setDeploying(true);
    setErrorMessage(null);
    setDeploymentResult(null);
    try {
      const res = await requestDeployment(currentSite.sitio_id, currentSite.revision_actual, artifactInput.trim());
      setDeploymentResult(res);
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : "Error al solicitar despliegue en Vercel.");
    } finally {
      setDeploying(false);
    }
  };

  return (
    <div className="deploy-panel">
      <header className="deploy-panel__toolbar">
        <div className="selector-group">
          <label htmlFor="deploy-site-select">Sitio seleccionado:</label>
          <select
            id="deploy-site-select"
            value={selectedSiteId}
            onChange={(e) => {
              setSelectedSiteId(e.target.value);
              setConstructionResult(null);
              setDeploymentResult(null);
              setErrorMessage(null);
            }}
          >
            {sites.map((s) => (
              <option key={s.sitio_id} value={s.sitio_id}>
                {s.nombre} (/{s.slug})
              </option>
            ))}
          </select>
        </div>
      </header>

      {errorMessage && (
        <div className="alert alert--error" role="alert">
          <p><strong>Aviso:</strong> {errorMessage}</p>
        </div>
      )}

      {currentSite && (
        <div className="deploy-grid">
          {/* Step 1: SSG Build */}
          <div className="deploy-card">
            <span className="card-step">Paso 1: Generador SSG (API 2)</span>
            <h3>Construcción Estática</h3>
            <p>
              Genera los archivos HTML/CSS estáticos correspondientes a la revisión actual (<code>Rev. {currentSite.revision_actual}</code>).
            </p>
            <button
              className="btn btn--primary"
              onClick={handleBuild}
              disabled={building}
            >
              {building ? "Encolando en API 2..." : "Iniciar Construcción SSG"}
            </button>

            {constructionResult && (
              <div className="result-box result-box--success">
                <p><strong>Solicitud de construcción encolada:</strong></p>
                <p>ID: <code>{constructionResult.solicitud_id}</code></p>
                <p>Estado: <strong>{constructionResult.estado}</strong></p>
              </div>
            )}
          </div>

          {/* Step 2: Deployment to Vercel */}
          <div className="deploy-card">
            <span className="card-step">Paso 2: Alojamiento (Vercel)</span>
            <h3>Despliegue a Producción</h3>
            <p>
              Promueve un artefacto generado por API 2 al entorno de producción en Vercel para el sitio {currentSite.nombre}.
            </p>
            <div className="input-group">
              <label htmlFor="artifact-id">ID de Artefacto:</label>
              <input
                id="artifact-id"
                type="text"
                placeholder="UUID del artefacto generado"
                value={artifactInput}
                onChange={(e) => setArtifactInput(e.target.value)}
              />
            </div>
            <button
              className="btn btn--secondary"
              onClick={handleDeploy}
              disabled={deploying || !artifactInput.trim()}
            >
              {deploying ? "Enviando a Vercel..." : "Desplegar Artefacto"}
            </button>

            {deploymentResult && (
              <div className="result-box result-box--success">
                <p><strong>Orden de despliegue creada:</strong></p>
                <p>ID: <code>{deploymentResult.orden_id}</code></p>
                <p>Estado: <strong>{deploymentResult.estado}</strong></p>
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        .deploy-panel { margin-top: 1.5rem; display: flex; flex-direction: column; gap: 1.5rem; }
        .deploy-panel__toolbar { background: var(--paper); padding: 1.25rem 1.75rem; border: 1px solid var(--line); border-radius: var(--radius); }
        .selector-group { display: flex; align-items: center; gap: 0.75rem; font-weight: 600; font-size: 0.9rem; }
        .selector-group select { padding: 0.5rem 0.85rem; border: 1px solid var(--line); border-radius: 0.5rem; background: var(--canvas); color: var(--ink); font-weight: 500; }
        .deploy-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(22rem, 1fr)); gap: 1.5rem; }
        .deploy-card { background: var(--paper); border: 1px solid var(--line); border-radius: var(--radius); padding: 1.75rem; display: flex; flex-direction: column; gap: 1rem; }
        .card-step { font-size: 0.72rem; font-weight: 750; letter-spacing: 0.12em; text-transform: uppercase; color: var(--rose-deep); }
        .deploy-card h3 { margin: 0; font-family: Georgia, serif; font-size: 1.5rem; font-weight: 500; }
        .deploy-card p { margin: 0; color: var(--muted); font-size: 0.9rem; line-height: 1.5; }
        .input-group { display: flex; flex-direction: column; gap: 0.4rem; font-size: 0.88rem; font-weight: 600; }
        .input-group input { padding: 0.6rem 0.85rem; border: 1px solid var(--line); border-radius: 0.5rem; font-family: monospace; font-size: 0.85rem; }
        .btn { display: inline-flex; align-items: center; justify-content: center; padding: 0.65rem 1.25rem; border-radius: 0.6rem; font-size: 0.9rem; font-weight: 700; cursor: pointer; transition: all 0.18s ease; margin-top: auto; }
        .btn--primary { background: var(--rose-deep); color: #fff; border: 1px solid transparent; }
        .btn--secondary { background: var(--ink); color: #fff; border: 1px solid transparent; }
        .btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .result-box { padding: 1rem; border-radius: 0.5rem; font-size: 0.85rem; margin-top: 0.5rem; }
        .result-box--success { background: #edf7ee; border: 1px solid #c2e2c6; color: #23552a; }
        .result-box p { margin: 0.2rem 0; color: inherit; }
        .result-box code { background: #d7edd8; padding: 0.1rem 0.3rem; border-radius: 0.3rem; }
        .alert { padding: 1.25rem 1.5rem; border-radius: var(--radius); }
        .alert--error { background: #fdf2f2; border: 1px solid #f8b4b4; color: #9b3434; }
      `}</style>
    </div>
  );
}
