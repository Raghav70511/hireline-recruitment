import { expect, test, type Page } from "@playwright/test";
import { api, login } from "./session";

async function checkNavigation(page: Page, portal: string, pages: string[]) {
  const links = page.locator("aside nav a");
  await expect(links).toHaveCount(pages.length);
  expect(
    await links.evaluateAll((items) =>
      items.map((item) => item.getAttribute("href")).sort(),
    ),
  ).toEqual(pages.map((path) => "/" + portal + "/" + path).sort());
}

test("each portal keeps its entry point across shared tabs, refresh and account changes", async ({
  page,
  context,
}) => {
  await login(page, "james");
  await page.goto("/");
  await expect(page).toHaveURL(/\/candidate\/dashboard$/);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Welcome back, James" }),
  ).toBeVisible();
  await checkNavigation(page, "candidate", [
    "dashboard",
    "jobs",
    "applications",
    "saved-jobs",
    "profile",
    "resume",
    "notifications",
    "settings",
  ]);
  expect((await api(page, "jobs")).status).toBe(403);

  const staff = await context.newPage();
  for (const path of ["/login", "/recruiter/dashboard"]) {
    await staff.goto(path);
    await expect(staff).toHaveURL(/\/login$/);
    await expect(
      staff.getByRole("heading", { name: "Recruiter sign in" }),
    ).toBeVisible();
    await expect(staff.locator("aside")).toHaveCount(0);
  }
  await staff.getByRole("button", { name: "Sign out to continue" }).click();
  await expect(
    staff.getByRole("heading", { name: "Welcome to Hireline" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/candidate\/login$/);
  expect((await api(staff, "auth/me")).data.account).toBeNull();

  await login(staff, "recruiter", true);
  await staff.goto("/");
  await expect(staff).toHaveURL(/\/recruiter\/dashboard$/);
  await staff.reload();
  await expect(
    staff.getByRole("heading", { name: "Recruitment overview" }),
  ).toBeVisible();
  await checkNavigation(staff, "recruiter", [
    "dashboard",
    "jobs",
    "candidates",
    "pipeline",
    "import",
    "documents",
    "assistant",
    "settings",
  ]);
  expect((await api(staff, "candidate/workspace")).status).toBe(403);
  await page.goto("/candidate/profile");
  await expect(page).toHaveURL(/\/candidate\/login$/);
  await expect(
    page.getByRole("heading", { name: "Candidate sign in" }),
  ).toBeVisible();
  await expect(page.locator("aside")).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out to continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome to Hireline" }),
  ).toBeVisible();
  await expect(staff).toHaveURL(/\/login$/);
  await login(page, "maya");
  await expect(
    page.getByRole("heading", { name: "Welcome back, Maya" }),
  ).toBeVisible();
  const workspace = (await api(page, "candidate/workspace")).data;
  expect(workspace.account.email).toBe("maya@hireline.example");
  await expect(page.getByText("Welcome back, James")).toHaveCount(0);
  await expect(
    staff.getByRole("heading", { name: "Recruiter sign in" }),
  ).toBeVisible();
});
