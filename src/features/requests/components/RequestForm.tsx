"use client";
import { ui } from "@/config/ui";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Agent, Profile } from "@/domain/models";
import { post } from "@/lib/http";
import { track } from "@/lib/analytics";
import { readStored, removeStored, writeStored } from "@/lib/browser-storage";
import { FormStatus } from "@/components/ui/FormStatus";
import { content } from "@/config/content";
import { contactIds, contactLabels } from "../config/options";
import { TimingFields, timingPayload } from "./TimingFields";
export function RequestForm({
  profile: p,
  agent,
  consultation = false,
}: {
  profile: Profile;
  agent: Agent;
  consultation?: boolean;
}) {
  const [contact, setContact] = useState(
    agent.preferred_contact_method ?? "email",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef("");
  const storageKey = "stc-request-key-" + p.id;
  useEffect(() => {
    key.current = "";
    track("request_started");
  }, [p.id]);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        const f = new FormData(e.currentTarget);
        try {
          if (!key.current) {
            key.current =
              readStored("sessionStorage", storageKey) || crypto.randomUUID();
            writeStored("sessionStorage", storageKey, key.current);
          }
          const { id } = await post("/api/agent", {
            action: "request",
            payload: {
              key: key.current,
              profileId: p.id,
              clientName: f.get("clientName"),
              type: consultation ? "consultation" : "journey",
              message: f.get("message"),
              ...timingPayload(f),
              contact,
              phone: f.get("phone") ?? agent.phone ?? "",
            },
          });
          removeStored("sessionStorage", storageKey);
          track("request_submitted");
          window.location.href = `/agent/clients/${p.id}/requests/${id}?sent=1`;
        } catch (e) {
          setError((e as Error).message);
          setBusy(false);
        }
      }}
    >
      <label>
        {ui.client2}
        <input
          name="clientName"
          defaultValue={p.display_name}
          required
          maxLength={120}
        />
      </label>
      <label>
        {ui.clientWishes}
        <textarea
          name="message"
          maxLength={3000}
          placeholder={ui.clientWishesPlaceholder}
        />
      </label>
      <TimingFields />
      <fieldset className="contact-options">
        <legend>{ui.howShouldWeContactYou}</legend>
        <div className="actions">
          {contactIds.map((x) => (
            <label key={x}>
              <input
                type="radio"
                name="contact"
                value={x}
                checked={contact === x}
                onChange={() => setContact(x)}
              />
              {contactLabels[x]}
            </label>
          ))}
        </div>
      </fieldset>
      {contact === "call" && !agent.phone && (
        <label>
          {ui.telephone}
          <input
            name="phone"
            type="tel"
            required
            pattern="[+0-9 ()-]{6,50}"
            maxLength={50}
          />
        </label>
      )}
      <div className="muted">
        <p>
          {[agent.name, agent.agency_name, agent.email, agent.phone]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <Link href="/agent/account">{ui.editContactDetails}</Link>
      </div>
      <FormStatus error={error} />
      <div className="actions">
        <button disabled={busy}>{busy ? ui.sending : content.send}</button>
        <Link href={"/agent/clients/" + p.id}>{content.cancel}</Link>
      </div>
    </form>
  );
}
