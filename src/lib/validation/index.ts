import { z } from "zod";
import {
  requestTypeIds,
  timingIds,
  travellerCountIds,
  contactIds,
} from "@/features/requests/config/options";
import { sliders } from "@/features/preference-finder/config/sliders";
const value = z.number().int().min(0).max(100);
export const answersSchema = z
  .record(
    z.string(),
    z.union([
      z.object({ value, isUnknown: z.boolean() }).strict(),
      z.object({ value, answered: z.boolean() }).strict(),
    ]),
  )
  .refine(
    (v) => Object.keys(v).every((k) => sliders.some((s) => s.id === k)),
    "Unknown preference",
  );
export const profileSchema = z.object({
  key: z.uuid(),
  name: z.string().trim().max(120).default(""),
  notes: z.string().max(3000).default(""),
  answers: answersSchema,
  source: z.enum(["save_client_profile", "create_client_request"]),
  disclosure: z.literal(true),
});
export const editSchema = z.object({
  id: z.uuid(),
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(120),
  notes: z.string().max(3000),
  answers: answersSchema,
  description: z.string().max(6000),
  refresh: z.boolean().default(false),
  status: z.enum(["active", "archived"]),
});
const timingFields = {
  timing: z.enum(timingIds),
  details: z
    .object({
      start: z.string().optional(),
      end: z.string().optional(),
      month: z.string().optional(),
      year: z.string().optional(),
    })
    .strict(),
  count: z.enum(travellerCountIds),
};
function validateTiming(
  v: { timing: string; details: Record<string, string | undefined> },
  c: z.RefinementCtx,
) {
  if (
    v.timing === "dates" &&
    (!z.iso.date().safeParse(v.details.start).success ||
      !z.iso.date().safeParse(v.details.end).success ||
      v.details.end! < v.details.start!)
  )
    c.addIssue({ code: "custom", message: "Enter valid start and end dates." });
  if (
    v.timing === "month" &&
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(v.details.month ?? "")
  )
    c.addIssue({ code: "custom", message: "Select a month and year." });
  if (
    ["spring", "summer", "autumn", "winter"].includes(v.timing) &&
    v.details.year &&
    !/^20[0-9]{2}$/.test(v.details.year)
  )
    c.addIssue({ code: "custom", message: "Enter a valid year." });
}
export const requestSchema = z
  .object({
    key: z.uuid(),
    profileId: z.uuid(),
    clientName: z.string().trim().min(1).max(120),
    type: z.enum(requestTypeIds),
    message: z.string().trim().max(3000),
    ...timingFields,
    contact: z.enum(contactIds),
    // SQL validates call requests after resolving an empty value against the stored account phone.
    phone: z.string().trim().max(50).default(""),
  })
  .superRefine(validateTiming);
export const requestUpdateSchema = z
  .object({
    requestId: z.uuid(),
    key: z.uuid(),
    version: z.number().int().min(0),
    ...timingFields,
  })
  .superRefine(validateTiming);
export const requestNoteSchema = z.object({
  requestId: z.uuid(),
  key: z.uuid(),
  version: z.number().int().min(0),
  note: z.string().trim().min(1, "Enter a note.").max(3000),
});
export const accountSchema = z.object({
  name: z.string().max(120),
  agency_name: z.string().max(200),
  phone: z.string().max(50),
  preferred_contact_method: z.enum(contactIds),
  status_update_emails_enabled: z.boolean(),
});
