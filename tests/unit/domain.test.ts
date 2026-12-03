import { describe, it, expect } from "vitest";
import {
  generateProfileDescription,
  fallback,
} from "@/features/preference-finder/services/description";
import { sliders } from "@/features/preference-finder/config/sliders";
import { readDraft } from "@/features/preference-finder/services/draft";
import { answersSchema, requestSchema } from "@/lib/validation";
import { notificationEmail } from "@/lib/email/templates";
describe("Preference interpretation", () => {
  it("ignores untouched sliders but distinguishes selected balanced", () => {
    expect(
      generateProfileDescription({
        hotel_style: { value: 50, answered: false },
      }),
    ).toBe(fallback);
    expect(
      generateProfileDescription({
        hotel_style: { value: 50, answered: true },
      }),
    ).toBe(sliders[0].templates[1]);
  });
  it.each([0, 34, 35, 65, 66, 100])("uses documented bands at %i", (value) =>
    expect(
      generateProfileDescription({ hotel_style: { value, answered: true } }),
    ).toBe(sliders[0].templates[value < 35 ? 0 : value > 65 ? 2 : 1]),
  );
  it("uses strength then configuration order, with at most three statements", () => {
    const a = Object.fromEntries(
      sliders.map((s) => [s.id, { value: 50, answered: true }]),
    );
    a.meaning_of_luxury.value = 100;
    expect(generateProfileDescription(a)).toBe(
      [
        sliders[9].templates[2],
        sliders[0].templates[1],
        sliders[1].templates[1],
      ].join(" "),
    );
  });
  it("rejects unknown, out-of-range and fractional answers", () => {
    expect(
      answersSchema.safeParse({ bad: { value: 50, answered: true } }).success,
    ).toBe(false);
    expect(
      answersSchema.safeParse({ hotel_style: { value: 101, answered: true } })
        .success,
    ).toBe(false);
    expect(
      answersSchema.safeParse({ hotel_style: { value: 0.1, answered: true } })
        .success,
    ).toBe(false);
  });
});
describe("Versioned drafts", () => {
  const draft = {
    version: 1,
    key: crypto.randomUUID(),
    action: "create_client_request",
    answers: {},
    expires: Date.now() + 10000,
  };
  it("preserves pending action", () =>
    expect(readDraft(JSON.stringify(draft))?.action).toBe(
      "create_client_request",
    ));
  it("rejects expired, corrupt and unknown versions", () => {
    expect(readDraft("{")).toBeNull();
    expect(readDraft(JSON.stringify({ ...draft, expires: 1 }))).toBeNull();
    expect(readDraft(JSON.stringify({ ...draft, version: 2 }))).toBeNull();
  });
});
describe("Request validation", () => {
  const p = {
    key: crypto.randomUUID(),
    profileId: crypto.randomUUID(),
    clientName: "Client 1",
    type: "consultation",
    method: "text",
    message: "",
    timing: "unsure",
    details: {},
    count: "unsure",
    contact: "email",
    phone: "",
    answers: {},
    attach: false,
  };
  it("allows general consultation without dates, group size or notes", () =>
    expect(requestSchema.safeParse(p).success).toBe(true));
  it("defers phone validation to stored account data in the atomic RPC", () => {
    expect(requestSchema.safeParse({ ...p, contact: "call" }).success).toBe(
      true,
    );
    expect(
      requestSchema.safeParse({
        ...p,
        contact: "call",
        phone: "+41 44 123 4567",
      }).success,
    ).toBe(true);
  });
  it("defers preference-aware message requirements to the database", () => {
    expect(requestSchema.safeParse({ ...p, type: "journey" }).success).toBe(
      true,
    );
    expect(
      requestSchema.safeParse({
        ...p,
        type: "journey",
        message: "Alpine anniversary",
      }).success,
    ).toBe(true);
  });
  it("retains traveller count ranges", () =>
    expect(requestSchema.parse({ ...p, count: "3-4" }).count).toBe("3-4"));
  it("requires year with dates and month", () => {
    expect(
      requestSchema.safeParse({
        ...p,
        type: "journey",
        timing: "month",
        details: { month: "July" },
      }).success,
    ).toBe(false);
    expect(
      requestSchema.safeParse({
        ...p,
        type: "journey",
        timing: "month",
        details: { month: "2027-07" },
      }).success,
    ).toBe(true);
  });
});
it("email templates identify agents and never ask travellers to sign in", () => {
  const text = notificationEmail({
    event: "request_submitted",
    recipient: "sales",
    agentEmail: "agent@example.test",
    agency: "Test",
    reference: "Client 7",
    url: "https://example.test/sales",
  }).text;
  expect(text).toContain("agent@example.test");
  expect(text).toContain("Client 7");
  expect(text).not.toContain("traveller email");
});
