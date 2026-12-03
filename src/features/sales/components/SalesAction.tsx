"use client";
import { ui } from "@/config/ui";
import { requestStatuses } from "@/domain/statuses";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Staff } from "@/domain/models";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
export function SalesAction({
  id,
  revision,
  kind,
  status,
  owner,
  staff,
  statuses,
}: {
  id: string;
  revision: number;
  kind: "opportunity" | "request";
  status: string;
  owner: string | null;
  staff: Staff[];
  statuses: string[];
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        setError("");
        const f = new FormData(e.currentTarget);
        try {
          await post("/api/sales", {
            action: kind,
            payload: {
              id,
              revision,
              status: f.get("status"),
              owner: f.get("owner"),
              note: f.get("note"),
            },
          });
          router.refresh();
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h2>{ui.salesFollowUp}</h2>
      <div className="grid">
        <label>
          {ui.status}
          <select aria-label={ui.status} name="status" defaultValue={status}>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {requestStatuses[s as keyof typeof requestStatuses] ??
                  s.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <label>
          {ui.assignedEmployee}
          <select name="owner" defaultValue={owner ?? ""}>
            <option value="">{ui.unassigned}</option>
            {staff
              .filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.email || s.role}
                </option>
              ))}
          </select>
        </label>
      </div>
      <label>
        {ui.internalNote}
        <textarea name="note" maxLength={3000} />
      </label>
      <p className="muted">{ui.internalNotesAndAssignmentsAreNeverShown}</p>
      <FormStatus error={error} />
      <button disabled={busy}>{ui.saveChanges}</button>
    </form>
  );
}
