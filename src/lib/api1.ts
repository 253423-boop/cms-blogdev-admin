export interface AdminSession {
  usuario_id: string;
  email: string;
  rol: "ADMINISTRADOR";
  vence_en: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const baseUrl = (import.meta.env.PUBLIC_API1_BASE_URL ?? "/api1").replace(/\/$/, "");
const csrfStorageKey = "cms-blogdev.csrf";
let sessionRequest: Promise<AdminSession> | undefined;

function browserStorage(): Storage | undefined {
  return typeof window === "undefined" ? undefined : window.sessionStorage;
}

export function csrfToken(): string | undefined {
  return browserStorage()?.getItem(csrfStorageKey) ?? undefined;
}

function saveCsrfToken(token: string): void {
  browserStorage()?.setItem(csrfStorageKey, token);
}

function clearCsrfToken(): void {
  browserStorage()?.removeItem(csrfStorageKey);
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();
  const token = csrfToken();

  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (method !== "GET" && token && !headers.has("X-CSRF-Token")) {
    headers.set("X-CSRF-Token", token);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, { ...init, headers, credentials: "include" });
  } catch {
    throw new ApiError(0, "CONEXION_NO_DISPONIBLE", "No fue posible conectar con el servicio.");
  }

  if (!response.ok) {
    const body = await response.json().catch(() => undefined) as { detail?: { codigo?: string; mensaje?: string } } | undefined;
    throw new ApiError(
      response.status,
      body?.detail?.codigo ?? "ERROR_HTTP",
      body?.detail?.mensaje ?? "No fue posible completar la solicitud.",
    );
  }

  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export async function login(email: string, password: string): Promise<AdminSession> {
  const response = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  }).catch(() => { throw new ApiError(0, "CONEXION_NO_DISPONIBLE", "No fue posible conectar con el servicio."); });

  if (!response.ok) {
    const body = await response.json().catch(() => undefined) as { detail?: { codigo?: string; mensaje?: string } } | undefined;
    throw new ApiError(response.status, body?.detail?.codigo ?? "ERROR_HTTP", body?.detail?.mensaje ?? "No fue posible completar la solicitud.");
  }

  const token = response.headers.get("X-CSRF-Token");
  if (!token) throw new ApiError(0, "CSRF_AUSENTE", "La respuesta de acceso no incluyó el token de seguridad.");
  saveCsrfToken(token);
  return response.json() as Promise<AdminSession>;
}

export function getSession(): Promise<AdminSession> {
  sessionRequest ??= apiRequest<AdminSession>("/auth/me").finally(() => { sessionRequest = undefined; });
  return sessionRequest;
}

export async function logout(): Promise<void> {
  if (!csrfToken()) throw new ApiError(403, "CSRF_AUSENTE", "Vuelve a iniciar sesión para cerrar esta sesión de forma segura.");
  await apiRequest<void>("/auth/logout", { method: "POST" });
  clearCsrfToken();
}

export function clearAuthenticationState(): void {
  clearCsrfToken();
}

export interface Sitio {
  sitio_id: string;
  slug: string;
  nombre: string;
  descripcion?: string | null;
  editorial_habilitado: boolean;
  revision_actual: number;
  creado_en?: string;
  actualizado_en?: string;
}

export interface SitioListResponse {
  items: Sitio[];
}

export interface DailyMetric {
  metric_date: string;
  publication_id?: string | null;
  source: "ga4" | "search_console" | "manual";
  users?: number | null;
  sessions?: number | null;
  page_views?: number | null;
  clicks?: number | null;
  impressions?: number | null;
  click_through_rate?: number | null;
  average_position?: number | null;
}

export interface SiteMetricsResponse {
  sitio_id: string;
  periodo_inicio: string;
  periodo_fin: string;
  metricas: DailyMetric[];
}

export interface SyncMetricsPayload {
  source?: "ga4" | "search_console" | "all";
  start_date?: string;
  end_date?: string;
}

export interface SyncMetricsDetail {
  source: string;
  records_synced: number;
  status: string;
  error?: string | null;
}

export interface SyncMetricsResponse {
  site_id: string;
  start_date?: string | null;
  end_date?: string | null;
  total_records: number;
  details: SyncMetricsDetail[];
}

export interface SolicitudConstruccion {
  solicitud_id: string;
  sitio_id: string;
  revision_esperada: number;
  estado: string;
  creado_en: string;
}

export interface OrdenDespliegue {
  orden_id: string;
  sitio_id: string;
  revision_sitio: number;
  estado: string;
  creado_en: string;
}

export function listSites(): Promise<SitioListResponse> {
  return apiRequest<SitioListResponse>("/sitios");
}

export function getSite(sitioId: string): Promise<Sitio> {
  return apiRequest<Sitio>(`/sitios/${sitioId}`);
}

export function fetchSiteMetrics(
  sitioId: string,
  periodoInicio?: string,
  periodoFin?: string,
): Promise<SiteMetricsResponse> {
  const params = new URLSearchParams();
  if (periodoInicio) params.set("periodo_inicio", periodoInicio);
  if (periodoFin) params.set("periodo_fin", periodoFin);
  const qs = params.toString() ? `?${params.toString()}` : "";
  return apiRequest<SiteMetricsResponse>(`/sitios/${sitioId}/metricas${qs}`);
}

export function triggerSyncMetrics(
  sitioId: string,
  payload?: SyncMetricsPayload,
): Promise<SyncMetricsResponse> {
  return apiRequest<SyncMetricsResponse>(`/sitios/${sitioId}/metricas/sincronizar`, {
    method: "POST",
    body: JSON.stringify(payload ?? {}),
  });
}

export function requestConstruction(
  sitioId: string,
  revisionEsperada: number,
): Promise<SolicitudConstruccion> {
  return apiRequest<SolicitudConstruccion>(`/sitios/${sitioId}/construcciones`, {
    method: "POST",
    body: JSON.stringify({ revision_esperada: revisionEsperada }),
  });
}

export function requestDeployment(
  sitioId: string,
  revisionSitio: number,
  artefactoId: string,
): Promise<OrdenDespliegue> {
  return apiRequest<OrdenDespliegue>(`/sitios/${sitioId}/despliegues`, {
    method: "POST",
    body: JSON.stringify({ revision_sitio: revisionSitio, artefacto_id: artefactoId }),
  });
}
