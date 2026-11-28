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
const DEFAULT_TIMEOUT_MS = 8000;
let sessionRequest: Promise<AdminSession> | undefined;

function createTimeoutSignal(timeoutMs = DEFAULT_TIMEOUT_MS): AbortSignal {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(timeoutMs);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), timeoutMs);
  return controller.signal;
}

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
    const signal = init.signal ?? createTimeoutSignal();
    response = await fetch(`${baseUrl}${path}`, { ...init, headers, credentials: "include", signal });
  } catch (err: unknown) {
    const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    const msg = isTimeout
      ? "Tiempo de espera agotado. El servidor backend (EC2) no responde o se encuentra en reposo."
      : "No fue posible conectar con el servicio.";
    throw new ApiError(0, "CONEXION_NO_DISPONIBLE", msg);
  }

  if (!response.ok) {
    if (response.status === 502 || response.status === 503 || response.status === 504) {
      throw new ApiError(
        response.status,
        "BACKEND_NO_DISPONIBLE",
        "El servidor backend en AWS EC2 se encuentra actualmente detenido o no está disponible.",
      );
    }
    const body = await response.json().catch(() => undefined) as { detail?: { codigo?: string; mensaje?: string } } | undefined;
    throw new ApiError(
      response.status,
      body?.detail?.codigo ?? "ERROR_HTTP",
      body?.detail?.mensaje ?? "No fue posible completar la solicitud.",
    );
  }

  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export async function login(email: string, password: string, signal?: AbortSignal): Promise<AdminSession> {
  const effectiveSignal = signal ?? createTimeoutSignal();
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      signal: effectiveSignal,
    });
  } catch (err: unknown) {
    const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    const msg = isTimeout
      ? "Tiempo de espera agotado. El servidor backend en AWS EC2 está apagado o no responde."
      : "No fue posible conectar con el servicio.";
    throw new ApiError(0, "CONEXION_NO_DISPONIBLE", msg);
  }

  if (!response.ok) {
    if (response.status === 502 || response.status === 503 || response.status === 504) {
      throw new ApiError(
        response.status,
        "BACKEND_NO_DISPONIBLE",
        "El servidor backend en AWS EC2 se encuentra actualmente detenido o no está disponible.",
      );
    }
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
  url_publica?: string | null;
  descripcion?: string | null;
  editorial_habilitado: boolean;
  revision_actual: number;
  despliegue_bloqueado_por?: string | null;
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

export type EstadoConstruccion = "PENDIENTE" | "EN_PROCESO" | "GENERADA" | "FALLIDA" | string;
export type EstadoDespliegue = "PENDIENTE" | "EN_PROCESO" | "DESPLEGADA" | "FALLIDA" | string;

export interface SolicitudConstruccion {
  solicitud_id: string;
  sitio_id: string;
  revision_sitio: number;
  estado: EstadoConstruccion;
  artefacto_id?: string | null;
  checksum_artefacto?: string | null;
  ultimo_error?: string | null;
  creado_en?: string;
  actualizado_en?: string;
}

export interface OrdenDespliegue {
  orden_id: string;
  solicitud_id: string;
  sitio_id: string;
  revision_sitio: number;
  estado: EstadoDespliegue;
  despliegue_externo_id?: string | null;
  destino_activado?: string | null;
  ultimo_error?: string | null;
  creado_en?: string;
  actualizado_en?: string;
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

export function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40; // RFC 4122 version 4
    bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant (10xx)
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
  }
  throw new Error("Entorno criptográfico no disponible para generar claves de idempotencia seguras.");
}

export function requestConstruction(
  sitioId: string,
  revisionSitio: number,
  idempotencyKey?: string,
): Promise<SolicitudConstruccion> {
  const key = idempotencyKey || generateIdempotencyKey();
  return apiRequest<SolicitudConstruccion>(`/sitios/${sitioId}/construcciones`, {
    method: "POST",
    headers: {
      "Idempotency-Key": key,
    },
    body: JSON.stringify({ revision_sitio: revisionSitio }),
  });
}

export function getConstruction(solicitudId: string): Promise<SolicitudConstruccion> {
  return apiRequest<SolicitudConstruccion>(`/construcciones/${solicitudId}`);
}

export function requestDeployment(
  sitioId: string,
  solicitudId: string,
  revisionSitio: number,
  idempotencyKey?: string,
): Promise<OrdenDespliegue> {
  const key = idempotencyKey || generateIdempotencyKey();

  return apiRequest<OrdenDespliegue>(`/sitios/${sitioId}/despliegues`, {
    method: "POST",
    headers: {
      "Idempotency-Key": key,
    },
    body: JSON.stringify({
      solicitud_id: solicitudId,
      revision_sitio: revisionSitio,
    }),
  });
}

