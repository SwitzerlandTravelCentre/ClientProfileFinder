"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Agent, Profile } from "@/domain/models";
import { activeDescription } from "@/domain/models";
import { Sliders } from "@/features/preference-finder/components/Sliders";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
import { track } from "@/lib/analytics";
import { content } from "@/config/content";
import {
  timingIds,
  timingLabels,
  travellerCountIds,
  travellerCountLabels,
  contactIds,
  contactLabels,
} from "../config/options";
export function RequestForm({
  profile: p,
  agent,
  consultation = false,
}: {
  profile: Profile;
  agent: Agent;
  consultation?: boolean;
}) {
  const [type, setType] = useState(consultation ? "consultation" : "journey");
  const [method, setMethod] = useState(consultation ? "saved" : "text");
  const [timing, setTiming] = useState("unsure");
  const [contact, setContact] = useState(
    agent.preferred_contact_method ?? "email",
  );
  const [answers, setAnswers] = useState(p.slider_answers);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef("");
  useEffect(() => {
    const storage = "stc-request-key-" + p.id;
    key.current = sessionStorage.getItem(storage) || crypto.randomUUID();
    sessionStorage.setItem(storage, key.current);
    track("request_started");
  }, [p.id]);
  const change = useCallback(
    (id: string, value: number, answered: boolean) =>
      setAnswers((a) => ({ ...a, [id]: { value, answered } })),
    [],
  );
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const f = new FormData(e.currentTarget);
        try {
          const { id } = await post("/api/agent", {
            action: "request",
            payload: {
              key: key.current,
              profileId: p.id,
              type,
              method,
              message: f.get("message") ?? "",
              timing: type === "consultation" ? "unsure" : timing,
              details: {
                start: f.get("start") || undefined,
                end: f.get("end") || undefined,
                month: f.get("month") || undefined,
              },
              count: f.get("count") ?? "unsure",
              contact,
              phone: f.get("phone") ?? "",
              answers,
              attach: f.has("attach"),
              saveToProfile: f.has("saveToProfile"),
              name: f.get("name") ?? "",
              agency: f.get("agency") ?? "",
            },
          });
          track("request_submitted");
          sessionStorage.removeItem("stc-request-key-" + p.id);
          window.location.href = "/agent/clients/" + p.id + "/requests/" + id;
        } catch (e) {
          setError((e as Error).message);
          setBusy(false);
        }
      }}
    >
      <p className="notice">
        Client profile: <strong>{p.display_name}</strong>. Our Switzerland
        experts will discuss the possibilities with you personally.
      </p>
      <div className="grid">
        <label>
          Request type
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="journey">Journey planning</option>
            <option value="consultation">Personal consultation</option>
          </select>
        </label>
        <label>
          How would you like to describe the request?
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="text">Write a Request</option>
            <option value="saved">Use Saved Client Profile</option>
            <option value="custom">Explore Preferences Again</option>
          </select>
        </label>
      </div>
      {method === "saved" && (
        <p className="card preserve">{activeDescription(p)}</p>
      )}
      {method === "custom" && (
        <>
          <Sliders answers={answers} onChange={change} />
          <label>
            <input type="checkbox" name="saveToProfile" />
            Also save these preferences to the master client profile
          </label>
          <p className="muted">
            Otherwise, these preferences apply only to this request.
          </p>
        </>
      )}
      {method === "text" && (
        <label>
          <input type="checkbox" name="attach" />
          Attach saved client preferences
        </label>
      )}
      <label>
        {type === "consultation"
          ? "Discussion note (optional)"
          : "Tell us about your client's plans"}
        <textarea
          name="message"
          maxLength={3000}
          placeholder="Is there a special occasion, a particular destination or anything else we should know about your client's plans?"
        />
      </label>
      {type === "journey" && (
        <div className="card stack">
          <label>
            Approximate travel timing
            <select value={timing} onChange={(e) => setTiming(e.target.value)}>
              {timingIds.map((x) => (
                <option key={x} value={x}>
                  {timingLabels[x]}
                </option>
              ))}
            </select>
          </label>
          {timing === "dates" && (
            <div className="grid">
              <label>
                Start date
                <input type="date" name="start" required />
              </label>
              <label>
                End date
                <input type="date" name="end" required />
              </label>
            </div>
          )}
          {timing === "month" && (
            <label>
              Month and year
              <input type="month" name="month" required />
            </label>
          )}
          <label>
            Number of travellers
            <select name="count">
              {travellerCountIds.map((x) => (
                <option key={x} value={x}>
                  {travellerCountLabels[x]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="grid">
        <label>
          Contact me by
          <select value={contact} onChange={(e) => setContact(e.target.value)}>
            {contactIds.map((x) => (
              <option key={x} value={x}>
                {contactLabels[x]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Agent telephone {contact === "call" ? "(required)" : "(optional)"}
          <input
            name="phone"
            type="tel"
            required={contact === "call"}
            defaultValue={agent.phone ?? ""}
            maxLength={50}
          />
        </label>
        <label>
          Agent name (optional)
          <input name="name" defaultValue={agent.name ?? ""} maxLength={120} />
        </label>
        <label>
          Agency name (optional)
          <input
            name="agency"
            defaultValue={agent.agency_name ?? ""}
            maxLength={200}
          />
        </label>
      </div>
      <p className="muted">{content.privacy}</p>
      <FormStatus error={error} />
      <button disabled={busy}>{busy ? "Submitting…" : "Submit Request"}</button>
    </form>
  );
}
