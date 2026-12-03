"use client";
import { ui } from "@/config/ui";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ClientRequest } from "@/domain/models";
import { content } from "@/config/content";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
import { TimingFields, timingPayload } from "./TimingFields";
export function RequestActions({ request: r }: { request: ClientRequest }) {
  const [mode, setMode] = useState<"update" | "note" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const key = useRef("");
  const router = useRouter();
  useEffect(() => {
    key.current = crypto.randomUUID();
  }, []);
  if (["confirmed", "closed_without_booking"].includes(r.status))
    return <p>{content.closedRequest}</p>;
  function open(value: "update" | "note") {
    // A new intent gets a new key; failed network retries within this form retain the existing key.
    key.current = crypto.randomUUID();
    setMode(value);
    setError("");
    setMessage("");
  }
  return (
    <section className="stack">
      {!mode && (
        <div className="actions">
          <button onClick={() => open("update")}>
            {content.updateRequest}
          </button>
          <button className="secondary" onClick={() => open("note")}>
            {content.addNote}
          </button>
        </div>
      )}
      {mode && (
        <form
          className="card stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            const f = new FormData(e.currentTarget);
            try {
              await post("/api/agent", {
                action: mode === "note" ? "request_note" : "request_update",
                payload: {
                  requestId: r.id,
                  key: key.current,
                  version: r.agent_update_version,
                  ...(mode === "note"
                    ? { note: f.get("note") }
                    : timingPayload(f)),
                },
              });
              setMessage(
                mode === "note" ? content.noteSent : content.changesSaved,
              );
              setMode(null);
              key.current = crypto.randomUUID();
              router.refresh();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>{mode === "note" ? content.addNote : content.updateRequest}</h2>
          {mode === "note" ? (
            <label>
              {ui.note}
              <textarea
                name="note"
                required
                maxLength={3000}
                placeholder={ui.addNewInformationForStcSignature}
              />
            </label>
          ) : (
            <TimingFields
              initial={r.travel_timing_type}
              details={r.travel_timing_details}
              count={r.traveller_count_category}
            />
          )}
          <div className="actions">
            <button disabled={busy}>
              {mode === "note" ? content.sendNote : content.saveChanges}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => {
                setMode(null);
                setError("");
              }}
            >
              {content.cancel}
            </button>
          </div>
        </form>
      )}
      <FormStatus error={error} message={message} />
    </section>
  );
}
