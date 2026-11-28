import type {
  ActividadItem,
  Categoria,
  DailyMetric,
  OrdenDespliegue,
  Plantilla,
  Publicacion,
  Sitio,
  SolicitudConstruccion,
} from "../../../lib/api1";

// Mock data para previsualización local cuando el backend (AWS EC2) esté en reposo
export const PREVIEW_STANDARD_TEMPLATE: Plantilla = {
  plantilla_id: "00000000-0000-0000-0000-000000000000",
  nombre: "Estándar",
  estructura: {
    secciones: ["titulo", "contenido"],
    tema: {
      color_principal: "#4A234C",
      ancho_contenido_px: 760,
    },
  },
  revision_plantilla: 3,
};

export const PREVIEW_SITES: Sitio[] = [
  {
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    nombre: "BlogDev",
    slug: "blogdev",
    url_publica: "https://blogdev-ivanna.vercel.app",
    descripcion: "Bitácora técnica de ingeniería de software, arquitectura y desarrollo web.",
    editorial_habilitado: true,
    revision_actual: 14,
  },
  {
    sitio_id: "e4c18495-e224-4c7f-a135-6e9f03c88b02",
    nombre: "Landing Profesional",
    slug: "landing",
    url_publica: "https://ivanna.dev",
    descripcion: "Portafolio profesional y carta de presentación de ingeniería.",
    editorial_habilitado: false,
    revision_actual: 3,
  },
];

export const PREVIEW_CATEGORIES: Categoria[] = [
  {
    categoria_id: "c1111111-1111-1111-1111-111111111111",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    nombre: "Astro & Frontend",
    slug: "astro-frontend",
    descripcion: "Desarrollo moderno con islas de arquitectura y componentes estáticos.",
    revision_categoria: 2,
  },
  {
    categoria_id: "c2222222-2222-2222-2222-222222222222",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    nombre: "Arquitectura Cloud",
    slug: "arquitectura-cloud",
    descripcion: "Despliegues distribuidos, contenedores Docker y servicios AWS.",
    revision_categoria: 1,
  },
  {
    categoria_id: "c3333333-3333-3333-3333-333333333333",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    nombre: "Seguridad & APIs",
    slug: "seguridad-apis",
    descripcion: "Patrones de autenticación segura, CSRF y mitigación de vulnerabilidades.",
    revision_categoria: 1,
  },
  {
    categoria_id: "c4444444-4444-4444-4444-444444444444",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    nombre: "Aplicaciones Móviles",
    slug: "aplicaciones-moviles",
    descripcion: "Fundamentos de desarrollo Android, Kotlin y Jetpack Compose.",
    revision_categoria: 1,
  },
];

