import { test, expect } from "@playwright/test";
test("real local OTP creates a profile and returning login restores workspace", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.RUN_SUPABASE_E2E !== "1",
    "Requires running local Supabase and Inbucket; no authentication mock.",
  );
  test.setTimeout(120000);
  const mailbox = "agent" + crypto.randomUUID().replaceAll("-", "");
  const email = mailbox + "@example.test";
  await page.goto("/");
  await page
    .getByRole("button", { name: "Save Client Profile", exact: true })
    .click();
  await page.getByLabel("Travel agent email address").fill(email);
  await page
    .getByRole("button", { name: "Send Login Code", exact: true })
    .click();
  let previousMessageId = "";
  async function code() {
    let result = "";
    await expect
      .poll(
        async () => {
          const list = await request.get(
            "http://127.0.0.1:54324/api/v1/mailbox/" + mailbox,
          );
          if (!list.ok()) return "";
          const messages = await list.json();
          if (!messages.length) return "";
          if (messages[messages.length - 1].id === previousMessageId) return "";
          const detail = await request.get(
            "http://127.0.0.1:54324/api/v1/mailbox/" +
              mailbox +
              "/" +
              messages[messages.length - 1].id,
          );
          const mail = await detail.json();
          result =
            (mail.body.text ?? mail.body.html ?? "").match(/\b\d{6}\b/)?.[0] ??
            "";
          if(result)previousMessageId=messages[messages.length-1].id;
          return result;
        },
        { timeout: 30000 },
      )
      .not.toBe("");
    return result;
  }
  await page.getByLabel("Six-digit login code").fill(await code());
  await page.getByRole("button", { name: "Verify & Continue" }).click();
  await expect(page).toHaveURL(/\/agent\/clients\/[a-f0-9-]{36}$/);
  await page.getByRole("link", { name: "New Request", exact: true }).click();
  await page.getByLabel("Request type").selectOption("consultation");
  await page
    .getByRole("button", { name: "Submit Request", exact: true })
    .click();
  await expect(
    page.getByText("Request received", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Log out", exact: true }).click();
  await page.getByRole("link", { name: "Travel Agent Login" }).click();
  await page.getByLabel("Travel agent email address").fill(email);
  await page
    .getByRole("button", { name: "Send Login Code", exact: true })
    .click();
  await page.getByLabel("Six-digit login code").fill(await code());
  await page.getByRole("button", { name: "Verify & Continue" }).click();
  await expect(page).toHaveURL(/\/agent\/clients$/);
  await expect(
    page.getByRole("link", { name: "Client 1", exact: true }),
  ).toBeVisible();
});
