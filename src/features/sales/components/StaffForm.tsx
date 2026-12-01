"use client";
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
      <h2>Administrator: manage staff access</h2>
      <label>
        Existing Supabase authentication user UUID
        <input name="id" required />
      </label>
      <label>
        Role
        <select name="role">
          <option value="sales">Sales</option>
          <option value="admin">Administrator</option>
        </select>
      </label>
      <label>
        <input type="checkbox" name="active" defaultChecked />
        Active access
      </label>
      <FormStatus error={error} />
      <button>Save Staff Access</button>
    </form>
  );
}
