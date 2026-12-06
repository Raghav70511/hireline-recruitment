import { test, expect, type Page } from "@playwright/test";
async function login(
  page: Page,
  email = "james.wilson@example.com",
  recruiter = false,
) {
  await page.goto(recruiter ? "/login" : "/candidate/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Hireline123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/dashboard$/);
}
async function api(p: Page, path: string, method = "GET", body?: unknown) {
  return p.evaluate(
    async ({ path, method, body }) => {
      const role =
        sessionStorage.getItem("hireline.session") ||
        localStorage.getItem("hireline.session") ||
        "";
      const token =
        sessionStorage.getItem("hireline.session.token") ||
        localStorage.getItem("hireline.session.token") ||
        "";
      const r = await fetch("/api/" + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          "X-Demo-Role": role,
          "X-Candidate-Session": token,
        },
        body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
      });
      return { status: r.status, data: await r.json() };
    },
    { path, method, body },
  );
}
test("publish, discover, submit, recruiter review, stage and confirmed AI update, then close", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await login(page, "recruiter@defitex.demo", true);
  const seeker = await context.newPage();
  await login(seeker);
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
  await expect(d).toContainText("James-Wilson-Resume.pdf");
  await d.getByRole("button", { name: "Close" }).click();
  await page.goto("/recruiter/pipeline");
  const card = page
    .locator(".candidate-card")
    .filter({ hasText: "Accessibility Engineer" });
  await card.getByRole("combobox").selectOption("Interview");
  await expect(seeker.locator(".status-list")).toContainText("Interview");
  await expect(
    seeker.getByText("Interview stage update", { exact: true }),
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
  await expect(seeker.getByText("Job closed", { exact: true })).toBeVisible();
  expect(
    (await api(seeker, "candidate/applications", "POST", application.submitted))
      .data.message,
  ).toContain("no longer open");
  await seeker.goto("/candidate/jobs");
  await seeker.getByLabel("Search jobs").fill("Accessibility");
  await expect(
    seeker.getByText("No open roles match your search."),
  ).toBeVisible();
});
test("candidate isolation, protected routes and stage ownership", async ({
  page,
  context,
}) => {
  await page.goto("/candidate/profile");
  await expect(page).toHaveURL(/candidate\/login/);
  await login(page);
  const own = (await api(page, "candidate/applications")).data;
  expect(own.length).toBeGreaterThan(1);
  expect(JSON.stringify(own)).not.toContain('"notes"');
  const other = await context.newPage();
  await login(other, "maya.rivera@example.com");
  expect((await api(other, "candidate/applications/" + own[0].id)).status).toBe(
    404,
  );
  expect(
    (
      await api(other, "candidate/applications/" + own[0].id, "PATCH", {
        stage: "Hired",
      })
    ).status,
  ).toBe(403);
  for (const path of [
    "jobs",
    "documents",
    "activity",
    "candidates",
    "assistant/chat",
    "assistant/actions/no/confirm",
  ])
    expect(
      (await api(other, path, path.startsWith("assistant") ? "POST" : "GET"))
        .status,
    ).toBe(403);
  await other.goto("/recruiter/jobs");
  await expect(other).toHaveURL(/candidate\/dashboard/);
  await expect(
    other.getByRole("heading", { name: "Welcome back, Maya" }),
  ).toBeVisible();
});
test("register, edit profile, validate and replace resume, bookmark, persist and sign back in", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/candidate/register");
  await page.getByLabel("Full name").fill("Riley Sample");
  await page.getByLabel("Email", { exact: true }).fill("riley@example.com");
  await page.getByLabel("Password", { exact: true }).fill("DemoOnly123");
  await page.getByLabel("Confirm password").fill("DemoOnly123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Riley" }),
  ).toBeVisible();
  await page.goto("/candidate/profile");
  await page.getByLabel("Location", { exact: true }).fill("Bengaluru");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status")).toHaveText("Profile saved.");
  await page.reload();
  await expect(page.getByLabel("Location", { exact: true })).toHaveValue(
    "Bengaluru",
  );
  await page.goto("/candidate/resume");
  const input = page.getByLabel("Upload resume file");
  await input.setInputFiles({
    name: "wrong.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("demo"),
  });
  await expect(page.getByRole("alert")).toContainText("PDF or DOCX");
  await input.setInputFiles({
    name: "Profile.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("demo"),
  });
  await expect(page.getByText("Profile.pdf", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Replace" }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Upload resume file")
    .setInputFiles({
      name: "Updated.docx",
      mimeType: "application/octet-stream",
      buffer: Buffer.from("demo"),
    });
  await expect(page.getByText("Updated.docx", { exact: true })).toBeVisible();
  await page.goto("/candidate/jobs");
  await page.getByLabel("Search jobs").fill("Frontend");
  await page
    .getByRole("button", { name: "Save Frontend Engineer", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Unsave Frontend Engineer", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Saved jobs", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: "Frontend Engineer", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByLabel("Email", { exact: true }).fill("riley@example.com");
  await page.getByLabel("Password", { exact: true }).fill("DemoOnly123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back, Riley" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() =>
      JSON.stringify(localStorage).includes("DemoOnly123"),
    ),
  ).toBe(false);
});
test("mobile navigation and notification read state", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await expect(
    page.getByRole("heading", { name: "Welcome back, James" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByLabel("Open navigation").click();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Notifications", exact: true })
    .click();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(
    page.getByText("0 unread updates from your job search."),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Mark all as read" }),
  ).toBeDisabled();
});
