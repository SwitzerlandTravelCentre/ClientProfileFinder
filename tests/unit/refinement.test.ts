import { describe, expect, it } from "vitest";
import {
  defaultAnswers,
  normalizeAnswers,
  isKnown,
} from "@/features/preference-finder/config/sliders";
import {
  generateProfileDescription,
  fallback,
} from "@/features/preference-finder/services/description";
import {
  requestUpdateSchema,
  requestNoteSchema,
  answersSchema,
} from "@/lib/validation";
import { emailOtpLength } from "@/config/auth";
import { notificationEmail } from "@/lib/email/templates";
import {
  timingText,
  updateLines,
} from "@/features/requests/services/presentation";
import { readFileSync } from "node:fs";
describe("Refined preferences and auth", () => {
  it("defaults all ten preferences to known balanced", () => {
    const a = defaultAnswers();
    expect(Object.keys(a)).toHaveLength(10);
    expect(Object.values(a).every((v) => v.value === 50 && isKnown(v))).toBe(
      true,
    );
    expect(generateProfileDescription(a)).not.toBe(fallback);
  });
  it("preserves unknown positions and historical unanswered semantics", () => {
    const a = normalizeAnswers({
      hotel_style: { value: 86, answered: false },
      travel_pace: { value: 50, answered: true },
    });
    expect(a.hotel_style).toEqual({ value: 86, isUnknown: true });
    expect(isKnown(a.travel_pace)).toBe(true);
    expect(isKnown(a.culinary_style)).toBe(false);
    expect(generateProfileDescription({ hotel_style: a.hotel_style })).toBe(
      fallback,
    );
  });
  it("rejects ambiguous old/new answer flags", () =>
    expect(
      answersSchema.safeParse({
        hotel_style: { value: 50, answered: true, isUnknown: true },
      }).success,
    ).toBe(false));
  it("matches the confirmed hosted eight-digit OTP setting locally and keeps a token email", () => {
    expect(emailOtpLength).toBe(8);
    expect(readFileSync("supabase/config.toml", "utf8")).toContain(
      `otp_length = ${emailOtpLength}`,
    );
    expect(readFileSync("supabase/templates/otp.html", "utf8")).toContain(
      "{{ .Token }}",
    );
    expect(readFileSync("supabase/templates/otp.html", "utf8")).not.toContain(
      "ConfirmationURL",
    );
  });
});
describe("Request presentation and validation", () => {
  const base = {
    requestId: crypto.randomUUID(),
    key: crypto.randomUUID(),
    version: 0,
    timing: "dates",
    details: { start: "2027-06-12", end: "2027-06-19" },
    count: "3-4",
  };
  it("validates real ordered dates and optional seasonal year", () => {
    expect(requestUpdateSchema.safeParse(base).success).toBe(true);
    expect(
      requestUpdateSchema.safeParse({
        ...base,
        details: { start: "2027-02-30", end: "2027-06-19" },
      }).success,
    ).toBe(false);
    expect(
      requestUpdateSchema.safeParse({
        ...base,
        timing: "summer",
        details: { year: "next year" },
      }).success,
    ).toBe(false);
  });
  it("validates note length and trims blank notes", () => {
    expect(requestNoteSchema.safeParse({ ...base, note: " " }).success).toBe(
      false,
    );
    expect(
      requestNoteSchema.safeParse({ ...base, note: "a".repeat(3001) }).success,
    ).toBe(false);
  });
  it("renders readable changes and reference-bearing notification", () => {
    const changes = updateLines({
      note: null,
      changes: {
        timing: {
          before: { type: "spring", details: { year: "2027" } },
          after: { type: "summer", details: { year: "2027" } },
        },
        travellers: { before: "2", after: "3-4" },
      },
    });
    expect(changes).toEqual([
      "When: Spring 2027 → Summer 2027",
      "Travellers: 2 → 3–4",
    ]);
    const email = notificationEmail({
      event: "request_updated",
      recipient: "sales",
      agentEmail: "a@example.test",
      agency: null,
      reference: "Smith Family",
      requestNumber: "SIG-ABCDEFGH23",
      changes,
      url: "https://example.test/sales/requests/123",
    });
    expect(email.subject).toContain("SIG-ABCDEFGH23");
    expect(email.text).toContain("Spring 2027 → Summer 2027");
    expect(timingText("month", { month: "2027-09" })).toBe("September 2027");
  });
});
