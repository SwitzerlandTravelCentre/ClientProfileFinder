export const opportunityStatuses = [
  "new",
  "contacted",
  "in_discussion",
  "closed",
] as const;
export const requestStatuses = {
  new: "Request received",
  contacted: "In discussion",
  designing: "Designing the journey",
  proposal_shared: "Proposal prepared",
  confirmed: "Journey confirmed",
  closed_without_booking: "Request closed",
} as const;
export const statusExplanations = {
  new: "We've received your enquiry and will review the details.",
  contacted: "Our Switzerland team is discussing the possibilities with you.",
  designing: "We're developing the proposed journey for your client.",
  proposal_shared:
    "A proposal has been prepared. Our team will coordinate the next steps with you.",
  confirmed: "Your client's journey has been confirmed.",
  closed_without_booking:
    "This enquiry has been closed. Contact our team whenever you wish to explore further options.",
};
