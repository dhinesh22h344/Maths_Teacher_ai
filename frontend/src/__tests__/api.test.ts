import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getToken, setToken, clearToken, signup, login, fetchMe } from "../api";

describe("token helpers", () => {
  afterEach(() => { localStorage.clear(); });

  it("returns null when no token stored", () => {
    expect(getToken()).toBeNull();
  });

  it("stores and retrieves a token", () => {
    setToken("abc123");
    expect(getToken()).toBe("abc123");
  });

  it("clears the stored token", () => {
    setToken("abc123");
    clearToken();
    expect(getToken()).toBeNull();
  });
});

describe("auth API functions", () => {
  beforeEach(() => { vi.stubGlobal("fetch", vi.fn()); });
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

  it("signup returns token response on success", async () => {
    const mockPayload = {
      access_token: "tok123",
      token_type: "bearer",
      user: { id: 1, email: "a@b.com", name: "A" },
    };
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(mockPayload), { status: 200 })
    );
    const result = await signup("a@b.com", "pass");
    expect(result.access_token).toBe("tok123");
    expect(result.user.email).toBe("a@b.com");
  });

  it("signup sends correct request body", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: "t", token_type: "bearer", user: { id: 1, email: "x@y.com", name: "X" } }), { status: 200 })
    );
    await signup("x@y.com", "password", "Xavier");
    const [, init] = vi.mocked(fetch).mock.calls[0];
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body).toEqual({ email: "x@y.com", password: "password", name: "Xavier" });
  });

  it("signup throws error message from API on failure", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Email already registered" }), { status: 400 })
    );
    await expect(signup("a@b.com", "pass")).rejects.toThrow("Email already registered");
  });

  it("login returns token response on success", async () => {
    const mockPayload = {
      access_token: "tok456",
      token_type: "bearer",
      user: { id: 2, email: "b@c.com", name: "B" },
    };
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify(mockPayload), { status: 200 })
    );
    const result = await login("b@c.com", "pass");
    expect(result.access_token).toBe("tok456");
  });

  it("login throws on invalid credentials", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Invalid email or password" }), { status: 401 })
    );
    await expect(login("b@c.com", "wrong")).rejects.toThrow("Invalid email or password");
  });

  it("fetchMe returns null when no token set", async () => {
    const result = await fetchMe();
    expect(result).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("fetchMe returns user when token is valid", async () => {
    setToken("validtoken");
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 1, email: "a@b.com", name: "A" }), { status: 200 })
    );
    const user = await fetchMe();
    expect(user?.email).toBe("a@b.com");
  });

  it("fetchMe sends Authorization header", async () => {
    setToken("mytoken");
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 1, email: "a@b.com", name: "A" }), { status: 200 })
    );
    await fetchMe();
    const [, init] = vi.mocked(fetch).mock.calls[0];
    expect((init as RequestInit).headers).toMatchObject({ Authorization: "Bearer mytoken" });
  });

  it("fetchMe returns null on non-ok response (expired token)", async () => {
    setToken("expiredtoken");
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: "Unauthorized" }), { status: 401 })
    );
    const user = await fetchMe();
    expect(user).toBeNull();
  });
});
