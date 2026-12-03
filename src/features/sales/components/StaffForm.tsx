"use client";
import { ui } from "@/config/ui";
import { useState } from "react";
import { post } from "@/lib/http";
import { FormStatus } from "@/components/ui/FormStatus";
import { useRouter } from "next/navigation";
export function StaffForm() {
  const [error, setError] = useState("");
  const router = useRouter();
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        try {
          await post("/api/sales", {
            action: "staff",
            payload: {
              id: f.get("id"),
              role: f.get("role"),
              active: f.has("active"),
            },
          });
          router.refresh();
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      <h2>{ui.administratorManageStaffAccess}</h2>
      <label>
        {ui.existingSupabaseAuthenticationUserUuid}
        <input name="id" required />
      </label>
      <label>
        {ui.role}
        <select name="role">
          <option value="sales">{ui.sales}</option>
          <option value="admin">{ui.administrator}</option>
        </select>
      </label>
      <label>
        <input type="checkbox" name="active" defaultChecked />
        {ui.activeAccess}
      </label>
      <FormStatus error={error} />
      <button>{ui.saveStaffAccess}</button>
    </form>
  );
}
