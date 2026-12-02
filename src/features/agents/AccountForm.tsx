"use client";
import { ui } from "@/config/ui";
import { useState } from "react";
import type { Agent } from "@/domain/models";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
export function AccountForm({ agent: a }: { agent: Agent }) {
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        setMessage("");
        const f = new FormData(e.currentTarget);
        try {
          await post("/api/agent", {
            action: "account",
            payload: {
              name: f.get("name"),
              agency_name: f.get("agency_name"),
              phone: f.get("phone"),
              preferred_contact_method: f.get("contact"),
              status_update_emails_enabled: f.has("updates"),
            },
          });
          setMessage("Changes saved");
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        {ui.email}
        {a.email}
      </p>
      <label>
        {ui.name}
        <input name="name" defaultValue={a.name ?? ""} maxLength={120} />
      </label>
      <label>
        {ui.agencyName}
        <input
          name="agency_name"
          defaultValue={a.agency_name ?? ""}
          maxLength={200}
        />
      </label>
      <label>
        {ui.telephone}
        <input
          name="phone"
          type="tel"
          defaultValue={a.phone ?? ""}
          maxLength={50}
        />
      </label>
      <label>
        {ui.preferredContactMethod}
        <select
          name="contact"
          defaultValue={a.preferred_contact_method ?? "email"}
        >
          <option value="email">{ui.email2}</option>
          <option value="call">{ui.callMe}</option>
          <option value="either">{ui.either}</option>
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          name="updates"
          defaultChecked={a.status_update_emails_enabled}
        />
        {ui.emailMeWhenMyRequestsChangeStatus}
      </label>
      <p className="muted">{ui.essentialConfirmationsAndLoginCodesAreSent}</p>
      <FormStatus error={error} message={message} />
      <button disabled={busy}>{ui.saveChanges}</button>
    </form>
  );
}
