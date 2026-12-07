"use client";
import { ui } from "@/config/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { ClientRequest } from "@/domain/models";
import { content } from "@/config/content";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
import { TimingFields, timingPayload } from "./TimingFields";
export function RequestActions({
  request: r,
  children,
}: {
  request: ClientRequest;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<"update" | "note" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const key = useRef("");
  const form = useRef<HTMLFormElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const router = useRouter();
  const closed = ["confirmed", "closed_without_booking"].includes(r.status);

  useEffect(() => {
    if (mode) {
      form.current?.querySelector<HTMLElement>("select, textarea")?.focus();
    } else {
      trigger.current?.focus();
      trigger.current = null;
    }
  }, [mode]);

  function open(value: "update" | "note", button: HTMLButtonElement) {
    trigger.current = button;
    // A new intent gets a new key; failed network retries within this form retain the existing key.
    key.current = crypto.randomUUID();
    setMode(value);
    setError("");
    setMessage("");
  }
  return (
    <>
      <div className="page-heading actions">
        {children}
        {closed ? (
          <p>{content.closedRequest}</p>
        ) : (
          <div className="actions">
            <button
              className="secondary"
              aria-expanded={mode === "note"}
              disabled={mode !== null}
              onClick={(e) => open("note", e.currentTarget)}
            >
              {content.addNote}
            </button>
            <button
              aria-expanded={mode === "update"}
              disabled={mode !== null}
              onClick={(e) => open("update", e.currentTarget)}
            >
              {content.updateRequest}
            </button>
          </div>
        )}
      </div>
      {!closed && mode && (
        <form
          className="card stack"
          ref={form}
          aria-labelledby="request-editor-heading"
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
              router.refresh();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 id="request-editor-heading">
            {mode === "note" ? content.addNote : content.updateRequest}
          </h2>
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
            <div className="grid">
              <TimingFields
                initial={r.travel_timing_type}
                details={r.travel_timing_details}
                count={r.traveller_count_category}
              />
            </div>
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
          <FormStatus error={error} />
        </form>
      )}
      <FormStatus message={message} />
    </>
  );
}
