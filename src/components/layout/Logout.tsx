"use client";
import { post } from "@/lib/http";
export function Logout() {
  return (
    <button
      className="secondary small"
      onClick={async () => {
        await post("/api/auth", { action: "logout" });
        window.location.href = "/";
      }}
    >
      Log out
    </button>
  );
}
