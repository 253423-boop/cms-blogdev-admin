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
      setError(apiError?.code === "CREDENCIALES_INVALIDAS" ? "Correo o contraseña incorrectos." : apiError?.message ?? "No fue posible iniciar sesión.");
    } finally {
      setSubmitting(false);
    }
  }

  return <form className="login-form" method="post" action="/login/" onSubmit={submit} noValidate>
    <label>Correo electrónico<input type="email" name="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
    <label>Contraseña<input type="password" name="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
    {error && <p className="login-form__error" role="alert">{error}</p>}
    <button type="submit" disabled={submitting}>{submitting ? "Comprobando acceso..." : "Entrar al panel"}</button>
  </form>;
}
