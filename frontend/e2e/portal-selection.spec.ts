import { expect, test } from "@playwright/test";

test("guests choose a portal by keyboard and can return from either login", async ({
  page,
}) => {
  await page.goto("/");
  const next = page.getByRole("button", { name: "Continue" });
  const recruiter = page.getByRole("radio", { name: "I'm a Recruiter" });
  const candidate = page.getByRole("radio", { name: "I'm a Candidate" });
  await expect(next).toBeDisabled();
  await recruiter.focus();
  await page.keyboard.press("Space");
  await expect(recruiter).toBeChecked();
  await page.keyboard.press("ArrowRight");
  await expect(candidate).toBeChecked();
  await page.getByRole("button", { name: "Continue as Candidate" }).click();
  await expect(page).toHaveURL(/\/candidate\/login$/);
  await expect(
    page.getByRole("heading", { name: "Candidate Workspace" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Create an account" }),
  ).toHaveAttribute("href", "/candidate/register");
  await page.getByRole("link", { name: "Back to portal selection" }).click();
  await recruiter.check();
  await page.getByRole("button", { name: "Continue as Recruiter" }).click();
  await expect(page).toHaveURL(/\/recruiter\/login$/);
  await expect(
    page.getByRole("heading", { name: "Recruiter Workspace" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to portal selection" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome to Hireline" }),
  ).toBeVisible();
});

test("cards fit both viewports and inherit the saved theme", async ({
  page,
}) => {
  for (const [width, theme] of [
    [1280, "Light"],
    [390, "Dark"],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.addInitScript(
      (t) => localStorage.setItem("hireline.theme", t),
      theme,
    );
    await page.goto("/");
    const cards = page.locator(".portal-option");
    await expect(cards).toHaveCount(2);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const [a, b] = await Promise.all([
      cards.nth(0).boundingBox(),
      cards.nth(1).boundingBox(),
    ]);
    expect(a && b).toBeTruthy();
    if (width > 550) expect(a!.y).toBe(b!.y);
    else expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
