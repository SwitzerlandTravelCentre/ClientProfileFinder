export function notificationEmail(input: {
  event: string;
  recipient: "agent" | "sales";
  agentEmail: string;
  agency: string | null;
  reference: string;
  url: string;
}) {
  const { event, recipient, reference, url } = input;
  const subject =
    event === "profile_saved"
      ? "Your client profile has been saved"
      : event === "request_submitted"
        ? "Your client's request has been received"
        : "Your client's request has an update";
  return {
    subject:
      recipient === "sales"
        ? "Switzerland enquiry: " + event.replaceAll("_", " ")
        : subject,
    text:
      recipient === "sales"
        ? "Travel agent: " +
          input.agentEmail +
          "\nAgency: " +
          (input.agency || "Not supplied") +
          "\nClient reference: " +
          reference +
          "\nEvent: " +
          event +
          "\nReview securely: " +
          url
        : "Client reference: " +
          reference +
          "\n" +
          (event === "profile_saved"
            ? "Your Switzerland client profile has been saved. Our team can follow up with you personally."
            : event === "request_submitted"
              ? "Our Switzerland team has received your request and will discuss your client's plans with you."
              : "There is an update to your client's enquiry.") +
          "\nOpen your workspace: " +
          url,
  };
}
