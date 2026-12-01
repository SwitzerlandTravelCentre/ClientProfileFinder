import { test, expect } from "@playwright/test";
test("public exploration, untouched/balanced state and draft survive login navigation", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Discover Your Client's Switzerland." }),
  ).toBeVisible();
  await expect(page.getByRole("slider")).toHaveCount(5);
  await expect(
    page.getByRole("link", { name: "Travel Agent Login" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Choose balanced" }).first().click();
  await expect(page.getByRole("slider").first()).toHaveAttribute(
    "aria-valuetext",
    "Balanced",
  );
  await page.getByRole("button", { name: "Explore More Preferences" }).click();
  await expect(page.getByRole("slider")).toHaveCount(10);
  await page
    .getByRole("button", { name: "Save Client Profile", exact: true })
    .click();
  await expect(page).toHaveURL(/\/auth\?pending=1/);
  await expect(page.getByLabel("Travel agent email address")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("slider").first()).toHaveAttribute(
    "aria-valuetext",
    "Balanced",
  );
  await page
    .getByRole("button", { name: "Reset to unanswered" })
    .first()
    .click();
  await expect(page.getByRole("slider").first()).toHaveAttribute(
    "aria-valuetext",
    "Not answered",
  );
});
test("direct request preserves intent and protected routes require login", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", {
      name: "Request & Connect with a Switzerland Expert",
    })
    .click();
  const draft = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("stc-client-draft-v1")!),
  );
  expect(draft.action).toBe("create_client_request");
  await page.goto("/agent/clients");
  await expect(page).toHaveURL(/\/auth/);
  await page.goto("/sales");
  await expect(page).toHaveURL(/\/auth/);
});
test("mobile layout has no horizontal overflow", async ({ page }, testInfo) => {
  await page.goto("/");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Explore More Preferences" }).click();
  await page.screenshot({
    path: testInfo.outputPath("finder.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
