"use client";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
import { content } from "@/config/content";
import { track } from "@/lib/analytics";
declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string;
      reset: (id: string) => void;
      remove: (id: string) => void;
    };
  }
}
export function AuthForm({
  pending,
  next,
}: {
  pending: boolean;
  next: string;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const token = useRef("");
  const widget = useRef<string | null>(null);
  const mount = useRef<HTMLDivElement>(null);
  function captcha() {
    if (window.turnstile && mount.current && !widget.current)
      widget.current = window.turnstile.render(mount.current, {
        sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
        callback: (t: string) => {
          token.current = t;
        },
        "expired-callback": () => {
          token.current = "";
        },
      });
  }
  useEffect(
    () => () => {
      if (widget.current) window.turnstile?.remove(widget.current);
    },
    [],
  );
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          const f = new FormData(e.currentTarget);
          const result = await post("/api/auth", {
            action: sent ? "verify" : "send",
            email,
            code: sent ? f.get("code") : undefined,
            captcha: token.current,
          });
          track(sent ? "otp_verified" : "otp_started");
          if (result.created) track("account_created");
          if (sent) {
            window.location.href = pending
              ? "/agent/clients/new?resume=1"
              : next;
          } else setSent(true);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
          if (widget.current) {
            window.turnstile?.reset(widget.current);
            token.current = "";
          }
        }
      }}
    >
      <label>
        Travel agent email address
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          maxLength={254}
          value={email}
          readOnly={sent}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      {pending && <p>{content.invitation}</p>}
      {sent ? (
        <>
          <label>
            Six-digit login code
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
            />
          </label>
          <p>Check your email for a login code.</p>
          <button
            type="button"
            className="secondary small"
            onClick={() => setSent(false)}
          >
            Change email / send another code
          </button>
        </>
      ) : (
        <>
          {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (
            <Script
              src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
              onReady={captcha}
            />
          )}
        </>
      )}
      <div ref={mount} />
      <FormStatus error={error} />
      <button disabled={busy}>
        {busy ? "Please wait…" : sent ? "Verify & Continue" : "Send Login Code"}
      </button>
      <p className="muted">
        No password needed. Email verification confirms access to your inbox,
        not travel agency accreditation.
      </p>
    </form>
  );
}
