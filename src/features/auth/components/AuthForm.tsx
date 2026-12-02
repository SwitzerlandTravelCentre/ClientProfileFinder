"use client";
import { ui } from "@/config/ui";
import Script from "next/script";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/http";
import { track } from "@/lib/analytics";
import { FormStatus } from "@/components/ui/FormStatus";
import { content } from "@/config/content";
import {
  emailOtpLength,
  emailOtpPattern,
  resendCooldownSeconds,
} from "@/config/auth";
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
  const [cooldown, setCooldown] = useState(0);
  const token = useRef("");
  const widget = useRef<string | null>(null);
  const mount = useRef<HTMLDivElement>(null);
  const form = useRef<HTMLFormElement>(null);
  function captcha() {
    if (window.turnstile && mount.current && !widget.current)
      widget.current = window.turnstile.render(mount.current, {
        sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
        size: "flexible",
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
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  function resetCaptcha() {
    if (widget.current) {
      window.turnstile?.reset(widget.current);
      token.current = "";
    }
  }
  async function send() {
    if (busy || cooldown > 0) return;
    setBusy(true);
    setError("");
    try {
      await post("/api/auth", {
        action: "send",
        email,
        captcha: token.current,
      });
      track("otp_started");
      setSent(true);
      setCooldown(resendCooldownSeconds);
      const input = form.current?.elements.namedItem(
        "code",
      ) as HTMLInputElement | null;
      if (input) input.value = "";
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      resetCaptcha();
    }
  }
  const copy = content.auth;
  return (
    <form
      ref={form}
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!sent) {
          await send();
          return;
        }
        if (busy) return;
        setBusy(true);
        setError("");
        try {
          const result = await post("/api/auth", {
            action: "verify",
            email,
            code: new FormData(e.currentTarget).get("code"),
          });
          track("otp_verified");
          if (result.created) track("account_created");
          window.location.href = pending ? "/agent/clients/new?resume=1" : next;
        } catch (e) {
          setError((e as Error).message);
          setBusy(false);
        }
      }}
    >
      <h1>
        {sent ? copy.codeHeading : pending ? copy.saveHeading : copy.heading}
      </h1>
      <p>{sent ? copy.codeIntro : pending ? copy.saveIntro : copy.intro}</p>
      {!sent ? (
        <label>
          {copy.email}
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      ) : (
        <>
          <p className="muted">{email}</p>
          <label>
            {copy.code}
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern={emailOtpPattern}
              minLength={emailOtpLength}
              maxLength={emailOtpLength}
              required
            />
          </label>
        </>
      )}
      {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
          onReady={captcha}
        />
      )}
      <div ref={mount} className="captcha" />
      <FormStatus error={error} />
      <button disabled={busy || (!sent && cooldown > 0)}>
        {busy ? "Please wait…" : sent ? copy.continue : copy.send}
      </button>
      {sent && (
        <div className="actions">
          <button
            type="button"
            className="secondary small"
            disabled={busy || cooldown > 0}
            onClick={send}
          >
            {copy.resend}
            {cooldown > 0 ? ` (${cooldown}s)` : ""}
          </button>
          <button
            type="button"
            className="secondary small"
            disabled={busy}
            onClick={() => {
              setSent(false);
              setError("");
            }}
          >
            {copy.changeEmail}
          </button>
        </div>
      )}
      {!sent && cooldown > 0 && (
        <small>
          {ui.tryAgainIn}
          {cooldown}
          {ui.s}
        </small>
      )}
      {pending && (
        <p className="muted">
          {content.invitation} <Link href="/privacy">{ui.privacy}</Link>
        </p>
      )}
    </form>
  );
}
