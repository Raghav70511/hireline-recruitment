import { test, expect } from "@playwright/test";
import { login } from "./session";

test("assistant displays a missing provider key and preserves the question for retry", async ({
  page,
}) => {
  test.skip(process.env.HIRELINE_LIVE_GROQ === "1");
  await login(page, "recruiter", true);
  await page.goto("/recruiter/assistant");
  await page
    .getByRole("button", { name: "Which jobs are currently open?" })
    .click();
  await expect(
    page.getByText(
      "Configure GROQ_API_KEY on the backend to use the AI assistant.",
    ),
  ).toBeVisible();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(
    "Which jobs are currently open?",
  );
});

test("live Groq answers from the fictional recruiter workspace", async ({
  page,
}) => {
  test.skip(process.env.HIRELINE_LIVE_GROQ !== "1");
  test.setTimeout(300000);
  await login(page, "recruiter", true);
  await page.goto("/recruiter/assistant");
  for (const [prompt, expected] of [
    ["Which jobs are currently open?", "Frontend Engineer"],
    ["Who can join within 15 days?", "15 days"],
    ["Show applicants who can join within one week.", "No matching records"],
    [
      "What is the salary of a candidate whose salary is not recorded?",
      "I don't know based on the available data.",
    ],
  ]) {
    await page.getByRole("button", { name: "New conversation" }).click();
    await page.getByLabel("Message", { exact: true }).fill(prompt);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.locator(".message p").last()).toContainText(expected, {
      timeout: 90000,
    });
  }
});
