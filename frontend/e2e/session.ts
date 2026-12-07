import { type Page, expect } from "@playwright/test";
export async function login(page: Page, user: string, staff = false) {
  await page.goto(staff ? "/login" : "/candidate/login");
  await page
    .getByLabel("Email", { exact: true })
    .fill(user + "@hireline.example");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp((staff ? "recruiter" : "candidate") + "/dashboard"),
  );
}
export async function api(
  page: Page,
  path: string,
  method = "GET",
  body?: unknown,
) {
  return page.evaluate(
    async ({ path, method, body }) => {
      const r = await fetch("/api/" + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": document.cookie.match(/csrftoken=([^;]+)/)?.[1] || "",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: r.status, data: await r.json() };
    },
    { path, method, body },
  );
}
