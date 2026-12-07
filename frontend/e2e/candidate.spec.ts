import { test, expect } from "@playwright/test";
import { login, api } from "./session";
test("publish, discover, submit, recruiter review, stage and confirmed AI update, then close", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  await login(page, "recruiter", true);
  const seeker = await browser.newPage({ baseURL: "http://127.0.0.1:5174" });
  await login(seeker, "james");
  await seeker.goto("/candidate/jobs");
  await page.goto("/recruiter/jobs");
  await page.getByRole("button", { name: "Create job" }).click();
  const d = page.getByRole("dialog");
  for (const [label, value] of [
    ["Job title", "Accessibility Engineer"],
    ["Department", "Engineering"],
    ["Location", "Remote"],
    ["Experience requirement", "3–5 years"],
    ["Job description", "Build accessible React interfaces."],
  ])
    await d.getByLabel(label, { exact: true }).fill(value);
  await d.getByRole("button", { name: "Save job" }).click();
  await expect(d).toHaveCount(0);
  await seeker.reload();
  await seeker.getByLabel("Search jobs").fill("Accessibility");
  await seeker
    .getByLabel("Department", { exact: true })
    .selectOption("Engineering");
  await seeker.getByRole("link", { name: "View details" }).click();
  await seeker.getByRole("link", { name: "Apply now" }).click();
  await seeker.getByRole("button", { name: "Continue" }).click();
  await seeker.getByRole("button", { name: "Continue" }).click();
  await seeker
    .getByLabel("Cover letter (optional)")
    .fill("I build accessible React products.");
  await seeker.getByRole("button", { name: "Continue" }).click();
  await seeker.getByRole("button", { name: "Submit application" }).click();
  await seeker.getByRole("link", { name: "View application" }).click();
  const id = seeker.url().split("/").at(-1)!;
  await page.goto("/recruiter/candidates?view=" + id);
  await expect(d).toContainText("I build accessible React products.");
  await expect(d).toContainText("Resume.docx");
  await d.getByRole("button", { name: "Close" }).click();
  await page.goto("/recruiter/pipeline");
  const card = page
    .locator(".candidate-card")
    .filter({ hasText: "Accessibility Engineer" });
  await card.getByRole("combobox").selectOption("Interview");
  await expect(card.getByRole("combobox")).toHaveValue("Interview");
  await seeker.reload();
  await expect(seeker.locator(".status-list")).toContainText("Interview");
  await expect(
    seeker.getByText("Application moved to Interview", { exact: true }),
  ).toBeVisible();
  await page.goto("/recruiter/assistant");
  await page
    .getByLabel("Message", { exact: true })
    .fill("Move " + id + " to Offer");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(
    page.getByRole("button", { name: "Confirm change" }),
  ).toBeVisible();
  expect((await api(seeker, "candidate/applications/" + id)).data.stage).toBe(
    "Interview",
  );
  await page.getByRole("button", { name: "Confirm change" }).click();
  await expect(page.getByText("Stage change applied")).toBeVisible();
  await seeker.reload();
  await expect(seeker.locator(".status-list")).toContainText("Offer");
  const application = (await api(seeker, "candidate/applications/" + id)).data;
  expect(
    (await api(seeker, "candidate/applications", "POST", application.submitted))
      .status,
  ).toBe(409);
  await page.goto("/recruiter/jobs?edit=" + application.jobId);
  await d
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("Closed");
  await d.getByRole("button", { name: "Save job" }).click();
  await expect(d).toHaveCount(0);
  await seeker.reload();
  await expect(seeker.getByText("Job closed", { exact: true })).toBeVisible();
  expect(
    (await api(seeker, "candidate/applications", "POST", application.submitted))
      .data.message,
  ).toContain("no longer open");
  await seeker.goto("/candidate/jobs");
  await seeker.reload();
  await seeker.getByLabel("Search jobs").fill("Accessibility");
  await expect(
    seeker.getByText("No open roles match your search."),
  ).toBeVisible();
});

test("new account starts empty and persists its upload and bookmark", async ({
  page,
}) => {
  await page.goto("/candidate/register");
  await page.getByLabel("Full name").fill("New Applicant");
  const email = "applicant-" + Date.now() + "@example.org";
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.E2E_PASSWORD!);
  await page.getByLabel("Confirm password").fill(process.env.E2E_PASSWORD!);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, New" }),
  ).toBeVisible();
  await expect(page.locator(".kpi .k-value b").first()).toHaveText("0");
  await page.goto("/candidate/resume");
  await page
    .getByLabel("Upload resume file")
    .setInputFiles({
      name: "application.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\nUploaded resume"),
    });
  await page.getByRole("link", { name: "Open file" }).waitFor();
  await page.reload();
  const url = await page
    .getByRole("link", { name: "Open file" })
    .getAttribute("href");
  const file = await page.request.get(url!);
  expect((await file.body()).toString()).toContain("Uploaded resume");
  await page.goto("/candidate/jobs");
  await page
    .getByRole("button", { name: /^Save / })
    .first()
    .click();
  await page.getByRole("button", { name: /^Unsave / }).waitFor();
  await page.goto("/candidate/saved-jobs");
  await expect(page.locator(".job-card")).toHaveCount(1);
});
