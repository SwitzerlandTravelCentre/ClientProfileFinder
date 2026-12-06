import { z } from "zod";
import { answersSchema } from "@/lib/validation";
import { readStored, removeStored, writeStored } from "@/lib/browser-storage";
import type { Answers } from "../config/sliders";
export const draftKey = "stc-client-draft-v1";
export const draftSchema = z.object({
  version: z.literal(1),
  expires: z.number(),
  key: z.uuid(),
  action: z.enum(["save_client_profile", "create_client_request"]),
  answers: answersSchema,
});
export function readDraft(value: string | null, now = Date.now()) {
  try {
    const r = draftSchema.safeParse(JSON.parse(value ?? "null"));
    return r.success &&
      r.data.expires > now &&
      r.data.expires <= now + 7 * 86400000
      ? r.data
      : null;
  } catch {
    return null;
  }
}

export function loadDraft() {
  return readDraft(readStored("localStorage", draftKey));
}

export type DraftAction = z.infer<typeof draftSchema>["action"];

export function storeDraft(
  key: string,
  answers: Answers,
  action: DraftAction = "save_client_profile",
) {
  return writeStored(
    "localStorage",
    draftKey,
    JSON.stringify({
      version: 1,
      expires: Date.now() + 7 * 86400000,
      key,
      action,
      answers,
    }),
  );
}

export function clearDraft() {
  removeStored("localStorage", draftKey);
}
