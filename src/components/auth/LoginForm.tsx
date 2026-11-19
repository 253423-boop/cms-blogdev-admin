import { useState } from "react";
import type { SyntheticEvent } from "react";
import { ApiError, login } from "../../lib/api1";

export function validateCredentials(email: string, password: string): string | undefined {
  if (!email.trim() || !password) return "Introduce tu correo y contraseña.";
  return undefined;
}

interface LoginFormProps {
  onAuthenticated?: () => void;
}

export function LoginForm({ onAuthenticated = () => window.location.assign("/panel/") }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const validationError = validateCredentials(email, password);
    if (validationError) return setError(validationError);

    setSubmitting(true);
    setError(undefined);
    try {
      await login(email.trim(), password);
      onAuthenticated();
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : undefined;
      if (apiError?.code === "CREDENCIALES_INVALIDAS") {
        setError("Correo electrónico o contraseña incorrectos.");
      } else if (apiError?.code === "BACKEND_NO_DISPONIBLE" || apiError?.code === "CONEXION_NO_DISPONIBLE") {
        setError(
          apiError.message ||
            "El servidor backend en AWS EC2 está apagado o no responde. Verifica que la instancia esté encendida."
        );
      } else {
        setError(apiError?.message ?? "No fue posible iniciar sesión. Verifica tu conexión.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="login-form" method="post" action="/login/" onSubmit={submit} noValidate>
      <label htmlFor="login-email">
        <span>Correo electrónico</span>
        <input
          id="login-email"
          type="email"
          name="email"
          autoComplete="username"
          placeholder="admin@ejemplo.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={submitting}
          required
        />
      </label>

      <label htmlFor="login-password">
        <span>Contraseña</span>
        <div className="login-form__password-wrapper">
          <input
            id="login-password"
            type={showPassword ? "text" : "password"}
            name="password"
            autoComplete="current-password"
            placeholder="••••••••••••"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={submitting}
            required
          />
          <button
            type="button"
            className="login-form__password-toggle"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Ocultar contraseña" : "Ver contraseña"}
            tabIndex={-1}
          >
            {showPassword ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>
      </label>

      {error && (
        <div className="login-form__error" role="alert">
          <p style={{ margin: 0 }}>{error}</p>
        </div>
      )}

      <button type="submit" disabled={submitting}>
        {submitting ? (
          <>
            <svg className="login-spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ animation: "spin 1s linear infinite" }} aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-6.219-8.56" />
            </svg>
            <span>Comprobando acceso...</span>
          </>
        ) : (
          <span>Entrar al panel</span>
        )}
      </button>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </form>
  );
}
