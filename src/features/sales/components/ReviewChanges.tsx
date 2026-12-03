"use client";
import { ui } from "@/config/ui";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/http";
import { content } from "@/config/content";
import { FormStatus } from "@/components/ui/FormStatus";
export function ReviewChanges({
  id,
  version,
}: {
  id: string;
  version: number;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  return (
    <div className="stack">
      <p className="badge">{ui.updatedAwaitingReview}</p>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await post("/api/sales", {
              action: "review",
              payload: { id, version },
            });
            router.refresh();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {content.reviewed}
      </button>
      <FormStatus error={error} />
    </div>
  );
}