export function getDeployment(ordenId: string): Promise<OrdenDespliegue> {
  return apiRequest<OrdenDespliegue>(`/despliegues/${ordenId}`);
}

export function createPreviewAccess(
  solicitudId: string,
): Promise<{ url_preview: string; vence_en: string }> {
  return apiRequest<{ url_preview: string; vence_en: string }>(
    `/construcciones/${solicitudId}/acceso-preview`,
    {
      method: "POST",
    },
  );
}

export interface ActividadItem {
  actividad_id: string;
  sitio_id?: string | null;
  sitio_nombre?: string | null;
  usuario_id?: string | null;
  usuario_email?: string | null;
  tipo_accion: string;
  modulo: string;
  recurso_id?: string | null;
  recurso_nombre?: string | null;
  estado_resultado: string;
  metadatos?: Record<string, unknown>;
  creado_en: string;
}

export interface ActividadListResponse {
  items: ActividadItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface ActividadFilterParams {
  limit?: number;
  offset?: number;
  sitio_id?: string;
  modulo?: string;
  tipo_accion?: string;
}

export function fetchActivities(
  params?: ActividadFilterParams,
): Promise<ActividadListResponse> {
  const query = new URLSearchParams();
  if (params?.limit !== undefined) query.set("limit", String(params.limit));
  if (params?.offset !== undefined) query.set("offset", String(params.offset));
  if (params?.sitio_id) query.set("sitio_id", params.sitio_id);
  if (params?.modulo) query.set("modulo", params.modulo);
  if (params?.tipo_accion) query.set("tipo_accion", params.tipo_accion);
  const qs = query.toString() ? `?${query.toString()}` : "";
  return apiRequest<ActividadListResponse>(`/actividad${qs}`);
}

export interface Categoria {
  categoria_id: string;
  sitio_id: string;
  nombre: string;
  slug: string;
  descripcion?: string | null;
  revision_categoria: number;
}

export interface CategoriaListResponse {
  items: Categoria[];
}

export interface CategoriaMutationResponse {
  categoria: Categoria;
  revision_sitio: number;
}

export interface CategoriaCreatePayload {
  sitio_id: string;
  nombre: string;
  slug: string;
  descripcion?: string | null;
}

export interface CategoriaUpdatePayload {
  revision_esperada: number;
  nombre?: string | null;
  slug?: string | null;
  descripcion?: string | null;
}

export function listCategories(sitioId: string): Promise<CategoriaListResponse> {
  return apiRequest<CategoriaListResponse>(`/categorias?sitio_id=${encodeURIComponent(sitioId)}`);
}

export function getCategory(categoriaId: string): Promise<Categoria> {
  return apiRequest<Categoria>(`/categorias/${categoriaId}`);
}

export function createCategory(payload: CategoriaCreatePayload): Promise<Categoria> {
  return apiRequest<Categoria>("/categorias", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateCategory(
  categoriaId: string,
  payload: CategoriaUpdatePayload,
): Promise<CategoriaMutationResponse> {
  return apiRequest<CategoriaMutationResponse>(`/categorias/${categoriaId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteCategory(categoriaId: string, revisionEsperada: number): Promise<void> {
  return apiRequest<void>(`/categorias/${categoriaId}?revision_esperada=${revisionEsperada}`, {
    method: "DELETE",
  });
}

export type PublicacionEstado = "BORRADOR" | "PUBLICADA" | "ARCHIVADA";

export interface Publicacion {
  publicacion_id: string;
  sitio_id: string;
  titulo?: string | null;
  slug?: string | null;
  contenido?: string | null;
  imagen_portada?: string | null;
  estado: PublicacionEstado;
  categoria_id?: string | null;
  plantilla_id: string;
  revision_publicacion: number;
  creada_en: string;
  actualizada_en: string;
}

export interface PublicacionListResponse {
  items: Publicacion[];
}

export interface PublicacionMutationResponse {
  publicacion: Publicacion;
  revision_sitio: number;
  solicitud_construccion_id?: string | null;
}

export interface PublicacionCreatePayload {
  sitio_id: string;
  titulo?: string | null;
  slug?: string | null;
  contenido?: string | null;
  imagen_portada?: string | null;
  categoria_id?: string | null;
}

export interface PublicacionUpdatePayload {
  revision_esperada: number;
  titulo?: string | null;
  slug?: string | null;
  contenido?: string | null;
  imagen_portada?: string | null;
  categoria_id?: string | null;
}

export function listPublications(
  sitioId: string,
  filters?: { estado?: PublicacionEstado; categoria_id?: string },
): Promise<PublicacionListResponse> {
  const params = new URLSearchParams({ sitio_id: sitioId });
  if (filters?.estado) params.set("estado", filters.estado);
  if (filters?.categoria_id) params.set("categoria_id", filters.categoria_id);
  return apiRequest<PublicacionListResponse>(`/publicaciones?${params.toString()}`);
}

export function getPublication(publicacionId: string): Promise<Publicacion> {
  return apiRequest<Publicacion>(`/publicaciones/${publicacionId}`);
}

export function createPublication(payload: PublicacionCreatePayload): Promise<Publicacion> {
  return apiRequest<Publicacion>("/publicaciones", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updatePublication(
  publicacionId: string,
  payload: PublicacionUpdatePayload,
): Promise<PublicacionMutationResponse> {
  return apiRequest<PublicacionMutationResponse>(`/publicaciones/${publicacionId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function publishPublication(
  publicacionId: string,
  revisionEsperada: number,
): Promise<PublicacionMutationResponse> {
  return apiRequest<PublicacionMutationResponse>(`/publicaciones/${publicacionId}/publicar`, {
    method: "POST",
    body: JSON.stringify({ revision_esperada: revisionEsperada }),
  });
}

export function archivePublication(
  publicacionId: string,
  revisionEsperada: number,
): Promise<PublicacionMutationResponse> {
  return apiRequest<PublicacionMutationResponse>(`/publicaciones/${publicacionId}/archivar`, {
    method: "POST",
    body: JSON.stringify({ revision_esperada: revisionEsperada }),
  });
}

export async function fetchPublicationPreviewHtml(publicacionId: string): Promise<string> {
  const token = csrfToken();
  const headers = new Headers();
  if (token) headers.set("X-CSRF-Token", token);
  let response: Response;
  try {
    const signal = createTimeoutSignal();
    response = await fetch(`${baseUrl}/publicaciones/${publicacionId}/preview`, {
      credentials: "include",
      headers,
      signal,
    });
  } catch (err: unknown) {
    const isTimeout = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    const msg = isTimeout
      ? "Tiempo de espera agotado al conectar con el servidor backend (EC2)."
      : "No fue posible conectar con el servicio de previsualización.";
    throw new ApiError(0, "CONEXION_NO_DISPONIBLE", msg);
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new ApiError(401, "NO_AUTENTICADO", "Sesión expirada o no iniciada.");
    }
    if (response.status === 403) {
      throw new ApiError(403, "NO_AUTORIZADO", "No tienes permisos para previsualizar este contenido.");
    }
    if (response.status === 404) {
      throw new ApiError(404, "NO_ENCONTRADO", "La publicación o borrador solicitado no existe.");
    }
    if (response.status === 502 || response.status === 503 || response.status === 504) {
      throw new ApiError(
        response.status,
        "BACKEND_NO_DISPONIBLE",
        "El servidor backend en AWS EC2 se encuentra actualmente detenido o no está disponible.",
      );
    }
    throw new ApiError(response.status, "ERROR_PREVIEW", "No fue posible generar la previsualización.");
  }
  return response.text();
}

export interface PlantillaTema {
  color_principal: string;
  ancho_contenido_px: number;
}

export interface PlantillaEstructura {
  secciones: ("titulo" | "contenido")[];
  tema: PlantillaTema;
}

export interface Plantilla {
  plantilla_id: string;
  nombre: string;
  estructura: PlantillaEstructura;
  revision_plantilla: number;
}

export interface PlantillaUpdateRequest {
  revision_esperada: number;
  estructura: PlantillaEstructura;
}

export interface RevisionSitioAfectada {
  sitio_id: string;
  revision_sitio: number;
}

export interface PlantillaMutationResponse {
  plantilla: Plantilla;
  revisiones_sitio_afectadas: RevisionSitioAfectada[];
}

export function getStandardTemplate(): Promise<Plantilla> {
  return apiRequest<Plantilla>("/plantillas/estandar");
}

export function updateStandardTemplate(
  payload: PlantillaUpdateRequest,
): Promise<PlantillaMutationResponse> {
  return apiRequest<PlantillaMutationResponse>("/plantillas/estandar", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}
