export const requestTypeIds = ["consultation", "journey"] as const;
export const methodIds = ["text", "saved", "custom"] as const;
export const timingIds = [
  "unsure",
  "dates",
  "month",
  "spring",
  "summer",
  "autumn",
  "winter",
] as const;
export const travellerCountIds = ["unsure", "1", "2", "3-4", "5+"] as const;
export const contactIds = ["call", "email", "either"] as const;
export const timingLabels: Record<(typeof timingIds)[number], string> = {
  unsure: "Not sure yet",
  dates: "Specific dates",
  month: "Month and year",
  spring: "Spring",
  summer: "Summer",
  autumn: "Autumn",
  winter: "Winter",
};
export const travellerCountLabels: Record<
  (typeof travellerCountIds)[number],
  string
> = {
  unsure: "Not sure yet",
  "1": "1",
  "2": "2",
  "3-4": "3–4",
  "5+": "5 or more",
};
export const contactLabels: Record<(typeof contactIds)[number], string> = {
  call: "Please call me",
  email: "Email me first",
  either: "Either is fine",
};
