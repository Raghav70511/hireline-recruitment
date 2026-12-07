import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

it("sends credentials and refreshes CSRF headers after login", async () => {
  vi.resetModules();
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      new Response('{"account":null}', {
        headers: { "X-CSRFToken": "initial-token" },
      }),
    )
    .mockResolvedValueOnce(
      new Response('{"id":"account"}', {
        headers: { "X-CSRFToken": "rotated-token" },
      }),
    )
    .mockResolvedValueOnce(new Response('{"ok":true}'));
  vi.stubGlobal("fetch", fetch);
  const { api } = await import("@/services/api");
  await api("auth/me");
  await api("auth/login", "POST", {
    email: "recruiter@example.test",
    password: "test-only",
  });
  await api("auth/logout", "POST");
  expect(fetch.mock.calls[1][1]).toMatchObject({
    credentials: "include",
    headers: { "X-CSRFToken": "initial-token" },
  });
  expect(fetch.mock.calls[2][1].headers["X-CSRFToken"]).toBe("rotated-token");
});
