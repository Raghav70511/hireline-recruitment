import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { login, api } from "./session";

const demo = readFileSync(
  new URL("../public/demo-candidates.csv", import.meta.url),
);

test("CSV review imports five records and persists them on Candidates", async ({
  page,
}) => {
  await login(page, "recruiter", true);
  const before = (await api(page, "candidates")).data;
  const jobs = (await api(page, "jobs")).data;
  expect(
    jobs.some(
      (job: { id: string }) =>
        job.id === "e2900e42-4a6d-52f0-b160-dbfecec0ef82",
    ),
  ).toBe(true);
  await page.goto("/recruiter/import");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "demo.csv", mimeType: "text/csv", buffer: demo });
  await expect(page.getByLabel("Applied job", { exact: true })).toHaveValue(
    "jobId",
  );
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("5 valid · 3 with issues")).toBeVisible();
  const errors = page.getByRole("region", { name: "Row validation errors" });
  await expect(errors).toContainText("Duplicate email");
  await expect(errors).toContainText("Email: Invalid email");
  await expect(errors).toContainText("Full name: Required");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Confirm import", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Confirm import", exact: true })
    .click();
  await expect(
    page.getByText("5 candidates imported · 3 rows skipped"),
  ).toBeVisible();
  const after = (await api(page, "candidates")).data;
  expect(after.length).toBe(before.length + 5);
  await page.goto("/recruiter/candidates");
  await page.reload();
  for (const name of [
    "Aarav Mehta",
    "Priya Sharma",
    "Neha Gupta",
    "Rohan Verma",
    "Sneha Jain",
  ]) {
    await page.getByRole("textbox", { name: "Search candidates" }).fill(name);
    await expect(
      page.getByRole("button").filter({ hasText: name }).first(),
    ).toBeVisible();
  }
});

test("unsupported availability shows row errors and prevents an empty import", async ({
  page,
}) => {
  await login(page, "recruiter", true);
  await page.goto("/recruiter/import");
  const invalid = Buffer.from(
    demo
      .toString()
      .replaceAll("Available", "Immediate")
      .replaceAll("Serving notice", "15 days"),
  );
  await page
    .locator('input[type="file"]')
    .setInputFiles({
      name: "invalid.csv",
      mimeType: "text/csv",
      buffer: invalid,
    });
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("0 valid · 8 with issues")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Row validation errors" }),
  ).toContainText("Use Available, Serving notice, or Unavailable");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Confirm import", exact: true }),
  ).toBeDisabled();
});