export const PREVIEW_PUBLICATIONS: Publicacion[] = [
  {
    publicacion_id: "p0000000-jetpack-compose-000000000001",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    titulo: "Hoy por fin entendí Jetpack Compose.",
    slug: "jetpack-compose",
    imagen_portada: "/img/jetpack-compose.webp",
    contenido:
      "<h2>¿Qué hicimos hoy?</h2>\n<p>En la clase de Aplicaciones Móviles continuamos trabajando con Jetpack Compose. Realizamos algunos ejercicios en Android Studio para practicar la creación de interfaces y entender mejor cómo funcionan los composables, el estado y la recomposición.</p>\n\n<h2>¿Qué aprendí?</h2>\n<p>Aprendí que los composables son funciones de Kotlin que se utilizan para construir los elementos de una interfaz en Jetpack Compose. También entendí que cuando cambia el estado de algún elemento, Compose puede realizar una recomposición para actualizar únicamente lo necesario en la pantalla.</p>\n\n<h2>¿Qué me costó?</h2>\n<p>Lo que más me costó fue entender cuándo ocurre una recomposición y cuál es la diferencia con la composición inicial. Al principio ambos conceptos me parecían muy similares, pero con los ejemplos de clase pude comprender mejor cómo se relacionan con los cambios de estado.</p>\n\n<h2>¿Con qué me quedo?</h2>\n<p>Me quedo con una idea mucho más clara de cómo Jetpack Compose construye y actualiza una interfaz. Todavía necesito practicar más, pero ahora entiendo mejor la relación entre los composables, el estado y la recomposición, y quiero aplicar estos conceptos en próximas prácticas de Android.</p>",
    estado: "PUBLICADA",
    categoria_id: "c4444444-4444-4444-4444-444444444444",
    plantilla_id: "00000000-0000-0000-0000-000000000000",
    revision_publicacion: 1,
    creada_en: "2026-09-13T10:00:00Z",
    actualizada_en: "2026-09-13T10:00:00Z",
  },
  {
    publicacion_id: "p1111111-0001-4000-8000-000000000001",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    titulo: "Optimizando la Compilación Estática con Astro SSG y Docker",
    slug: "optimizando-compilacion-estatica-astro-docker",
    contenido:
      "<h2>Generación ultrarrápida de artefactos</h2><p>El uso de <strong>Astro SSG</strong> desacoplado de las APIs de gestión editorial garantiza tiempos de carga inferiores a 200ms en el borde global de Vercel.</p><h3>Aislamiento en contenedores</h3><p>API 2 ejecuta los builds dentro de contenedores efímeros con node20, asegurando reproducibilidad absoluta.</p>",
    estado: "PUBLICADA",
    categoria_id: "c1111111-1111-1111-1111-111111111111",
    plantilla_id: "00000000-0000-0000-0000-000000000000",
    revision_publicacion: 4,
    creada_en: "2026-11-14T10:15:00Z",
    actualizada_en: "2026-11-16T14:30:00Z",
  },
  {
    publicacion_id: "p2222222-0002-4000-8000-000000000002",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    titulo: "Defensa en Profundidad: Cookies HttpOnly y Mitigación CSRF en CMS Desacoplados",
    slug: "defensa-en-profundidad-cookies-csrf-cms",
    contenido:
      "<h2>Arquitectura de sesión segura</h2><p>Las cookies de sesión con directivas <em>SameSite=Lax</em> y <em>HttpOnly</em> protegen las credenciales administrativas frente a ataques de robo por XSS.</p><blockquote>La seguridad no es una capa externa, sino una propiedad fundamental del diseño.</blockquote>",
    estado: "BORRADOR",
    categoria_id: "c3333333-3333-3333-3333-333333333333",
    plantilla_id: "00000000-0000-0000-0000-000000000000",
    revision_publicacion: 2,
    creada_en: "2026-11-16T11:00:00Z",
    actualizada_en: "2026-11-16T17:40:00Z",
  },
  {
    publicacion_id: "p2222222-0002-4000-8000-000000000004",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    titulo: "Estrategias de Caché y Revalidación Estática en Edge Networks",
    slug: "estrategias-cache-revalidacion-estatica-edge",
    contenido:
      "<h2>Entrega en el borde</h2><p>Análisis comparativo de cabeceras <code>stale-while-revalidate</code> frente a regeneración estática bajo demanda.</p><p>Este borrador contiene notas preliminares para la siguiente iteración de arquitectura.</p>",
    estado: "BORRADOR",
    categoria_id: "c1111111-1111-1111-1111-111111111111",
    plantilla_id: "00000000-0000-0000-0000-000000000000",
    revision_publicacion: 1,
    creada_en: "2026-11-17T09:30:00Z",
    actualizada_en: "2026-11-17T10:15:00Z",
  },
  {
    publicacion_id: "p3333333-0003-4000-8000-000000000003",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    titulo: "Bitácora Histórica: Migración del Reverse Proxy Caddy a Contenedores Aislados",
    slug: "bitacora-historica-migracion-caddy-contenedores",
    contenido:
      "<h2>Registro de transición técnica</h2><p>Esta publicación documenta la configuración original del gateway reverso Caddy y ha sido archivada permanentemente como registro histórico.</p><p>Nota: Las publicaciones archivadas no pueden modificarse.</p>",
    estado: "ARCHIVADA",
    categoria_id: "c2222222-2222-2222-2222-222222222222",
    plantilla_id: "00000000-0000-0000-0000-000000000000",
    revision_publicacion: 5,
    creada_en: "2026-11-10T09:00:00Z",
    actualizada_en: "2026-11-15T08:20:00Z",
  },
];

export const SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export interface VlogSections {
  secHicimos: string;
  secAprendi: string;
  secCosto: string;
  secQuedo: string;
}

export const VLOG_QUESTIONS = [
  {
    key: "secHicimos" as const,
    title: "¿Qué hicimos hoy?",
    subtitle: "Actividades, proyectos o ejercicios prácticos desarrollados en la jornada.",
    placeholder: "Describe las actividades, proyectos o ejercicios que realizaste hoy...",
  },
  {
    key: "secAprendi" as const,
    title: "¿Qué aprendí?",
    subtitle: "Nuevos conceptos técnicos, metodologías o herramientas asimiladas.",
    placeholder: "Explica los nuevos conceptos, técnicas o patrones aprendidos...",
  },
  {
    key: "secCosto" as const,
    title: "¿Qué me costó?",
    subtitle: "Desafíos, errores, dudas o bloqueos superados durante el desarrollo.",
    placeholder: "Menciona las dificultades o errores que enfrentaste y cómo los resolviste...",
  },
  {
    key: "secQuedo" as const,
    title: "¿Con qué me quedo?",
    subtitle: "Conclusiones finales, aprendizajes clave y siguientes pasos a seguir.",
    placeholder: "Resume tus principales conclusiones y qué aplicarás en futuros proyectos...",
  },
] as const;

