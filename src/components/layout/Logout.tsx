"use client";
import { ui } from "@/config/ui";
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
      {ui.logOut}
    </button>
  );
}
