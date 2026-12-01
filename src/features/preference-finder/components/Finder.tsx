"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sliders } from "./Sliders";
import type { Answers } from "../config/sliders";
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
  const [answers, setAnswers] = useState<Answers>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef("");
  const first = useRef(false);
  // Hydrate the browser draft after SSR; it is an external store unavailable on the server.
  useEffect(() => {
    track("landing_view");
    key.current = crypto.randomUUID();
    if (fresh) {
      localStorage.removeItem(draftKey);
      return;
    }
    const d = readDraft(localStorage.getItem(draftKey));
    if (d) {
      key.current = d.key;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage is unavailable during SSR
      setAnswers(d.answers);
    } else {
      localStorage.removeItem(draftKey);
    }
  }, [fresh]);
  const change = useCallback((id: string, value: number, answered: boolean) => {
    if (!first.current) {
      track("first_slider");
      first.current = true;
    }
    setAnswers((a) => {
      const next = { ...a, [id]: { value, answered } };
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
  }, []);
  async function save(action: "save_client_profile" | "create_client_request") {
    setBusy(true);
    setError("");
    track(
      action === "save_client_profile" ? "save_clicked" : "request_clicked",
    );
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
      window.location.href =
        "/agent/clients/" +
        id +
        (action === "create_client_request" ? "/requests/new" : "");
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
        source: d.action,
        disclosure: true,
      },
    })
      .then(({ id }) => {
        if (cancelled) return;
        localStorage.removeItem(draftKey);
        window.location.replace(
          "/agent/clients/" +
            id +
            (d.action === "create_client_request" ? "/requests/new" : ""),
        );
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [resume, authenticated]);
  return (
    <div className="stack">
      <div className="notice">
        <p>{content.invitation}</p>
        <div className="actions">
          <button disabled={busy} onClick={() => save("save_client_profile")}>
            Save Client Profile
          </button>
          <button
            disabled={busy}
            className="secondary"
            onClick={() => save("create_client_request")}
          >
            Request &amp; Connect with a Switzerland Expert
          </button>
        </div>
      </div>
      <FormStatus error={error} />
      <p className="muted">
        Every preference is optional. A balanced answer is different from
        leaving a preference unanswered.
      </p>
      <Sliders answers={answers} onChange={change} />
      <p className="muted">{content.privacy}</p>
    </div>
  );
}
