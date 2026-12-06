import { test, expect, type Page } from "@playwright/test";
async function open(page: Page, label: string) {
  await page
    .getByRole("navigation")
    .getByRole("link", { name: label, exact: true })
    .click();
}
test("dashboard, CSV review, import and persistence", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Recruitment overview" }),
  ).toBeVisible();
  await expect(page.locator(".kpi").first()).toContainText("48");
  await open(page, "Import CSV");
  await page
    .locator("input[type=file]")
    .setInputFiles("public/sample-candidates.csv");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("2 valid · 2 with issues")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByText("Duplicate email", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Confirm import" }).click();
  await expect(
    page.getByText("2 candidates imported · 2 rows skipped"),
  ).toBeVisible();
  await open(page, "Overview");
  await page.reload();
  await expect(page.locator(".kpi").first()).toContainText("50");
});
test("assistant approval, cancellation and stale proposals", async ({
  page,
}) => {
  await page.goto("/");
  await open(page, "AI Assistant AI");
  const message = page.getByRole("textbox", { name: "Message" });
  const ask = async (text: string) => {
    await message.fill(text);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(
      page.getByRole("button", { name: "Confirm change" }),
    ).toBeVisible();
  };
  await ask("Move Olivia Bennett to Interview");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByText("Proposal cancelled")).toBeVisible();
  await ask("Move Olivia Bennett to Interview");
  await open(page, "Hiring pipeline");
  await page.getByLabel("Stage for Olivia Bennett").selectOption("Shortlisted");
  await expect(page.getByLabel("Stage for Olivia Bennett")).toHaveValue(
    "Shortlisted",
  );
  await open(page, "AI Assistant AI");
  await page.getByRole("button", { name: "Confirm change" }).click();
  await expect(page.getByRole("alert")).toHaveText(/Candidate changed/);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await ask("Move Olivia Bennett to Interview");
  await page.getByRole("button", { name: "Confirm change" }).click();
  await expect(page.getByText("Stage change applied")).toBeVisible();
  await open(page, "Hiring pipeline");
  await expect(page.getByLabel("Stage for Olivia Bennett")).toHaveValue(
    "Interview",
  );
});
test("login guard, viewer permissions and mobile navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/recruiter/jobs");
  await expect(page).toHaveURL(/login/);
  await page.getByLabel("Email", { exact: true }).fill("viewer@defitex.demo");
  await page.getByLabel("Password", { exact: true }).fill("Hireline123");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(
    page.getByRole("heading", { name: "Recruitment overview" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await open(page, "Candidates");
  await expect(page.getByRole("button", { name: "Add candidate" })).toHaveCount(
    0,
  );
  const status = await page.evaluate(
    async () =>
      (
        await fetch("/api/candidates/CAN-1001", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Demo-Role": "Viewer",
          },
          body: JSON.stringify({ stage: "Hired" }),
        })
      ).status,
  );
  expect(status).toBe(403);
});
test("job and candidate CRUD with linked job deletion protection", async ({
  page,
}) => {
  await page.goto("/");
  await open(page, "Jobs");
  await page.getByRole("button", { name: "Create job" }).click();
  const dialog = page.getByRole("dialog");
  for (const [label, value] of [
    ["Job title", "QA Analyst"],
    ["Department", "Quality"],
    ["Location", "Remote"],
    ["Experience requirement", "3 years"],
    ["Job description", "Review releases."],
  ])
    await dialog.getByLabel(label, { exact: true }).fill(value);
  await dialog.getByRole("button", { name: "Save job" }).click();
  await expect(dialog).toHaveCount(0);
  await open(page, "Candidates");
  await page.getByRole("button", { name: "Add candidate" }).click();
  for (const [label, value] of [
    ["Full name", "Jo Quinn"],
    ["Email", "jo@example.com"],
    ["Phone number", "2025550111"],
    ["Years of experience", "4"],
    ["Notice period (days)", "15"],
  ])
    await dialog.getByLabel(label, { exact: true }).fill(value);
  await dialog.getByLabel("Applied job").selectOption({ label: "QA Analyst" });
  await dialog.getByRole("button", { name: "Save candidate" }).click();
  await expect(dialog).toHaveCount(0);
  await open(page, "Jobs");
  await page.getByRole("button", { name: "QA Analyst" }).click();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm delete" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Reassign");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await open(page, "Candidates");
  await page
    .getByRole("button", { name: /Jo Quinn/ })
    .first()
    .click();
  await dialog.getByRole("button", { name: "Edit candidate" }).click();
  await dialog.getByLabel("Recruiter notes").fill("Ready for review");
  await dialog.getByRole("button", { name: "Save candidate" }).click();
  await expect(dialog).toHaveCount(0);
  await page
    .getByRole("button", { name: /Jo Quinn/ })
    .first()
    .click();
  await expect(dialog.getByText("Ready for review")).toBeVisible();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm delete" }).click();
  await expect(dialog).toHaveCount(0);
  await open(page, "Jobs");
  await page.getByRole("button", { name: "QA Analyst" }).click();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await dialog.getByRole("button", { name: "Confirm delete" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "QA Analyst" })).toHaveCount(0);
});
test("policy citations follow document removal and upload processing", async ({
  page,
}) => {
  await page.goto("/");
  await open(page, "Documents");
  await page.locator("input[type=file]").setInputFiles({
    name: "Handbook.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Fictional handbook"),
  });
  await expect(
    page.getByRole("row").filter({ hasText: "Handbook.txt" }),
  ).toContainText("Ready");
  await page
    .getByRole("button", { name: "Remove Interview guidelines.pdf" })
    .click();
  await page
    .getByRole("button", { name: "Remove document", exact: true })
    .click();
  await open(page, "AI Assistant AI");
  await page
    .getByRole("button", { name: "What is our interview policy?" })
    .click();
  await expect(
    page.getByText("I don't know based on the available data."),
  ).toBeVisible();
});

test("mock action endpoint rejects viewers and concurrent replay", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Recruitment overview" }),
  ).toBeVisible();
  const result = await page.evaluate(async () => {
    const post = (url: string, body: unknown, role = "Recruiter") =>
      fetch("/api/" + url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Demo-Role": role },
        body: JSON.stringify(body),
      });
    const proposal = await (
      await post("assistant/chat", { prompt: "Move CAN-1001 to Interview" })
    ).json();
    const url = "assistant/actions/" + proposal.action.id + "/confirm";
    const denied = await post(url, {}, "Viewer");
    const before = await (
      await fetch("/api/candidates/CAN-1001", {
        headers: { "X-Demo-Role": "Viewer" },
      })
    ).json();
    const attempts = await Promise.all([post(url, {}), post(url, {})]);
    return {
      denied: denied.status,
      before: before.stage,
      attempts: attempts.map((r) => r.status).sort(),
    };
  });
  expect(result).toEqual({
    denied: 403,
    before: "Applied",
    attempts: [200, 409],
  });
});
