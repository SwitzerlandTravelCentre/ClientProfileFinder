import { test, expect } from "@playwright/test";
test.skip(
  process.env.FLOW_FIXTURE !== "1",
  "Local PGlite/Auth fixture only; not a hosted authentication test.",
);
test("save, review, submit, update, note, Sales review and closed-request controls", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const email = "agent-" + crypto.randomUUID() + "@example.test";
  async function login(mail: string) {
    await page.getByLabel("Your email").fill(mail);
    await page
      .getByRole("button", { name: "Send Login Code", exact: true })
      .click();
    await expect(page.getByLabel("Login code", { exact: true })).toBeVisible();
    const response = await request.get(
      "http://127.0.0.1:54329/_test/code?email=" + encodeURIComponent(mail),
    );
    await page
      .getByLabel("Login code", { exact: true })
      .fill((await response.json()).code);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  }
  await page.goto("/");
  await page.getByRole("button", { name: "Save Client", exact: true }).click();
  await login(email);
  await expect(page).toHaveURL(/\/agent\/clients\/[a-f0-9-]{36}$/);
  await expect(
    page.getByRole("heading", { name: "Client 1", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("No requests yet.")).toBeVisible();
  const clientUrl = page.url();
  await page.getByRole("link", { name: "My Account", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Test Agent");
  await page.getByLabel("Agency name", { exact: true }).fill("Test Agency");
  await page.getByLabel("Telephone", { exact: true }).fill("+41 44 123 4567");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Changes saved");
  await page.goto(clientUrl);
  await page.getByRole("link", { name: "Send Request", exact: true }).click();
  await expect(page.getByText(/Test Agent · Test Agency/)).toBeVisible();
  await expect(page.getByLabel("Request type")).toHaveCount(0);
  await expect(page.getByLabel("Agent name")).toHaveCount(0);
  await page.getByLabel("Client", { exact: true }).fill("Smith Family");
  await page
    .getByLabel("Your message", { exact: true })
    .fill("A scenic rail holiday.");
  await page.getByLabel("When?", { exact: true }).selectOption("summer");
  await page.getByLabel("Year (optional)").fill("2027");
  await page.getByLabel("Travellers", { exact: true }).selectOption("2");
  await page.getByLabel("How should we contact you?").selectOption("call");
  await expect(page.getByLabel("Telephone", { exact: true })).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("request-form.png"),
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("button", { name: "Send Request", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Request Sent", exact: true }),
  ).toBeVisible();
  const number = await page.getByRole("heading", { name: /^SIG-/ }).innerText();
  expect(number).toMatch(/^SIG-[2-9A-H]{10}$/);
  await expect(page.getByText("Smith Family", { exact: true })).toBeVisible();
  await page
    .getByRole("link", { name: "View Request Details", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Update Request", exact: true }),
  ).toBeVisible();
  const requestUrl = page.url();
  await page
    .getByRole("button", { name: "Update Request", exact: true })
    .click();
  await page.getByLabel("When?", { exact: true }).selectOption("autumn");
  await page.getByLabel("Travellers", { exact: true }).selectOption("3-4");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page.getByText("When: Summer 2027 → Autumn 2027")).toBeVisible();
  await expect(
    page.getByText("Changes sent — awaiting review", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add Note", exact: true }).click();
  await page
    .getByLabel("Note", { exact: true })
    .fill("Client would like to bring their dog.");
  await page.getByRole("button", { name: "Send Note", exact: true }).click();
  await expect(
    page.getByText("Client would like to bring their dog.", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("request-detail.png"),
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("link", { name: "My Clients", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Smith Family", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(new RegExp(number))).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open Client", exact: true }),
  ).toHaveCount(1);
  await page.getByLabel("Search", { exact: true }).fill("missing");
  await expect(page.getByText("No clients found.")).toBeVisible();
  await page.getByLabel("Search", { exact: true }).fill("Smith");
  await expect(
    page.getByRole("link", { name: "View Request", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:3000/");
  await expect(
    page.getByRole("link", { name: "Log in", exact: true }),
  ).toBeVisible();
  const staffEmail = "sales-" + crypto.randomUUID() + "@example.test";
  await request.post("http://127.0.0.1:54329/_test/staff", {
    data: { email: staffEmail },
  });
  await page.goto("/auth?next=/sales");
  await login(staffEmail);
  await expect(page).toHaveURL(/\/sales$/);
  await expect(
    page.getByRole("heading", { name: "Sales Overview", exact: true }),
  ).toBeVisible();
  const reqId = requestUrl.split("/").at(-1);
  await page.goto("/sales/requests/" + reqId);
  await expect(
    page.getByRole("heading", { name: number, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Client would like to bring their dog.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Mark as Reviewed", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Mark as Reviewed", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Request received", { exact: true }).first(),
  ).toBeVisible();
  await page.getByLabel("Status", { exact: true }).selectOption("confirmed");
  await page
    .getByLabel("Internal note", { exact: true })
    .fill("Private Sales information");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(
    page.getByText("Journey confirmed", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:3000/");
  await expect(
    page.getByRole("link", { name: "Log in", exact: true }),
  ).toBeVisible();
  await page.goto("/auth");
  await login(email);
  await expect(page).toHaveURL(/\/agent\/clients$/);
  await expect(
    page.getByRole("heading", { name: "My Clients", exact: true }),
  ).toBeVisible();
  await page.goto(requestUrl);
  await expect(
    page.getByText("Please contact STC Signature to make changes."),
  ).toBeVisible();
  await expect(page.getByText("Private Sales information")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add Note", exact: true }),
  ).toHaveCount(0);
});
