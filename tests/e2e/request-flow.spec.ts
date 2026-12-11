import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
test.skip(
  process.env.FLOW_FIXTURE !== "1",
  "Local PGlite/Auth fixture only; not a hosted authentication test.",
);
async function login(page: Page, request: APIRequestContext, mail: string) {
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

for (const role of ["agent", "staff"] as const) {
  test(`${role} gets a session warning and is redirected when the session expires`, async ({
    page,
    request,
  }) => {
    const staff = role === "staff";
    const email = staff
      ? "markus.kohli@stc.ch"
      : `timeout-${crypto.randomUUID()}@example.test`;
    const workspace = staff ? "/sales" : "/agent/clients";
    if (staff) {
      const created = await request.post("http://127.0.0.1:54329/_test/staff", {
        data: { email },
      });
      expect(created.ok()).toBe(true);
    }
    await page.goto(staff ? "/auth?next=/sales" : "/auth");
    const initialStatus = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/auth/session" &&
        response.request().method() === "GET" &&
        response.ok(),
    );
    await login(page, request, email);
    await expect(page).toHaveURL(new RegExp(`${workspace}$`));
    await initialStatus;

    async function setAge(ageSeconds: number, idleSeconds: number) {
      const updated = await request.post(
        "http://127.0.0.1:54329/_test/session-age",
        {
          data: { email, ageSeconds, idleSeconds },
        },
      );
      expect(updated.ok()).toBe(true);
    }

    const warning = page
      .getByRole("alert")
      .filter({ hasText: "Your session will expire" });
    await setAge(29 * 60, 29 * 60);
    await page.reload();
    await expect(warning).toBeVisible();
    await page.getByRole("button", { name: "Stay signed in" }).click();
    await expect(warning).toBeHidden();
    expect((await page.request.get("/api/auth/session")).ok()).toBe(true);

    await setAge(staff ? 8 * 3600 - 6 : 30 * 60 - 6, staff ? 0 : 30 * 60 - 6);
    await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
    await expect(warning).toBeVisible();
    if (staff)
      await expect(
        page.getByRole("button", { name: "Stay signed in" }),
      ).toHaveCount(0);
    await expect(page).toHaveURL(
      staff ? /\/auth\?expired=1&next=%2Fsales$/ : /\/auth\?expired=1$/,
    );
    await expect(
      page.getByText("Your session expired. Please sign in again."),
    ).toBeVisible();
    const denied = await page.request.post(
      staff ? "/api/sales" : "/api/agent",
      {
        headers: { Origin: new URL(page.url()).origin },
        data: {},
      },
    );
    expect(denied.status()).toBe(401);
  });
}

