"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Staff } from "@/domain/models";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
export function SalesAction({
  id,
  kind,
  status,
  owner,
  staff,
  statuses,
}: {
  id: string;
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
        setBusy(true);
        setError("");
        const f = new FormData(e.currentTarget);
        try {
          await post("/api/sales", {
            action: kind,
            payload: {
              id,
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
      <h2>Sales follow-up</h2>
      <div className="grid">
        <label>
          Status
          <select name="status" defaultValue={status}>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <label>
          Assigned employee
          <select name="owner" defaultValue={owner ?? ""}>
            <option value="">Unassigned</option>
            {staff
              .filter((s) => s.active)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.role} · {s.auth_user_id}
                </option>
              ))}
          </select>
        </label>
      </div>
      <label>
        Internal note / contact activity
        <textarea name="note" maxLength={3000} />
      </label>
      <p className="muted">
        Internal notes and assignments are never shown to travel agents.
      </p>
      <FormStatus error={error} />
      <button disabled={busy}>Save Sales Update</button>
    </form>
  );
}
