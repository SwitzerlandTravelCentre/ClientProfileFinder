import { test, expect } from "@playwright/test";
test("denied draft persistence preserves preferences and lets Save be retried", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Storage full", "QuotaExceededError");
    };
  });
  await page.goto("/");
  const slider = page.getByRole("slider").first();
  await slider.fill("80");
  const save = page.getByRole("button", { name: "Save Client", exact: true });
  await save.click();
  await expect(
    page.getByRole("alert").filter({
      hasText: "Your browser could not keep this draft during sign-in.",
    }),
  ).toBeVisible();
  await expect(page).toHaveURL("http://localhost:3000/");
  await expect(save).toBeEnabled();
  await expect(slider).toHaveValue("80");
});
test("balanced preferences, unknown toggle and bottom Save preserve the draft", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "What does your client love?" }),
  ).toBeVisible();
  await expect(page.getByRole("slider")).toHaveCount(5);
  await expect(
    page
      .getByRole("contentinfo")
      .getByRole("link", { name: "Privacy", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("contentinfo")
      .getByRole("link", { name: "STC Staff / Sales Login", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Use a client reference or alias.", { exact: false }),
  ).toHaveCount(0);
  const first = page.getByRole("slider").first();
  const included = page.getByRole("progressbar", {
    name: "Included in profile",
  });
  await expect(included).toHaveAttribute("value", "10");
  await expect(first).toHaveAttribute("aria-valuetext", "Balanced");
  await first.fill("80");
  await page.getByRole("checkbox", { name: "Don't know" }).first().check();
  await expect(first).toBeDisabled();
  await expect(included).toHaveAttribute("value", "9");
  await expect(first).toHaveValue("80");
  await page.getByRole("checkbox", { name: "Don't know" }).first().uncheck();
  await expect(first).toBeEnabled();
  await expect(included).toHaveAttribute("value", "10");
  await expect(first).toHaveValue("80");
  await page
    .getByRole("button", { name: "More Preferences", exact: true })
    .click();
  await expect(page.getByRole("slider")).toHaveCount(10);
  const save = page.getByRole("button", { name: "Save Client", exact: true });
  await expect(save).toHaveCount(1);
  await expect(page.getByRole("button", { name: /Request/ })).toHaveCount(0);
  expect(
    await save.evaluate((el) => {
      const sliders = document.querySelectorAll('input[type="range"]');
      return Boolean(
        sliders[sliders.length - 1].compareDocumentPosition(el) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    }),
  ).toBe(true);
  await save.click();
  await expect(page).toHaveURL(/\/auth\?pending=1/);
  await expect(
    page.getByRole("heading", { name: "Save Your Client" }),
  ).toBeVisible();
  await expect(page.getByLabel("Your email")).toBeVisible();
  await page.goBack();
  await expect(first).toHaveValue("80");
  await expect(first).toBeEnabled();
});
test("returning login has distinct text and protected routes require login", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await expect(
    page
      .getByRole("banner")
      .getByRole("link", { name: "STC Staff / Sales Login", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Log in", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Enter your email to save your client's preferences."),
  ).toHaveCount(0);
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "STC Staff / Sales Login", exact: true })
    .click();
  await expect(page).toHaveURL(/\/auth\?next=\/sales$/);
  await expect(page.getByLabel("Your email")).toBeVisible();
  await page.goto("/agent/clients");
  await expect(page).toHaveURL(/\/auth/);
  await page.goto("/sales");
  await expect(page).toHaveURL(/\/auth\?next=\/sales$/);
});
test("OTP form accepts all eight digits and separates resend from change email", async ({
  page,
}) => {
  await page.route("**/api/auth", (route) =>
    route.fulfill({ json: { ok: true } }),
  );
  await page.goto("/auth");
  await page.getByLabel("Your email").fill("agent@example.test");
  await page
    .getByRole("button", { name: "Send Login Code", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Enter Your Code" }),
  ).toBeVisible();
  const code = page.getByLabel("Login code", { exact: true });
  await code.fill("12345678");
  await expect(code).toHaveValue("12345678");
  expect(
    await code.evaluate((el) => (el as HTMLInputElement).checkValidity()),
  ).toBe(true);
  await code.fill("123456");
  expect(
    await code.evaluate((el) => (el as HTMLInputElement).checkValidity()),
  ).toBe(false);
  await expect(
    page.getByRole("button", { name: /Resend code/ }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Change email", exact: true }).click();
  await expect(page.getByLabel("Your email")).toBeEditable();
});
test("mobile layout has no overflow on preferences and login", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "More Preferences", exact: true })
    .click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("finder.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Save Client", exact: true }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("login.png"),
    fullPage: true,
  });
});
