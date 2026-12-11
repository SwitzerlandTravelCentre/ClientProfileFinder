"use client";
import { ui } from "@/config/ui";
import { post } from "@/lib/http";
import { logoutStateEvent } from "@/config/auth";
export function Logout() {
  return (
    <button
      className="secondary"
      onClick={async () => {
        window.dispatchEvent(
          new CustomEvent(logoutStateEvent, { detail: true }),
        );
        try {
          await post("/api/auth", { action: "logout" });
          window.location.href = "/";
        } catch (error) {
          window.dispatchEvent(
            new CustomEvent(logoutStateEvent, { detail: false }),
          );
          throw error;
        }
      }}
    >
      {ui.logOut}
    </button>
  );
}
