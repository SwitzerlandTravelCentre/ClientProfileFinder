import { z } from "zod";
import {
  requestTypeIds,
  methodIds,
  timingIds,
  travellerCountIds,
  contactIds,
} from "@/features/requests/config/options";
import { sliders } from "@/features/preference-finder/config/sliders";
export const answersSchema = z
  .record(
    z.string(),
    z
      .object({
        value: z.number().int().min(0).max(100),
        answered: z.boolean(),
      })
      .strict(),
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
export const requestSchema = z
  .object({
    key: z.uuid(),
    profileId: z.uuid(),
    type: z.enum(requestTypeIds),
    method: z.enum(methodIds),
    message: z.string().trim().max(3000),
    timing: z.enum(timingIds),
    details: z
      .object({
        start: z.string().optional(),
        end: z.string().optional(),
        month: z.string().optional(),
      })
      .strict(),
    count: z.enum(travellerCountIds),
    contact: z.enum(contactIds),
    phone: z.string().trim().max(50),
    answers: answersSchema,
    attach: z.boolean(),
    saveToProfile: z.boolean().default(false),
    name: z.string().max(120).default(""),
    agency: z.string().max(200).default(""),
  })
  .superRefine((v, c) => {
    const err = (message: string) => c.addIssue({ code: "custom", message });
    if (v.contact === "call" && !/^[+\d ()-]{6,50}$/.test(v.phone))
      err("Enter the agent's telephone number to request a call.");
    if (
      v.type === "journey" &&
      v.timing === "dates" &&
      (!z.iso.date().safeParse(v.details.start).success ||
        !z.iso.date().safeParse(v.details.end).success ||
        v.details.end! < v.details.start!)
    )
      err("Enter valid start and end dates, including the year.");
    if (
      v.type === "journey" &&
      v.timing === "month" &&
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(v.details.month ?? "")
    )
      err("Select a month and year.");
    if (
      v.type === "journey" &&
      v.method === "text" &&
      !v.attach &&
      !v.message &&
      v.timing === "unsure" &&
      v.count === "unsure"
    )
      err("Tell us a little about the journey.");
  });
export const accountSchema = z.object({
  name: z.string().max(120),
  agency_name: z.string().max(200),
  phone: z.string().max(50),
  preferred_contact_method: z.enum(["email", "call", "either"]),
  status_update_emails_enabled: z.boolean(),
});