test("save, review, submit, update, note, Sales review and closed-request controls", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const email = "agent-" + crypto.randomUUID() + "@example.test";
  async function headingLayout() {
    return page.locator("main h1").evaluate((heading) => {
      const frame = heading.closest(".page-heading")!.getBoundingClientRect();
      const { fontFamily, fontSize, fontWeight, lineHeight } =
        getComputedStyle(heading);
      return {
        left: frame.left,
        width: frame.width,
        fontFamily,
        fontSize,
        fontWeight,
        lineHeight,
      };
    });
  }
  await page.goto("/");
  const finderLayout = await headingLayout();
  const sliderIds = () =>
    page
      .getByRole("slider")
      .evaluateAll((inputs) => inputs.map((input) => input.id));
  const featuredSliderIds = await sliderIds();
  await page.getByRole("button", { name: "More Preferences" }).click();
  const allSliderIds = await sliderIds();
  await page.getByRole("button", { name: "Fewer Preferences" }).click();
  await page
    .getByRole("slider", { name: "Hotel Style", exact: true })
    .fill("80");
  await expect(
    page.getByRole("slider", { name: "Hotel Style", exact: true }),
  ).toHaveAttribute("aria-valuetext", "Timeless Elegance");
  await page.getByRole("button", { name: "Save Client", exact: true }).click();
  await login(page, request, email);
  await expect(page).toHaveURL(/\/agent\/clients\/[a-f0-9-]{36}$/);
  await expect(
    page.getByRole("heading", { name: "Client 1", exact: true }),
  ).toBeVisible();
  const saved = page.getByRole("status").filter({ hasText: "Client saved" });
  await expect(saved).toContainText(
    "You can start a travel request now or come back later.",
  );
  await expect(page.getByText("No request yet", { exact: true })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Client 1", exact: true }),
  ).toBeVisible();
  await expect(saved).toHaveCount(0);
  expect(await headingLayout()).toEqual(finderLayout);
  const clientUrl = page.url();
  await expect(
    page
      .getByRole("banner")
      .getByRole("link", { name: "STC Staff / Sales Login", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Edit Preferences", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Talk to us", exact: true }),
  ).toHaveAttribute("href", /type=consultation$/);
  const travelRequests = page.getByRole("region", { name: "Travel Requests" });
  await expect(
    travelRequests.getByRole("link", { name: "Start Travel Request" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Start Travel Request" }),
  ).toHaveCount(1);
  await page
    .getByRole("link", { name: "Edit client name", exact: true })
    .click();
  await expect(page.getByLabel("Client", { exact: true })).toBeFocused();
  await expect(
    page.getByRole("slider", { name: "Hotel Style", exact: true }),
  ).toHaveValue("80");
  expect(await sliderIds()).toEqual(featuredSliderIds);
  const environment = page.getByRole("slider", {
    name: "Preferred Environment",
  });
  await expect(environment).toHaveValue("50");
  await expect(environment).toHaveAttribute("aria-valuetext", "A bit of both");
  await expect(
    page
      .locator(".slider-card")
      .filter({ has: environment })
      .getByRole("checkbox", { name: "Not sure yet" }),
  ).not.toBeChecked();
  await page.getByRole("button", { name: "More Preferences" }).click();
  expect(await sliderIds()).toEqual(allSliderIds);
  await page.getByRole("button", { name: "Fewer Preferences" }).click();
  const fullDescription =
    "This client enjoys scenic train journeys, quiet lake-side stays and historic hotels.\n\nThey want time for local food, gentle walks and a few days without a fixed schedule.\n\nTheir complete preference summary must remain available after sending a request, including this final sentence.";
  await page
    .getByRole("textbox", { name: "Travel Preferences Summary", exact: true })
    .fill(fullDescription);
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page).toHaveURL(clientUrl);
  await expect(page.getByText(fullDescription, { exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("client-detail.png"),
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("link", { name: "My Account", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Test Agent");
  await page.getByLabel("Agency name", { exact: true }).fill("Test Agency");
  await page.getByLabel("Telephone", { exact: true }).fill("+41 44 123 4567");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Changes saved");
  await page.goto(clientUrl);
  await page
    .getByRole("link", { name: "Start Travel Request", exact: true })
    .click();
  await expect(page.getByText(/Test Agent · Test Agency/)).toBeVisible();
  await expect(
    page.getByText("Tell us about your client's travel plans.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Edit contact details", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByPlaceholder(
      "Any special wishes, places they'd love to visit or experiences they're interested in?",
    ),
  ).toBeVisible();
  await expect(page.getByLabel("Request type")).toHaveCount(0);
  await expect(page.getByLabel("Agent name")).toHaveCount(0);
  await page.getByLabel("Client", { exact: true }).fill("Smith Family");
  await page
    .getByLabel("Your client's wishes", { exact: true })
    .fill("A scenic rail holiday.");
  await page
    .getByLabel("When would your client like to travel?", { exact: true })
    .selectOption("summer");
  await page.getByLabel("Year (optional)").fill("2027");
  await page
    .getByLabel("How many people are travelling?", { exact: true })
    .selectOption("2");
  await page.getByRole("radio", { name: "Phone", exact: true }).check();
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
    page.getByRole("heading", {
      name: "Your Request Has Been Sent",
      exact: true,
    }),
  ).toBeVisible();
  const reference = await page
    .getByText(/^Your request number: SIG-/)
    .innerText();
  const number = reference.replace("Your request number: ", "");
  expect(number).toMatch(/^SIG-[2-9A-H]{10}$/);
  await expect(page.getByText("Smith Family", { exact: true })).toBeVisible();
  await expect(
    page.getByText(
      "Thank you. The STC Signature team will follow up with you using your preferred contact method.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Preferred contact: Phone +41 44 123 4567", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Update History", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(/Travellers:/)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Update Travel Request", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add Note", exact: true }),
  ).toHaveCount(0);
  await page
    .locator("summary")
    .filter({ hasText: "Travel Preferences" })
    .click();
  await expect(page.getByText(fullDescription, { exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("confirmation.png"),
    fullPage: true,
    caret: "initial",
  });
  await page
    .getByRole("link", { name: "View Request Details", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Update Travel Request", exact: true }),
  ).toBeVisible();
  const requestUrl = page.url();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Smith Family",
  );
  await expect(
    page.getByText("Request number: " + number, { exact: true }),
  ).toBeVisible();
  const history = page.getByRole("region", { name: "Update History" });
  await expect(
    history.getByRole("heading", { name: "Update History" }),
  ).toBeVisible();
  await expect(history.locator(".card")).toHaveText("No updates yet.");
  await expect(history.locator(".card").getByRole("heading")).toHaveCount(0);
  const requestTable = page.getByRole("table", { name: "Travel Request" });
  const rowBackgrounds = await requestTable.locator("tbody").evaluate((body) =>
    Array.from(body.querySelectorAll("tr, th, td"), (element) => {
      const background = getComputedStyle(element).backgroundColor;
      return background === "rgba(0, 0, 0, 0)"
        ? getComputedStyle(body).backgroundColor
        : background;
    }),
  );
  expect([...new Set(rowBackgrounds)]).toEqual(["rgb(255, 255, 255)"]);
  await expect(
    page.getByRole("link", { name: "Back to Client", exact: true }),
  ).toHaveAttribute("href", new URL(clientUrl).pathname);
  // Editing the master description later must not change the submitted snapshot.
  await page.goto(clientUrl + "/edit#preferences");
  await expect(page.getByLabel("Client", { exact: true })).toHaveValue(
    "Smith Family",
  );
  await page
    .getByRole("textbox", { name: "Travel Preferences Summary", exact: true })
    .fill("A later master-profile description.");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page).toHaveURL(clientUrl);
  await page.goto(requestUrl + "?sent=1");
  await page
    .locator("summary")
    .filter({ hasText: "Travel Preferences" })
    .click();
  await expect(page.getByText(fullDescription, { exact: true })).toBeVisible();
  await page.goto(requestUrl);
  await expect(page.getByText(fullDescription, { exact: true })).toHaveCount(0);
  await expect(
    page.getByText("A later master-profile description.", { exact: true }),
  ).toHaveCount(0);
  const requestHeading = page.getByRole("heading", { level: 1 });
  const headingTop = () =>
    requestHeading.evaluate(
      (heading) => heading.getBoundingClientRect().top + window.scrollY,
    );
  const headerBefore = await headingTop();
  const updateRequest = page.getByRole("button", {
    name: "Update Travel Request",
    exact: true,
  });
  await updateRequest.click();
  const editor = page.getByRole("form", { name: "Update Travel Request" });
  await expect(editor).toBeVisible();
  expect(await headingTop()).toBe(headerBefore);
  const timingField = editor.getByLabel(
    "When would your client like to travel?",
    { exact: true },
  );
  await expect(timingField).toBeFocused();
  await timingField.selectOption("winter");
  await editor.getByRole("button", { name: "Cancel" }).click();
  await expect(editor).toHaveCount(0);
  await expect(updateRequest).toBeFocused();
  await updateRequest.click();
  await expect(timingField).toHaveValue("summer");
  await page
    .getByLabel("When would your client like to travel?", { exact: true })
    .selectOption("autumn");
  await page
    .getByLabel("How many people are travelling?", { exact: true })
    .selectOption("3-4");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page.getByText("When: Summer 2027 → Autumn 2027")).toBeVisible();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "1 update awaiting our review" }),
  ).toBeVisible();
  await expect(
    requestTable.getByRole("row").filter({ hasText: "Travellers" }),
  ).toContainText("Previously 2");
  await page.getByRole("button", { name: "Add Note", exact: true }).click();
  await page
    .getByLabel("Note", { exact: true })
    .fill("Client would like to bring their dog.");
  await page.getByRole("button", { name: "Send Note", exact: true }).click();
  await expect(
    page.getByText("Client would like to bring their dog.", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "2 updates awaiting our review" }),
  ).toBeVisible();
  await expect(
    history.getByText("Request sent to us", { exact: true }),
  ).toBeVisible();
  const historyEntries = history.getByRole("listitem");
  await expect(historyEntries).toHaveCount(3);
  await expect(historyEntries.first()).toContainText("Note from you");
  await expect(historyEntries.nth(1)).toContainText("Request changed by you");
  await expect(historyEntries.last()).toContainText("Request sent to us");
  await expect(history.locator("li svg")).toHaveCount(3);
  expect(
    await historyEntries.evaluateAll((entries) =>
      entries.map((entry) => getComputedStyle(entry, "::before").width),
    ),
  ).toEqual(["1px", "1px", "auto"]);

  await page.screenshot({
    path: testInfo.outputPath("request-detail.png"),
    fullPage: true,
    caret: "initial",
  });
  await page.getByRole("link", { name: "My Clients", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "My Clients", exact: true }),
  ).toBeVisible();
  expect(await headingLayout()).toEqual(finderLayout);
  await expect(
    page.getByRole("heading", { name: "Smith Family", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(new RegExp(number))).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open Client", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Smith Family", exact: true }),
  ).toHaveAttribute("href", new URL(clientUrl).pathname);
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "View all requests", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Status", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Search", { exact: true }).fill("missing");
  await expect(page.getByText("No clients found.")).toBeVisible();
  await page.getByLabel("Search", { exact: true }).fill("Smith");
  await expect(
    page.getByRole("link", { name: "View Request Details", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:3000/");
  await expect(
    page.getByRole("link", { name: "Log in", exact: true }),
  ).toBeVisible();
  // Fixture-only Auth: no email is sent to this allowlisted address.
  const staffEmail =
    testInfo.project.name === "desktop"
      ? "clemens.bartlome@stc.ch"
      : "fabian.bryner@stc.ch";
  await request.post("http://127.0.0.1:54329/_test/staff", {
    data: { email: staffEmail },
  });
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "STC Staff / Sales Login", exact: true })
    .click();
  await expect(page).toHaveURL(/\/auth\?next=\/sales$/);
  await login(page, request, staffEmail);
  await expect(page).toHaveURL(/\/sales$/);
  await expect(
    page.getByRole("heading", { name: "Sales Overview", exact: true }),
  ).toBeVisible();
  const reqId = requestUrl.split("/").at(-1);
  await page.goto("/sales/requests");
  const statusFilter = page.getByRole("combobox", {
    name: "Status",
    exact: true,
  });
  await statusFilter.selectOption({ label: "Request received" });
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(/[?&]status=new(?:&|$)/);
  await expect(
    page.getByRole("link", { name: new RegExp(number) }),
  ).toBeVisible();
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
  await expect(page.getByText("Reviewed", { exact: true })).toHaveCount(2);
  const staleEditor = await page.context().newPage();
  await staleEditor.goto(page.url());
  await staleEditor
    .getByLabel("Internal note", { exact: true })
    .fill("Stale note");
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("confirmed");
  await page
    .getByLabel("Internal note", { exact: true })
    .fill("Private Sales information");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(
    page.getByText("Journey confirmed", { exact: true }).first(),
  ).toBeVisible();
  await staleEditor
    .getByRole("button", { name: "Save Changes", exact: true })
    .click();
  await expect(
    staleEditor
      .getByRole("alert")
      .filter({ hasText: "This record changed. Reload before saving." }),
  ).toBeVisible();
  await staleEditor.close();
  await page.reload();
  await expect(
    page.getByText("Journey confirmed", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("Stale note", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await expect(page).toHaveURL("http://localhost:3000/");
  await expect(
    page.getByRole("link", { name: "Log in", exact: true }),
  ).toBeVisible();
  await page.goto("/auth");
  await login(page, request, email);
  await expect(page).toHaveURL(/\/agent\/clients$/);
  await expect(
    page.getByRole("heading", { name: "My Clients", exact: true }),
  ).toBeVisible();
  await page.goto(requestUrl);
  await expect(
    page.getByText("Please contact us to make changes."),
  ).toBeVisible();
  await expect(page.getByText("Private Sales information")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add Note", exact: true }),
  ).toHaveCount(0);
});

test("unknown timing, multiple requests and a new client keep the overview simple", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120000);
  const email = "overview-" + crypto.randomUUID() + "@example.test";
  await page.goto("/");
  await page.getByRole("button", { name: "Save Client", exact: true }).click();
  await page.getByLabel("Your email").fill(email);
  await page
    .getByRole("button", { name: "Send Login Code", exact: true })
    .click();
  await expect(page.getByLabel("Login code", { exact: true })).toBeVisible();
  const code = await request.get(
    "http://127.0.0.1:54329/_test/code?email=" + encodeURIComponent(email),
  );
  await page
    .getByLabel("Login code", { exact: true })
    .fill((await code.json()).code);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL(/\/agent\/clients\/[a-f0-9-]{36}$/);
  const clientUrl = page.url();
  // Authenticated saves and request submissions must work without either storage area.
  await page.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"])
      Object.defineProperty(window, name, {
        get: () => {
          throw new DOMException("Storage unavailable", "SecurityError");
        },
      });
  });
  await page.reload();
  await page
    .getByRole("link", { name: "Start Travel Request", exact: true })
    .click();
  // A request-specific phone is required only when the account has none.
  await page.getByRole("radio", { name: "Phone", exact: true }).check();
  await expect(page.getByLabel("Telephone", { exact: true })).toHaveAttribute(
    "required",
    "",
  );
  await page.getByRole("radio", { name: "Email", exact: true }).check();
  await expect(page.getByLabel("Telephone", { exact: true })).toHaveCount(0);
  // Preferences are sufficient; message and precise dates remain optional.
  await page.getByRole("button", { name: "Send Request", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Your Request Has Been Sent",
      exact: true,
    }),
  ).toBeVisible();
  const firstNumber = (
    await page.getByText(/^Your request number: SIG-/).innerText()
  ).replace("Your request number: ", "");
  await expect(page.getByText("Not sure yet", { exact: false })).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Your client's wishes", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(/Travellers:/)).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Update History", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("link", { name: "View Request Details", exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Client 1");
  await expect(
    page
      .getByRole("row")
      .filter({
        has: page.getByRole("rowheader", {
          name: "Travel period",
          exact: true,
        }),
      })
      .getByRole("cell", { name: "Not sure yet", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("row")
      .filter({
        has: page.getByRole("rowheader", { name: "Travellers", exact: true }),
      })
      .getByRole("cell", { name: "Not sure yet", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No updates yet.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "My Clients", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByText("Not sure yet", { exact: false })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "View all requests", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "View Request Details", exact: true }),
  ).toHaveCount(1);
  await page.getByRole("link", { name: "Client 1", exact: true }).click();
  await expect(page).toHaveURL(clientUrl);
  await page.getByRole("link", { name: "Talk to us", exact: true }).click();
  await expect(page).toHaveURL(/type=consultation$/);
  await page
    .getByLabel("When would your client like to travel?", { exact: true })
    .selectOption("spring");
  await page.getByLabel("Year (optional)").fill("2028");
  await page
    .getByLabel("How many people are travelling?", { exact: true })
    .selectOption("3-4");
  await page.getByRole("button", { name: "Send Request", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: "Your Request Has Been Sent",
      exact: true,
    }),
  ).toBeVisible();
  const latestNumber = (
    await page.getByText(/^Your request number: SIG-/).innerText()
  ).replace("Your request number: ", "");
  expect(latestNumber).not.toBe(firstNumber);
  await page
    .getByRole("link", { name: "Back to My Clients", exact: true })
    .click();
  await expect(page.getByText(new RegExp(latestNumber))).toBeVisible();
  await expect(page.getByText(new RegExp(firstNumber))).toHaveCount(0);
  await expect(page.getByText("3–4 travellers", { exact: true })).toBeVisible();
  await page
    .getByRole("link", { name: "View all requests", exact: true })
    .click();
  await expect(page).toHaveURL(clientUrl + "#requests");
  await expect(
    page.getByRole("link", { name: "View Request Details", exact: true }),
  ).toHaveCount(2);
  await expect(
    page.getByRole("link", { name: firstNumber, exact: true }),
  ).toBeVisible();
  const travelRequests = page.getByRole("region", { name: "Travel Requests" });
  await expect(travelRequests.locator("article").last()).toBeVisible();
  const lastCard = await travelRequests.locator("article").last().boundingBox();
  const startRequest = await travelRequests
    .getByRole("link", { name: "Start Travel Request" })
    .boundingBox();
  expect(startRequest!.y).toBeGreaterThan(lastCard!.y + lastCard!.height);
  // Public sliders while authenticated create another client, preserving this one.
  await page
    .getByRole("link", { name: "STC Signature · Client Finder", exact: true })
    .click();
  await page.getByRole("button", { name: "Save Client", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Client 2");
  expect(page.url()).not.toBe(clientUrl);
  await page.getByRole("link", { name: "My Clients", exact: true }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  const noRequest = page
    .getByRole("article")
    .filter({ has: page.getByRole("link", { name: "Client 2", exact: true }) });
  await expect(
    noRequest.getByText("No request yet.", { exact: true }),
  ).toBeVisible();
  await expect(
    noRequest.getByRole("link", { name: "Start Travel Request", exact: true }),
  ).toBeVisible();
  await expect(
    noRequest.getByRole("link", { name: "View Request Details", exact: true }),
  ).toHaveCount(0);
  await expect(
    noRequest.getByRole("link", { name: "View all requests", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Open Client", exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("banner")
      .getByRole("link", { name: "STC Staff / Sales Login", exact: true }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("my-clients.png"),
    fullPage: true,
    caret: "initial",
  });
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("archived");
  await expect(
    page.getByText("No clients found.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("active");
  await expect(page.getByRole("article")).toHaveCount(2);
  await noRequest.getByRole("link", { name: "Client 2", exact: true }).click();
  await page
    .getByRole("link", { name: "Edit Preferences", exact: true })
    .click();
  await page.getByText("Manage Client", { exact: true }).click();
  const clientStatus = page.getByRole("combobox", {
    name: "Client status",
    exact: true,
  });
  await expect(clientStatus).toBeVisible();
  await clientStatus.selectOption("archived");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Client 2");
  await page.getByRole("link", { name: "My Clients", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("archived");
  await expect(
    noRequest.getByText("No request yet.", { exact: true }),
  ).toBeVisible();
  await expect(
    noRequest.getByText("Send a request when", { exact: false }),
  ).toHaveCount(0);
  await expect(
    noRequest.getByRole("link", { name: "Start Travel Request", exact: true }),
  ).toHaveCount(0);
});
test("Start Travel Request preserves preferences through login and while signed in", async ({
  page,
  request,
}) => {
  const email = "finder-" + crypto.randomUUID() + "@example.test";
  for (const signedIn of [false, true]) {
    await page.goto("/");
    await page.getByRole("slider").first().fill("80");
    await page.getByRole("checkbox", { name: "Not sure yet" }).nth(1).check();
    await page.getByRole("button", { name: "Start Travel Request" }).click();
    if (!signedIn) {
      await page.getByLabel("Your email").fill(email);
      await page.getByRole("button", { name: "Send Login Code" }).click();
      await expect(
        page.getByLabel("Login code", { exact: true }),
      ).toBeVisible();
      const code = await request.get(
        "http://127.0.0.1:54329/_test/code?email=" + encodeURIComponent(email),
      );
      await page
        .getByLabel("Login code", { exact: true })
        .fill((await code.json()).code);
      await page.getByRole("button", { name: "Continue", exact: true }).click();
    }
    await expect(page).toHaveURL(
      /\/agent\/clients\/[a-f0-9-]{36}\/requests\/new$/,
    );
    await page.goto(page.url().replace("/requests/new", "/edit"));
    await expect(page.getByRole("slider").first()).toHaveValue("80");
    await expect(page.getByRole("slider").nth(1)).toBeDisabled();
  }
});
