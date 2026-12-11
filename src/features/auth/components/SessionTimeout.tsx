"use client";

import { useEffect, useRef, useState } from "react";
import { logoutStateEvent, type SessionStatus } from "@/config/auth";

const warningMs = 2 * 60 * 1000;
const activityIntervalMs = 5_000;
const retryMs = 5_000;
const activityEvents = ["pointerdown", "keydown", "input", "wheel"] as const;

export function SessionTimeout() {
  const [warning, setWarning] = useState<"idle" | "limit" | null>(null);
  const continueSession = useRef<() => void>(null);

  useEffect(() => {
    const controller = new AbortController();
    let deadline = 0;
    let canExtend = false;
    let lastActivitySent = 0;
    let statusTimer: ReturnType<typeof setTimeout>;
    let activityTimer: ReturnType<typeof setTimeout> | undefined;
    let navigating = false;
    let signingOut = false;
    let pending = false;
    let queuedActivity = false;

    function expire() {
      navigating = true;
      const url = new URL("/auth?expired=1", window.location.origin);
      if (/^\/(sales(?:\/|$)|auth\/mfa(?:\/|$))/.test(window.location.pathname))
        url.searchParams.set("next", "/sales");
      window.location.replace(url);
    }

    function schedule(delay: number) {
      clearTimeout(statusTimer);
      statusTimer = setTimeout(() => void sync(), delay);
    }

    async function sync(recordActivity = false) {
      if (controller.signal.aborted || navigating || signingOut) return;
      if (pending) {
        queuedActivity ||= recordActivity;
        return;
      }
      pending = true;
      if (recordActivity) lastActivitySent = Date.now();
      const started = Date.now();
      try {
        const response = await fetch("/api/auth/session", {
          method: recordActivity ? "POST" : "GET",
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8_000),
          ]),
        });
        if (signingOut) return;
        if (response.status === 401) {
          expire();
          return;
        }
        if (!response.ok) throw new Error("Session check failed");
        const status = (await response.json()) as SessionStatus;
        canExtend = status.canExtend;
        deadline = started + status.remainingMs;
        const remaining = deadline - Date.now();
        setWarning(
          remaining <= warningMs ? (canExtend ? "idle" : "limit") : null,
        );
        schedule(
          Math.max(
            250,
            remaining > warningMs ? remaining - warningMs : remaining,
          ),
        );
      } catch {
        if (controller.signal.aborted || signingOut) return;
        const remaining = deadline - Date.now();
        if (deadline && remaining <= 0) {
          expire();
        } else {
          if (deadline && remaining <= warningMs)
            setWarning(canExtend ? "idle" : "limit");
          schedule(deadline ? Math.min(retryMs, remaining) : retryMs);
        }
      } finally {
        pending = false;
        if (queuedActivity) {
          queuedActivity = false;
          void sync(true);
        }
      }
    }

    function activity() {
      clearTimeout(activityTimer);
      const wait = activityIntervalMs - (Date.now() - lastActivitySent);
      if (wait <= 0) void sync(true);
      else activityTimer = setTimeout(() => void sync(true), wait);
    }

    function checkVisible() {
      if (document.visibilityState === "visible") void sync();
    }

    function handleLogout(event: Event) {
      signingOut = (event as CustomEvent<boolean>).detail;
      if (!signingOut) schedule(0);
    }

    continueSession.current = () => {
      clearTimeout(activityTimer);
      void sync(true);
    };
    for (const event of activityEvents)
      window.addEventListener(event, activity, { passive: true });
    window.addEventListener("pageshow", checkVisible);
    window.addEventListener(logoutStateEvent, handleLogout);
    document.addEventListener("visibilitychange", checkVisible);
    void sync();

    return () => {
      controller.abort();
      clearTimeout(activityTimer);
      clearTimeout(statusTimer);
      continueSession.current = null;
      for (const event of activityEvents)
        window.removeEventListener(event, activity);
      window.removeEventListener("pageshow", checkVisible);
      window.removeEventListener(logoutStateEvent, handleLogout);
      document.removeEventListener("visibilitychange", checkVisible);
    };
  }, []);

  if (!warning) return null;
  return (
    <aside className="notice stack session-warning" aria-label="Session expiry">
      <span role="alert">
        Your session will expire in less than two minutes. Save your work now.
      </span>
      {warning === "idle" && (
        <button
          className="secondary"
          type="button"
          onClick={() => continueSession.current?.()}
        >
          Stay signed in
        </button>
      )}
    </aside>
  );
}
