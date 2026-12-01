"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { Sliders } from "@/features/preference-finder/components/Sliders";
import { activeDescription, type Profile } from "@/domain/models";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
export function ProfileEditor({ profile: p }: { profile: Profile }) {
  const [answers, setAnswers] = useState(p.slider_answers);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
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
        const form = e.currentTarget;
        const f = new FormData(form);
        const refresh =
          (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
          "refresh";
        if (
          refresh &&
          !confirm(
            "Replace the active written description with one based on the current preferences? The previous version will be kept.",
          )
        )
          return;
        setBusy(true);
        setError("");
        try {
          await post("/api/agent", {
            action: "update",
            payload: {
              id: p.id,
              version: p.version,
              name: f.get("name"),
              notes: f.get("notes"),
              description: f.get("description"),
              status: f.get("status"),
              answers,
              refresh,
            },
          });
          router.push("/agent/clients/" + p.id);
          router.refresh();
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Client reference or alias
        <input
          name="name"
          defaultValue={p.display_name}
          required
          maxLength={120}
        />
      </label>
      <label>
        Profile context
        <textarea name="notes" defaultValue={p.notes} maxLength={3000} />
      </label>
      <Sliders answers={answers} onChange={change} />
      <label>
        Written description
        <textarea
          name="description"
          defaultValue={activeDescription(p)}
          maxLength={6000}
        />
      </label>
      <p className="muted">
        Manual descriptions are preserved when preferences change. Refresh
        explicitly to replace them.
      </p>
      <label>
        Profile status
        <select name="status" defaultValue={p.status}>
          <option value="active">Active</option>
          <option value="archived">Archived — keep request history</option>
        </select>
      </label>
      <FormStatus error={error} />
      <div className="actions">
        <button disabled={busy}>Save Changes</button>
        <button disabled={busy} value="refresh" className="secondary">
          Refresh Description from Preferences
        </button>
      </div>
      {p.description_history.length > 0 && (
        <details>
          <summary>
            Previous descriptions (recover by copying into the editor)
          </summary>
          {p.description_history.map((v, i) => (
            <p className="card preserve" key={i}>
              {v}
            </p>
          ))}
        </details>
      )}
    </form>
  );
}
