"use client";
import { ui } from "@/config/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sliders } from "./Sliders";
import {
  defaultAnswers,
  isKnown,
  normalizeAnswers,
  sliders,
  type Answers,
} from "../config/sliders";
import { clearDraft, loadDraft, storeDraft } from "../services/draft";
import { content } from "@/config/content";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
import { track } from "@/lib/analytics";
export function Finder({
  authenticated = false,
  resume = false,
  fresh = false,
}: {
  authenticated?: boolean;
  resume?: boolean;
  fresh?: boolean;
}) {
  const [answers, setAnswers] = useState<Answers>(defaultAnswers);
  const latestAnswers = useRef(answers);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const key = useRef("");
  const first = useRef(false);
  // Hydrate the browser draft after SSR; it is an external store unavailable on the server.
  useEffect(() => {
    track("landing_view");
    const draft = fresh ? null : loadDraft();
    key.current = draft?.key ?? crypto.randomUUID();
    latestAnswers.current = draft
      ? normalizeAnswers(draft.answers)
      : defaultAnswers();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the browser draft and enable inputs together
    setReady(true);
    setAnswers(latestAnswers.current);
    if (!draft) {
      clearDraft();
      if (resume && authenticated) setError(content.pendingDraftUnavailable);
      return;
    }
    if (!resume || !authenticated) return;
    setBusy(true);
    let cancelled = false;
    post("/api/agent", {
      action: "create",
      payload: {
        key: draft.key,
        answers: draft.answers,
        source: "save_client_profile",
        disclosure: true,
      },
    })
      .then(({ id }) => {
        if (cancelled) return;
        clearDraft();
        window.location.replace("/agent/clients/" + id);
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setError(e.message);
        setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fresh, resume, authenticated]);
  const change = useCallback(
    (id: string, value: number, isUnknown: boolean) => {
      if (!first.current) {
        track("first_slider");
        first.current = true;
      }
      const next = { ...latestAnswers.current, [id]: { value, isUnknown } };
      latestAnswers.current = next;
      setAnswers(next);
      storeDraft(key.current, next);
    },
    [],
  );
  async function save() {
    const action = "save_client_profile";
    setBusy(true);
    setError("");
    track("save_clicked");
    try {
      const draftStored = storeDraft(key.current, answers);
      if (!authenticated) {
        if (!draftStored) throw new Error(content.draftStorageUnavailable);
        window.location.href = "/auth?pending=1";
        return;
      }
      const { id } = await post("/api/agent", {
        action: "create",
        payload: {
          key: key.current,
          answers,
          source: action,
          disclosure: true,
        },
      });
      track("profile_saved");
      clearDraft();
      window.location.href = "/agent/clients/" + id;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  const enabled = sliders.filter((slider) => slider.enabled);
  const included = enabled.filter((slider) =>
    isKnown(answers[slider.id]),
  ).length;
  return (
    <>
      <div className="actions page-heading">
        <div>
          <h1>{content.headline}</h1>
          <p>{content.intro}</p>
        </div>
        <div className="answer-progress">
          <div className="actions">
            <span className="muted">{content.includedPreferences}</span>
            <span>
              {included} of {enabled.length}
            </span>
          </div>
          <progress
            aria-label={content.includedPreferences}
            value={included}
            max={enabled.length}
          />
        </div>
      </div>
      <fieldset className="stack finder-controls" disabled={!ready || busy}>
        <Sliders answers={answers} onChange={change} />
        <FormStatus error={error} />
        <div className="card actions save-bar">
          <p className="muted">{content.invitation}</p>
          <a href="/privacy">{ui.privacy}</a>
          <button disabled={busy} onClick={save}>
            {busy ? "Saving…" : content.save}
          </button>
        </div>
      </fieldset>
    </>
  );
}
