import { test, expect } from "@playwright/test";
import { login } from "./session";

test("uploaded policies show indexed and failed states in the recruiter library", async ({
  page,
}) => {
  await login(page, "recruiter", true);
  await page.goto("/recruiter/documents");
  const upload = page.locator('input[type="file"]');
  await upload.setInputFiles(
    "../docs/demo-policies/Recruitment and Hiring Policy.docx",
  );
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Recruitment and Hiring Policy.docx" }),
  ).toContainText("Indexed");
  await upload.setInputFiles({
    name: "unreadable.txt",
    mimeType: "text/plain",
    buffer: Buffer.from([0, 1, 2]),
  });
  const failed = page.getByRole("row").filter({ hasText: "unreadable.txt" });
  await expect(failed).toContainText("binary data");
  await expect(
    failed.getByRole("button", { name: "Retry indexing" }),
  ).toBeEnabled();
});

test("real policy answer links to the authorized PDF and cites its page", async ({
  page,
}) => {
  test.skip(process.env.HIRELINE_LIVE_GROQ !== "1");
  test.setTimeout(120000);
  await login(page, "recruiter", true);
  await page.goto("/recruiter/documents");
  await page
    .locator('input[type="file"]')
    .setInputFiles("../docs/demo-policies/Interview Policy.pdf");
  await expect(
    page.getByRole("row").filter({ hasText: "Interview Policy.pdf" }),
  ).toContainText("Indexed");
  await page.goto("/recruiter/assistant");
  await page
    .getByRole("button", { name: "How many interview rounds are required?" })
    .click();
  await expect(page.locator(".message p").last()).toContainText(
    /two interview rounds/i,
    { timeout: 90000 },
  );
  await page.locator(".message summary").last().click();
  const source = page.getByRole("link", {
    name: /Interview Policy.pdf.*page 1/,
  });
  const path = await source.getAttribute("href");
  expect(path).toMatch(/^\/api\/files\/policy\//);
  expect((await page.request.get(path!)).status()).toBe(200);
});
