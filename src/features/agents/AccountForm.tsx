"use client";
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
          setMessage("Account settings saved.");
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>Verified email: {a.email}</p>
      <label>
        Agent name (optional)
        <input name="name" defaultValue={a.name ?? ""} maxLength={120} />
      </label>
      <label>
        Agency name (optional)
        <input
          name="agency_name"
          defaultValue={a.agency_name ?? ""}
          maxLength={200}
        />
      </label>
      <label>
        Your telephone (optional)
        <input
          name="phone"
          type="tel"
          defaultValue={a.phone ?? ""}
          maxLength={50}
        />
      </label>
      <label>
        Preferred contact method
        <select
          name="contact"
          defaultValue={a.preferred_contact_method ?? "email"}
        >
          <option value="email">Email me first</option>
          <option value="call">Please call me</option>
          <option value="either">Either is fine</option>
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          name="updates"
          defaultChecked={a.status_update_emails_enabled}
        />
        Email me when my requests change status
      </label>
      <p className="muted">
        Essential confirmations and login codes are sent separately. This does
        not subscribe you to marketing.
      </p>
      <FormStatus error={error} message={message} />
      <button disabled={busy}>Save Account Settings</button>
    </form>
  );
}