export function assembleVlogSections(sections: VlogSections): string {
  const parts: string[] = [];

  const addPart = (title: string, rawHtml: string) => {
    const trimmed = rawHtml ? rawHtml.trim() : "";
    if (!trimmed || trimmed === "<p></p>" || trimmed === "<p><br></p>" || trimmed === "<br>") {
      return;
    }
    parts.push(`<h2>${title}</h2>\n${trimmed}`);
  };

  addPart("¿Qué hicimos hoy?", sections.secHicimos);
  addPart("¿Qué aprendí?", sections.secAprendi);
  addPart("¿Qué me costó?", sections.secCosto);
  addPart("¿Con qué me quedo?", sections.secQuedo);

  return parts.join("\n\n");
}

export function parseVlogSections(rawHtml: string): VlogSections {
  const result: VlogSections = {
    secHicimos: "",
    secAprendi: "",
    secCosto: "",
    secQuedo: "",
  };

  if (!rawHtml || !rawHtml.trim()) {
    return result;
  }

  // Si estamos en un entorno con DOM (navegador o jsdom)
  if (typeof window !== "undefined" && typeof DOMParser !== "undefined") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawHtml, "text/html");

      // 1. Verificar si está estructurado con <section> (como en jetpack-compose.html original)
      const sections = Array.from(doc.querySelectorAll("section"));
      let matchedBySection = false;

      if (sections.length > 0) {
        for (const sec of sections) {
          const h = sec.querySelector("h2, h3, h4");
          const text = (h?.textContent || sec.getAttribute("aria-labelledby") || "").toLowerCase();
          
          const clone = sec.cloneNode(true) as HTMLElement;
          const cloneH = clone.querySelector("h2, h3, h4");
          if (cloneH) cloneH.remove();
          const inner = clone.innerHTML.trim();

          if (text.includes("hicimos")) {
            result.secHicimos = inner;
            matchedBySection = true;
          } else if (text.includes("aprend")) {
            result.secAprendi = inner;
            matchedBySection = true;
          } else if (text.includes("cost")) {
            result.secCosto = inner;
            matchedBySection = true;
          } else if (text.includes("qued")) {
            result.secQuedo = inner;
            matchedBySection = true;
          }
        }
      }

      if (matchedBySection) {
        return result;
      }

      // 2. Buscar encabezados <h2> (o <h3>/<h4>) en el cuerpo
      const headings = Array.from(doc.body.querySelectorAll("h2, h3, h4"));
      if (headings.length > 0) {
        let hasVlogHeadings = false;

        headings.forEach((heading) => {
          const text = (heading.textContent || "").toLowerCase();
          let targetKey: keyof VlogSections | null = null;

          if (text.includes("hicimos")) targetKey = "secHicimos";
          else if (text.includes("aprend")) targetKey = "secAprendi";
          else if (text.includes("cost")) targetKey = "secCosto";
          else if (text.includes("qued")) targetKey = "secQuedo";

          if (targetKey) {
            hasVlogHeadings = true;
            const siblingsHtml: string[] = [];
            let curr = heading.nextSibling;
            while (curr && !(curr.nodeType === Node.ELEMENT_NODE && ["H2", "H3", "H4"].includes((curr as Element).tagName))) {
              if (curr.nodeType === Node.ELEMENT_NODE) {
                siblingsHtml.push((curr as Element).outerHTML);
              } else if (curr.nodeType === Node.TEXT_NODE && curr.textContent?.trim()) {
                siblingsHtml.push(`<p>${curr.textContent.trim()}</p>`);
              }
              curr = curr.nextSibling;
            }
            result[targetKey] = siblingsHtml.join("\n").trim();
          }
        });

        if (hasVlogHeadings) {
          return result;
        }
      }
    } catch {
      // Fallback si DOMParser arroja error
    }
  }

  // 3. Fallback con expresiones regulares
  const lower = rawHtml.toLowerCase();
  const hasKeywords =
    lower.includes("hicimos") ||
    lower.includes("aprend") ||
    lower.includes("cost") ||
    lower.includes("qued");

  if (hasKeywords) {
    const h2Regex = /<h[2-4][^>]*>([\s\S]*?)<\/h[2-4]>/gi;
    let match: RegExpExecArray | null;
    const slices: { title: string; start: number; end: number }[] = [];

    while ((match = h2Regex.exec(rawHtml)) !== null) {
      slices.push({
        title: match[1],
        start: match.index,
        end: match.index + match[0].length,
      });
    }

    if (slices.length > 0) {
      for (let i = 0; i < slices.length; i++) {
        const slice = slices[i];
        const nextStart = i + 1 < slices.length ? slices[i + 1].start : rawHtml.length;
        const content = rawHtml.slice(slice.end, nextStart).trim();
        const t = slice.title.toLowerCase();

        if (t.includes("hicimos")) result.secHicimos = content;
        else if (t.includes("aprend")) result.secAprendi = content;
        else if (t.includes("cost")) result.secCosto = content;
        else if (t.includes("qued")) result.secQuedo = content;
      }
      return result;
    }
  }

  // Si no contiene encabezados de vlog, no perder nada: colocar todo en secHicimos
  result.secHicimos = rawHtml.trim();
  return result;
}

