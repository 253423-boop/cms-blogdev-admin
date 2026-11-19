const apiBaseUrl = (import.meta.env.PUBLIC_API1_BASE_URL ?? "/api1").replace(/\/$/, "");

interface RouteContext {
  url: URL;
  request: Request;
  redirect: (path: string) => Response;
}

export async function guardAdminRoute(context: RouteContext, next: () => Promise<Response>): Promise<Response> {
  const { pathname, searchParams } = context.url;
  const isLogin = pathname === "/login/" || pathname === "/login";
  const isPanel = pathname === "/panel/" || pathname === "/panel" || pathname.startsWith("/panel/");
  if (!isLogin && !isPanel) return next();

  const cookieHeader = context.request.headers.get("cookie") ?? "";

  // Mecanismo seguro de Vista Previa Visual (exclusivo para desarrollo local con EC2 apagada)
  // Totalmente excluido de produccion por import.meta.env.DEV (dead code elimination)
  const isDevPreview = import.meta.env.DEV && (searchParams.get("preview") === "true" || cookieHeader.includes("cms_preview_mode=true"));
  if (isDevPreview && isPanel) {
    const response = await next();
    if (!cookieHeader.includes("cms_preview_mode=true")) {
      response.headers.append("set-cookie", "cms_preview_mode=true; Path=/; SameSite=Lax");
    }
    return response;
  }

  // Si visita el login sin cookie de sesion, servir el formulario de inmediato
  if (isLogin && !cookieHeader.includes("cms_blogdev_session")) {
    return next();
  }

  try {
    const authUrl = apiBaseUrl.startsWith("http")
      ? `${apiBaseUrl}/auth/me`
      : new URL(`${apiBaseUrl.replace(/^\/?/, "/")}/auth/me`, context.url).toString();
    const session = await fetch(authUrl, {
      headers: { Cookie: cookieHeader },
      signal: AbortSignal.timeout(3000),
    });
    if (session.ok) {
      const response = isLogin ? context.redirect("/panel/") : await next();
      const renewedCookie = session.headers.get("set-cookie");
      if (renewedCookie) response.headers.append("set-cookie", renewedCookie);
      return response;
    }
  } catch {
    return isPanel ? context.redirect("/login/?reason=conexion") : next();
  }

  return isPanel ? context.redirect("/login/?reason=sesion") : next();
}
