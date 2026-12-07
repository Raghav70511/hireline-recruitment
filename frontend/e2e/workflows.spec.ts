import { test, expect } from "@playwright/test";
import { login, api } from "./session";
test("directory totals and refreshed records come from Django", async ({
  page,
}) => {
  await login(page, "recruiter", true);
  const rows = (await api(page, "candidates")).data;
  await expect(page.locator(".kpi .k-value b").first()).toHaveText(
    String(rows.length),
  );
  await page.goto("/recruiter/candidates?view=" + rows[0].id);
  await expect(page.getByRole("dialog")).toContainText(rows[0].email);
});
test("viewer can read jobs and is denied writes", async ({ page }) => {
  await login(page, "viewer", true);
  await page.goto("/recruiter/jobs");
  await expect(
    page.getByRole("heading", { name: "Jobs", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Create job" })).toHaveCount(0);
  expect((await api(page, "jobs", "POST", {})).status).toBe(403);
});

test("staff sign in through Django Admin and return there from a recruitment route", async ({
  page,
}) => {
  await page.goto("/admin/");
  await page.locator('input[name="username"]').fill("admin@example.test");
  await page.locator('input[name="password"]').fill(process.env.E2E_PASSWORD!);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/admin\/$/);
  await page.goto("/recruiter/dashboard");
  await expect(page).toHaveURL(/\/admin\/$/);
  await expect(
    page.getByRole("heading", { name: "Site administration" }),
  ).toBeVisible();
});
