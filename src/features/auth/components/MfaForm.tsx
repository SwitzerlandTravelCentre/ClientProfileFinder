"use client";
import { ui } from "@/config/ui";
import Image from "next/image";
import { useState } from "react";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
export function MfaForm({ factor }: { factor?: string }) {
  const [id, setId] = useState(factor ?? "");
  const [qr, setQr] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="card stack">
      <p>{ui.salesAccessRequiresAnAuthenticatorApp}</p>
      {!id && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const d = await post("/api/auth", { action: "enroll" });
              setId(d.id);
              setQr(d.totp.qr_code);
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {ui.setUpAuthenticator}
        </button>
      )}
      {qr && (
        <>
          <p>{ui.scanThisQrCodeWithYourAuthenticator}</p>
          {/* Supabase returns a data URL for this user-specific QR code. */}
          <Image
            unoptimized
            src={qr}
            alt="Authenticator setup QR code"
            width={240}
            height={240}
          />
        </>
      )}
      {id && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await post("/api/auth", {
                action: "mfa",
                factorId: id,
                code: new FormData(e.currentTarget).get("code"),
              });
              window.location.href = "/sales";
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            {ui.authenticatorCode}
            <input
              name="code"
              required
              pattern="[0-9]{6}"
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </label>
          <button disabled={busy}>{ui.verifyMfa}</button>
        </form>
      )}
      <FormStatus error={error} />
    </div>
  );
}
