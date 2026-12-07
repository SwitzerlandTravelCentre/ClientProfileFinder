import {
  timingLabels,
  travellerCountLabels,
  contactLabels,
} from "../config/options";
import type { RequestUpdate } from "@/domain/models";
export function timingText(kind: string, details: Record<string, string> = {}) {
  if (kind === "dates")
    return [details.start, details.end]
      .filter(Boolean)
      .map((date) =>
        new Date(date + "T12:00:00Z").toLocaleDateString("en-GB", {
          timeZone: "UTC",
        }),
      )
      .join(" – ");
  if (kind === "month" && details.month)
    return new Date(details.month + "-01T12:00:00Z").toLocaleDateString(
      "en-GB",
      { month: "long", year: "numeric", timeZone: "UTC" },
    );
  return [
    timingLabels[kind as keyof typeof timingLabels] ?? "Not sure yet",
    details.year,
  ]
    .filter(Boolean)
    .join(" ");
}
export const travellerText = (count: string) =>
  travellerCountLabels[count as keyof typeof travellerCountLabels] ??
  "Not sure yet";
export const contactText = (contact: string) =>
  contactLabels[contact as keyof typeof contactLabels] ?? "Email";
export function updateLines(update: Pick<RequestUpdate, "note" | "changes">) {
  const lines: string[] = [];
  if (update.changes.timing) {
    const t = update.changes.timing;
    lines.push(
      `When: ${timingText(t.before.type, t.before.details)} → ${timingText(t.after.type, t.after.details)}`,
    );
  }
  if (update.changes.travellers) {
    const t = update.changes.travellers;
    lines.push(
      `Travellers: ${travellerText(t.before)} → ${travellerText(t.after)}`,
    );
  }
  if (update.note) lines.push(update.note);
  return lines;
}

const requestDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Zurich",
});

export function requestDateText(value: string) {
  return requestDateFormat.format(new Date(value));
}

export function isRequestUpdateReviewed(
  update: Pick<RequestUpdate, "created_at">,
  reviewedAt: string | null,
) {
  return (
    reviewedAt !== null &&
    Date.parse(update.created_at) <= Date.parse(reviewedAt)
  );
}
