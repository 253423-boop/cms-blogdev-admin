/** @vitest-environment jsdom */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "./LoginForm";
import { login } from "../../lib/api1";

vi.mock("../../lib/api1", () => ({
  ApiError: class ApiError extends Error {},
  login: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

describe("LoginForm", () => {
  it("prevents a native GET submission and authenticates through the API client", async () => {
    vi.mocked(login).mockResolvedValue({ usuario_id: "user-id", email: "admin@example.test", rol: "ADMINISTRADOR", vence_en: "2026-10-27T14:00:00Z" });
    const onAuthenticated = vi.fn();
    render(<LoginForm onAuthenticated={onAuthenticated} />);

    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "admin@example.test" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "password" } });
    const form = screen.getByRole("button", { name: "Entrar al panel" }).closest("form");

    expect(form?.getAttribute("method")).toBe("post");
    expect(form?.getAttribute("action")).toBe("/login/");
    expect(fireEvent.submit(form!)).toBe(false);
    await waitFor(() => expect(login).toHaveBeenCalledWith("admin@example.test", "password"));
    expect(onAuthenticated).toHaveBeenCalledOnce();
  });
});
