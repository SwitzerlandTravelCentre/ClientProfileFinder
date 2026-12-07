"use client";
import { ui } from "@/config/ui";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { normalizeAnswers } from "@/features/preference-finder/config/sliders";
import { Sliders } from "@/features/preference-finder/components/Sliders";
import { activeDescription, type Profile } from "@/domain/models";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
export function ProfileEditor({
  profile: p,
  focusName = false,
}: {
  profile: Profile;
  focusName?: boolean;
}) {
  const [answers, setAnswers] = useState(() =>
    normalizeAnswers(p.slider_answers),
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const change = useCallback(
    (id: string, value: number, isUnknown: boolean) =>
      setAnswers((a) => ({ ...a, [id]: { value, isUnknown } })),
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
            "Reset the travel preferences summary to match the current sliders? The previous version will be kept.",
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
        {ui.client2}
        <input
          name="name"
          autoFocus={focusName}
          defaultValue={p.display_name}
          required
          maxLength={120}
        />
      </label>
      <label>
        {ui.notes}
        <textarea name="notes" defaultValue={p.notes} maxLength={3000} />
      </label>
      <section id="preferences">
        <Sliders answers={answers} onChange={change} />
      </section>
      <label>
        {ui.travelPreferencesSummary}
        <textarea
          name="description"
          defaultValue={activeDescription(p)}
          maxLength={6000}
          aria-describedby="preference-summary-help"
        />
      </label>
      <p className="muted" id="preference-summary-help">
        {ui.preferenceSummaryHelp}
      </p>
      <details>
        <summary>{ui.manageClient}</summary>
        <label>
          {ui.clientStatus}
          <select name="status" defaultValue={p.status}>
            <option value="active">{ui.active}</option>
            <option value="archived">{ui.archivedKeepRequestHistory}</option>
          </select>
        </label>
      </details>
      <FormStatus error={error} />
      <div className="actions">
        <button disabled={busy}>{ui.saveChanges}</button>
        <button disabled={busy} value="refresh" className="secondary">
          {ui.resetToSliderSummary}
        </button>
        <a href={"/agent/clients/" + p.id}>{ui.cancel}</a>
      </div>
      {p.description_history.length > 0 && (
        <details>
          <summary>{ui.previousDescriptions}</summary>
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
