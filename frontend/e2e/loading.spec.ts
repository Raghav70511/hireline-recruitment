import { expect, test } from "@playwright/test";
import { login } from "./session";

test("session and portal skeletons give way to the authorized content", async ({
  page,
}) => {
  let release!: () => void;
  let gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/auth/me", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/");
  const loading = page.getByRole("status", { name: "Loading page" });
  await expect(loading).toBeVisible();
  release();
  await expect(
    page.getByRole("heading", { name: "Welcome to Hireline" }),
  ).toBeVisible();
  await page.unroute("**/api/auth/me");

  gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/candidate/workspace", async (route) => {
    await gate;
    await route.continue();
  });
  await login(page, "james");
  await expect(page.locator("main .sk-dashboard")).toBeVisible();
  await expect(page.locator(".sidebar")).toBeVisible();
  release();
  await expect(
    page.getByRole("heading", { name: "Welcome back, James" }),
  ).toBeVisible();
  await expect(loading).toHaveCount(0);
});

test("recruiter documents load inside the signed-in shell", async ({
  page,
}) => {
  await login(page, "recruiter", true);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/documents", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/recruiter/documents");
  await expect(page.locator(".content main .sk-table")).toBeVisible();
  await expect(page.locator(".sidebar")).toBeVisible();
  release();
  await expect(
    page.getByRole("heading", { name: "Policy library" }),
  ).toBeVisible();
  await expect(page.getByRole("status", { name: "Loading page" })).toHaveCount(
    0,
  );
});