export const ALLOWED_HTML_TAGS = new Set([
  "p",
  "br",
  "h2",
  "h3",
  "h4",
  "strong",
  "em",
  "b",
  "i",
  "ul",
  "ol",
  "li",
  "a",
  "pre",
  "code",
  "blockquote",
]);

export function sanitizeEditorialHtml(rawHtml: string): string {
  if (typeof window === "undefined" || !rawHtml) return "";
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");

  const DISCARD_CONTENT_TAGS = new Set(["script", "style", "noscript", "iframe", "object", "embed"]);

  function cleanNode(node: Node): Node | null {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.cloneNode(true);
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    const el = node as HTMLElement;
    const tagName = el.tagName.toLowerCase();

    if (DISCARD_CONTENT_TAGS.has(tagName)) {
      return null;
    }

    if (!ALLOWED_HTML_TAGS.has(tagName)) {
      const fragment = document.createDocumentFragment();
      for (const child of Array.from(el.childNodes)) {
        const cleanedChild = cleanNode(child);
        if (cleanedChild) fragment.appendChild(cleanedChild);
      }
      return fragment;
    }

    const cleanEl = document.createElement(tagName);
    if (tagName === "a") {
      const href = el.getAttribute("href") ?? "";
      const isAllowedProtocol =
        href.startsWith("http://") ||
        href.startsWith("https://") ||
        href.startsWith("mailto:") ||
        href.startsWith("#") ||
        href.startsWith("/");
      if (isAllowedProtocol) {
        cleanEl.setAttribute("href", href);
      }
      const title = el.getAttribute("title");
      if (title) cleanEl.setAttribute("title", title);
    }

    for (const child of Array.from(el.childNodes)) {
      const cleanedChild = cleanNode(child);
      if (cleanedChild) cleanEl.appendChild(cleanedChild);
    }
    return cleanEl;
  }

  const container = document.createElement("div");
  for (const child of Array.from(doc.body.childNodes)) {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  }
  return container.innerHTML;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function renderLocalPreviewHtml(
  publication: Publicacion,
  template: Plantilla = PREVIEW_STANDARD_TEMPLATE,
): string {
  const theme = template.estructura.tema;
  const title = publication.titulo?.trim() || "Sin título";
  const content = publication.contenido && publication.contenido.trim()
    ? sanitizeEditorialHtml(publication.contenido)
    : '<p class="placeholder">Sin contenido redactado.</p>';
  const archivedNotice = publication.estado === "ARCHIVADA"
    ? '<p class="estado-archivada">🔒 Publicación archivada (Registro histórico terminal)</p>'
    : "";
  const color = theme.color_principal || "#9C5249";
  const width = theme.ancho_contenido_px || 760;

  // Resolución segura de imagen de portada (absoluta, base64 o relativa al sitio público)
  let resolvedCover = publication.imagen_portada;
  if (resolvedCover && resolvedCover.startsWith("/") && !resolvedCover.startsWith("//")) {
    resolvedCover = `https://blogdev-ivanna.vercel.app${resolvedCover}`;
  }

  const coverImageHtml = resolvedCover
    ? `<figure class="post-cover"><img src="${resolvedCover}" alt="${title}" class="post-cover-img" /></figure>`
    : "";

  const formattedDate = publication.creada_en
    ? new Date(publication.creada_en).toLocaleDateString("es-ES", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} | BlogDev</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root {
  --font-serif: "Fraunces", Georgia, serif;
  --font-sans: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --bg-page: #FBF8F3;
  --text-main: #2B2625;
  --accent-blush: #DDA7A5;
  --brand-clay: ${color};
  --border-subtle: #E8E2D9;
}
* { box-sizing: border-box; }
body {
  font-family: var(--font-sans);
  margin: 0;
  background: var(--bg-page);
  color: var(--text-main);
  line-height: 1.7;
  -webkit-font-smoothing: antialiased;
}
main {
  max-width: ${width}px;
  margin: 0 auto;
  padding: 3rem 1.5rem;
}
.post-header {
  margin-bottom: 2rem;
}
.post-eyebrow {
  font-size: 0.85rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--brand-clay);
  margin: 0 0 0.5rem;
}
.post-date {
  display: block;
  font-size: 0.9rem;
  color: #716866;
  margin-bottom: 1rem;
}
h1 {
  color: var(--text-main);
  font-size: clamp(2rem, 4vw, 2.75rem);
  font-family: var(--font-serif);
  font-weight: 500;
  margin: 0 0 1.5rem;
  line-height: 1.2;
}
.post-cover {
  margin: 0 0 2.25rem 0;
  border-radius: 12px;
  overflow: hidden;
  max-height: 480px;
  background: #EAE4DC;
}
.post-cover-img {
  width: 100%;
  height: auto;
  max-height: 480px;
  object-fit: cover;
  display: block;
}
.post-content h2 {
  color: var(--brand-clay);
  font-family: var(--font-serif);
  font-size: 1.65rem;
  margin-top: 2.25rem;
  margin-bottom: 0.85rem;
  line-height: 1.3;
}
.post-content h3 {
  color: var(--text-main);
  font-family: var(--font-serif);
  font-size: 1.35rem;
  margin-top: 1.75rem;
  margin-bottom: 0.65rem;
}
.post-content p {
  margin: 1.15rem 0;
  font-size: 1.075rem;
  color: #383230;
}
.post-content ul, .post-content ol {
  padding-left: 1.5rem;
  margin: 1.15rem 0;
}
.post-content li {
  margin-bottom: 0.5rem;
  font-size: 1.05rem;
}
.post-content blockquote {
  border-left: 4px solid var(--accent-blush);
  margin: 1.75rem 0;
  padding: 0.75rem 0 0.75rem 1.25rem;
  font-style: italic;
  font-family: var(--font-serif);
  font-size: 1.15rem;
  color: #4A4240;
  background: rgba(221, 167, 165, 0.08);
  border-radius: 0 8px 8px 0;
}
.post-content pre {
  background: #2B2625;
  color: #FBF8F3;
  padding: 1.25rem;
  border-radius: 8px;
  overflow-x: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.9rem;
  line-height: 1.5;
}
.post-content code {
  background: rgba(156, 82, 73, 0.08);
  color: var(--brand-clay);
  padding: 0.2rem 0.4rem;
  border-radius: 4px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.9em;
}
.post-content pre code {
  background: transparent;
  color: inherit;
  padding: 0;
}
.estado-archivada {
  color: #991B1B;
  font-size: 0.85rem;
  background: #FEE2E2;
  padding: 0.6rem 0.9rem;
  border-radius: 6px;
  border: 1px solid #FCA5A5;
  display: inline-block;
  margin-bottom: 1.5rem;
  font-weight: 600;
}
.placeholder {
  color: #8C827F;
  font-style: italic;
}
</style>
</head>
<body>
<main>
${archivedNotice}
<header class="post-header">
  <p class="post-eyebrow">BlogDev • Lectura</p>
  ${formattedDate ? `<time class="post-date">${formattedDate}</time>` : ""}
  <h1>${title}</h1>
</header>
${coverImageHtml}
<article class="post-content">${content}</article>
</main>
</body>
</html>`;
}

export const PREVIEW_METRICS_BLOGDEV: DailyMetric[] = [
  { metric_date: "2026-11-04", source: "ga4", users: 54, sessions: 72, page_views: 138 },
  { metric_date: "2026-11-04", source: "search_console", clicks: 22, impressions: 410, click_through_rate: 0.0537, average_position: 8.2 },
  { metric_date: "2026-11-05", source: "ga4", users: 61, sessions: 84, page_views: 165 },
  { metric_date: "2026-11-05", source: "search_console", clicks: 28, impressions: 480, click_through_rate: 0.0583, average_position: 7.9 },
  { metric_date: "2026-11-06", source: "ga4", users: 58, sessions: 79, page_views: 152 },
  { metric_date: "2026-11-06", source: "search_console", clicks: 25, impressions: 460, click_through_rate: 0.0543, average_position: 8.0 },
  { metric_date: "2026-11-07", source: "ga4", users: 72, sessions: 98, page_views: 194 },
  { metric_date: "2026-11-07", source: "search_console", clicks: 34, impressions: 560, click_through_rate: 0.0607, average_position: 7.4 },
  { metric_date: "2026-11-08", source: "ga4", users: 69, sessions: 91, page_views: 180 },
  { metric_date: "2026-11-08", source: "search_console", clicks: 31, impressions: 520, click_through_rate: 0.0596, average_position: 7.6 },
  { metric_date: "2026-11-09", source: "ga4", users: 80, sessions: 112, page_views: 225 },
  { metric_date: "2026-11-09", source: "search_console", clicks: 39, impressions: 630, click_through_rate: 0.0619, average_position: 7.1 },
  { metric_date: "2026-11-10", source: "ga4", users: 85, sessions: 119, page_views: 242 },
  { metric_date: "2026-11-10", source: "search_console", clicks: 42, impressions: 690, click_through_rate: 0.0609, average_position: 6.8 },
  { metric_date: "2026-11-11", source: "ga4", users: 92, sessions: 128, page_views: 265 },
  { metric_date: "2026-11-11", source: "search_console", clicks: 48, impressions: 750, click_through_rate: 0.0640, average_position: 6.5 },
  { metric_date: "2026-11-12", source: "ga4", users: 88, sessions: 121, page_views: 250 },
  { metric_date: "2026-11-12", source: "search_console", clicks: 44, impressions: 710, click_through_rate: 0.0620, average_position: 6.7 },
  { metric_date: "2026-11-13", source: "ga4", users: 96, sessions: 135, page_views: 280 },
  { metric_date: "2026-11-13", source: "search_console", clicks: 52, impressions: 820, click_through_rate: 0.0634, average_position: 6.2 },
  { metric_date: "2026-11-14", source: "ga4", users: 104, sessions: 146, page_views: 310 },
  { metric_date: "2026-11-14", source: "search_console", clicks: 57, impressions: 890, click_through_rate: 0.0640, average_position: 5.9 },
  { metric_date: "2026-11-15", source: "ga4", users: 99, sessions: 138, page_views: 295 },
  { metric_date: "2026-11-15", source: "search_console", clicks: 50, impressions: 810, click_through_rate: 0.0617, average_position: 6.3 },
  { metric_date: "2026-11-16", source: "ga4", users: 112, sessions: 158, page_views: 340 },
  { metric_date: "2026-11-16", source: "search_console", clicks: 61, impressions: 940, click_through_rate: 0.0649, average_position: 5.7 },
  { metric_date: "2026-11-17", source: "ga4", users: 78, sessions: 105, page_views: 215 },
  { metric_date: "2026-11-17", source: "search_console", clicks: 38, impressions: 610, click_through_rate: 0.0623, average_position: 6.0 },
];

export const PREVIEW_METRICS_LANDING: DailyMetric[] = [
  { metric_date: "2026-11-04", source: "ga4", users: 18, sessions: 24, page_views: 38 },
  { metric_date: "2026-11-04", source: "search_console", clicks: 6, impressions: 140, click_through_rate: 0.0429, average_position: 12.8 },
  { metric_date: "2026-11-05", source: "ga4", users: 22, sessions: 29, page_views: 45 },
  { metric_date: "2026-11-05", source: "search_console", clicks: 8, impressions: 165, click_through_rate: 0.0485, average_position: 12.4 },
  { metric_date: "2026-11-06", source: "ga4", users: 19, sessions: 25, page_views: 41 },
  { metric_date: "2026-11-06", source: "search_console", clicks: 7, impressions: 155, click_through_rate: 0.0452, average_position: 12.6 },
  { metric_date: "2026-11-07", source: "ga4", users: 26, sessions: 34, page_views: 55 },
  { metric_date: "2026-11-07", source: "search_console", clicks: 10, impressions: 190, click_through_rate: 0.0526, average_position: 11.9 },
  { metric_date: "2026-11-08", source: "ga4", users: 24, sessions: 31, page_views: 50 },
  { metric_date: "2026-11-08", source: "search_console", clicks: 9, impressions: 180, click_through_rate: 0.0500, average_position: 12.1 },
  { metric_date: "2026-11-09", source: "ga4", users: 29, sessions: 38, page_views: 62 },
  { metric_date: "2026-11-09", source: "search_console", clicks: 12, impressions: 215, click_through_rate: 0.0558, average_position: 11.5 },
  { metric_date: "2026-11-10", source: "ga4", users: 31, sessions: 42, page_views: 68 },
  { metric_date: "2026-11-10", source: "search_console", clicks: 13, impressions: 235, click_through_rate: 0.0553, average_position: 11.2 },
  { metric_date: "2026-11-11", source: "ga4", users: 35, sessions: 46, page_views: 74 },
  { metric_date: "2026-11-11", source: "search_console", clicks: 15, impressions: 260, click_through_rate: 0.0577, average_position: 10.9 },
  { metric_date: "2026-11-12", source: "ga4", users: 33, sessions: 44, page_views: 70 },
  { metric_date: "2026-11-12", source: "search_console", clicks: 14, impressions: 245, click_through_rate: 0.0571, average_position: 11.1 },
  { metric_date: "2026-11-13", source: "ga4", users: 38, sessions: 51, page_views: 82 },
  { metric_date: "2026-11-13", source: "search_console", clicks: 17, impressions: 290, click_through_rate: 0.0586, average_position: 10.6 },
  { metric_date: "2026-11-14", source: "ga4", users: 41, sessions: 55, page_views: 90 },
  { metric_date: "2026-11-14", source: "search_console", clicks: 19, impressions: 315, click_through_rate: 0.0603, average_position: 10.2 },
  { metric_date: "2026-11-15", source: "ga4", users: 37, sessions: 49, page_views: 80 },
  { metric_date: "2026-11-15", source: "search_console", clicks: 16, impressions: 285, click_through_rate: 0.0561, average_position: 10.7 },
  { metric_date: "2026-11-16", source: "ga4", users: 44, sessions: 60, page_views: 98 },
  { metric_date: "2026-11-16", source: "search_console", clicks: 21, impressions: 330, click_through_rate: 0.0636, average_position: 9.8 },
  { metric_date: "2026-11-17", source: "ga4", users: 28, sessions: 36, page_views: 58 },
  { metric_date: "2026-11-17", source: "search_console", clicks: 11, impressions: 200, click_through_rate: 0.0550, average_position: 10.4 },
];

export const PREVIEW_CONSTRUCTIONS_BLOGDEV: SolicitudConstruccion[] = [
  {
    solicitud_id: "sol-bdev-v14-uuid",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    revision_sitio: 14,
    estado: "GENERADA",
    artefacto_id: "art-bdev-v14-7f8a9b",
    checksum_artefacto: "a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0",
    ultimo_error: null,
    creado_en: "2026-11-16T18:25:00Z",
    actualizado_en: "2026-11-16T18:27:30Z",
  },
  {
    solicitud_id: "sol-bdev-v13-uuid",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    revision_sitio: 13,
    estado: "GENERADA",
    artefacto_id: "art-bdev-v13-4c5d6e",
    checksum_artefacto: "b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef01a",
    ultimo_error: null,
    creado_en: "2026-11-14T10:10:00Z",
    actualizado_en: "2026-11-14T10:12:15Z",
  },
];

export const PREVIEW_DEPLOYMENTS_BLOGDEV: OrdenDespliegue[] = [
  {
    orden_id: "ord-bdev-v14-uuid",
    solicitud_id: "sol-bdev-v14-uuid",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    revision_sitio: 14,
    estado: "DESPLEGADA",
    despliegue_externo_id: "dpl_6k7v8w9x0y1z_ready",
    destino_activado: "https://blogdev-staging.vercel.app",
    ultimo_error: null,
    creado_en: "2026-11-16T18:28:00Z",
    actualizado_en: "2026-11-16T18:30:12Z",
  },
  {
    orden_id: "ord-bdev-v13-uuid",
    solicitud_id: "sol-bdev-v13-uuid",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    revision_sitio: 13,
    estado: "DESPLEGADA",
    despliegue_externo_id: "dpl_5j6u7v8w9x0y_ready",
    destino_activado: "https://blogdev-staging.vercel.app",
    ultimo_error: null,
    creado_en: "2026-11-14T10:13:00Z",
    actualizado_en: "2026-11-14T10:15:20Z",
  },
];

export const PREVIEW_ACTIVITIES_BLOGDEV: ActividadItem[] = [
  {
    actividad_id: "act-bdev-dpl-14",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    sitio_nombre: "BlogDev",
    usuario_email: "ivanna@blogdev.local",
    tipo_accion: "DESPLIEGUE_SOLICITADO",
    modulo: "DESPLIEGUE",
    recurso_id: "ord-bdev-v14-uuid",
    recurso_nombre: "Despliegue rev. 14",
    estado_resultado: "EXITO",
    metadatos: {
      revision_sitio: 14,
      estado: "DESPLEGADA",
      despliegue_externo_id: "dpl_6k7v8w9x0y1z_ready",
      destino_activado: "https://blogdev-staging.vercel.app",
    },
    creado_en: "2026-11-16T18:28:00Z",
  },
  {
    actividad_id: "act-bdev-build-14",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    sitio_nombre: "BlogDev",
    usuario_email: "ivanna@blogdev.local",
    tipo_accion: "CONSTRUCCION_SOLICITADA",
    modulo: "DESPLIEGUE",
    recurso_id: "sol-bdev-v14-uuid",
    recurso_nombre: "Compilación rev. 14",
    estado_resultado: "EXITO",
    metadatos: {
      revision_sitio: 14,
      estado: "GENERADA",
      artefacto_id: "art-bdev-v14-7f8a9b",
    },
    creado_en: "2026-11-16T18:25:00Z",
  },
  {
    actividad_id: "act-bdev-dpl-13",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    sitio_nombre: "BlogDev",
    usuario_email: "ivanna@blogdev.local",
    tipo_accion: "DESPLIEGUE_SOLICITADO",
    modulo: "DESPLIEGUE",
    recurso_id: "ord-bdev-v13-uuid",
    recurso_nombre: "Despliegue rev. 13",
    estado_resultado: "EXITO",
    metadatos: {
      revision_sitio: 13,
      estado: "DESPLEGADA",
      despliegue_externo_id: "dpl_5j6u7v8w9x0y_ready",
      destino_activado: "https://blogdev-staging.vercel.app",
    },
    creado_en: "2026-11-14T10:13:00Z",
  },
  {
    actividad_id: "act-bdev-build-13",
    sitio_id: "d3b07384-d113-4b6e-9024-5d8f92b77a01",
    sitio_nombre: "BlogDev",
    usuario_email: "ivanna@blogdev.local",
    tipo_accion: "CONSTRUCCION_SOLICITADA",
    modulo: "DESPLIEGUE",
    recurso_id: "sol-bdev-v13-uuid",
    recurso_nombre: "Compilación rev. 13",
    estado_resultado: "EXITO",
    metadatos: {
      revision_sitio: 13,
      estado: "GENERADA",
      artefacto_id: "art-bdev-v13-4c5d6e",
    },
    creado_en: "2026-11-14T10:10:00Z",
  },
];

export const PREVIEW_CONSTRUCTIONS_LANDING: SolicitudConstruccion[] = [
  {
    solicitud_id: "sol-land-v3-uuid",
    sitio_id: "e4c18495-e224-4c7f-a135-6e9f03c88b02",
    revision_sitio: 3,
    estado: "GENERADA",
    artefacto_id: "art-land-v3-12ab34",
    checksum_artefacto: "c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef01234",
    ultimo_error: null,
    creado_en: "2026-11-10T14:10:00Z",
    actualizado_en: "2026-11-10T14:12:00Z",
  },
];

export const PREVIEW_DEPLOYMENTS_LANDING: OrdenDespliegue[] = [
  {
    orden_id: "ord-land-v3-uuid",
    solicitud_id: "sol-land-v3-uuid",
    sitio_id: "e4c18495-e224-4c7f-a135-6e9f03c88b02",
    revision_sitio: 3,
    estado: "DESPLEGADA",
    despliegue_externo_id: "dpl_land_3_ready",
    destino_activado: "https://ivannadev.vercel.app",
    ultimo_error: null,
    creado_en: "2026-11-10T14:13:00Z",
    actualizado_en: "2026-11-10T14:15:00Z",
  },
];

export const PREVIEW_ACTIVITIES_LANDING: ActividadItem[] = [
  {
    actividad_id: "act-land-dpl-3",
    sitio_id: "e4c18495-e224-4c7f-a135-6e9f03c88b02",
    sitio_nombre: "Landing Profesional",
    usuario_email: "ivanna@blogdev.local",
    tipo_accion: "DESPLIEGUE_SOLICITADO",
    modulo: "DESPLIEGUE",
    recurso_id: "ord-land-v3-uuid",
    recurso_nombre: "Despliegue rev. 3",
    estado_resultado: "EXITO",
    metadatos: {
      revision_sitio: 3,
      estado: "DESPLEGADA",
      despliegue_externo_id: "dpl_land_3_ready",
      destino_activado: "https://ivannadev.vercel.app",
    },
    creado_en: "2026-11-10T14:13:00Z",
  },
  {
    actividad_id: "act-land-build-3",
    sitio_id: "e4c18495-e224-4c7f-a135-6e9f03c88b02",
    sitio_nombre: "Landing Profesional",
    usuario_email: "ivanna@blogdev.local",
    tipo_accion: "CONSTRUCCION_SOLICITADA",
    modulo: "DESPLIEGUE",
    recurso_id: "sol-land-v3-uuid",
    recurso_nombre: "Compilación rev. 3",
    estado_resultado: "EXITO",
    metadatos: {
      revision_sitio: 3,
      estado: "GENERADA",
      artefacto_id: "art-land-v3-12ab34",
    },
    creado_en: "2026-11-10T14:10:00Z",
  },
];
