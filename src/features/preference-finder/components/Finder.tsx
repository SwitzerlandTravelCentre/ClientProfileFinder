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
import { readDraft, draftKey } from "../services/draft";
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
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const key = useRef("");
  const first = useRef(false);
  // Hydrate the browser draft after SSR; it is an external store unavailable on the server.
  useEffect(() => {
    track("landing_view");
    key.current = crypto.randomUUID();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- enable input only after the browser draft and idempotency key are initialized
    setReady(true);
    if (fresh) {
      localStorage.removeItem(draftKey);
      return;
    }
    const d = readDraft(localStorage.getItem(draftKey));
    if (d) {
      key.current = d.key;
      setAnswers(normalizeAnswers(d.answers));
    } else {
      localStorage.removeItem(draftKey);
    }
  }, [fresh]);
  const change = useCallback(
    (id: string, value: number, isUnknown: boolean) => {
      if (!first.current) {
        track("first_slider");
        first.current = true;
      }
      setAnswers((a) => {
        const next = { ...a, [id]: { value, isUnknown } };
        localStorage.setItem(
          draftKey,
          JSON.stringify({
            version: 1,
            expires: Date.now() + 7 * 86400000,
            key: key.current,
            action: "save_client_profile",
            answers: next,
          }),
        );
        return next;
      });
    },
    [],
  );
  async function save() {
    const action = "save_client_profile";
    setBusy(true);
    setError("");
    track("save_clicked");
    localStorage.setItem(
      draftKey,
      JSON.stringify({
        version: 1,
        expires: Date.now() + 7 * 86400000,
        key: key.current,
        action,
        answers,
      }),
    );
    if (!authenticated) {
      window.location.href = "/auth?pending=1";
      return;
    }
    try {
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
      localStorage.removeItem(draftKey);
      window.location.href = "/agent/clients/" + id;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!resume || !authenticated) return;
    const d = readDraft(localStorage.getItem(draftKey));
    if (!d) return;
    let cancelled = false;
    post("/api/agent", {
      action: "create",
      payload: {
        key: d.key,
        answers: d.answers,
        source: "save_client_profile",
        disclosure: true,
      },
    })
      .then(({ id }) => {
        if (cancelled) return;
        localStorage.removeItem(draftKey);
        window.location.replace("/agent/clients/" + id);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [resume, authenticated]);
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
