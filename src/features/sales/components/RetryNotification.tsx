"use client";
import { ui } from "@/config/ui";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/lib/http";
export function RetryNotification({ id }: { id: string }) {
  const [error, setError] = useState("");
  const router = useRouter();
  return (
    <>
      <button
        className="secondary small"
        onClick={async () => {
          try {
            await post("/api/sales", { action: "retry", payload: { id } });
            router.refresh();
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      >
        {ui.retryDelivery}
      </button>
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </>
  );
}
