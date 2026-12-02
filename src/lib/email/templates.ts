export function notificationEmail(input: {
  event: string;
  recipient: "agent" | "sales";
  agentEmail: string;
  agency: string | null;
  reference: string;
  requestNumber?: string;
  changes?: string[];
  url: string;
}) {
  const {
    event,
    recipient,
    reference,
    requestNumber,
    changes = [],
    url,
  } = input;
  const action =
    event === "profile_saved"
      ? "Client saved"
      : event === "request_submitted"
        ? "Request received"
        : "Request updated";
  return {
    subject: ["STC Signature", requestNumber, action]
      .filter(Boolean)
      .join(" · "),
    text: [
      requestNumber,
      "Client: " + reference,
      ...(recipient === "sales"
        ? [
            "Travel agent: " + input.agentEmail,
            ...(input.agency ? ["Agency: " + input.agency] : []),
          ]
        : [
            event === "profile_saved"
              ? "Your client has been saved."
              : event === "request_submitted"
                ? "STC Signature has received your request."
                : "Your request has an update.",
          ]),
      ...changes,
      url,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
