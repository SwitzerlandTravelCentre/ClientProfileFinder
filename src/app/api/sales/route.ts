import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "@/lib/database/server";
import { activeUser } from "@/lib/auth/session";
import { assertOrigin, rateLimit } from "@/lib/security/requests";
const schema = z
  .object({
    action: z.enum(["opportunity", "request", "retry", "staff", "review"]),
    payload: z.object({
      id: z.uuid(),
      version: z.number().int().min(0).optional(),
      revision: z.number().int().min(0).optional(),
      status: z.string().max(40).optional(),
      owner: z.union([z.uuid(), z.literal("")]).optional(),
      note: z.string().max(3000).optional(),
      role: z.enum(["sales", "admin"]).optional(),
      active: z.boolean().optional(),
    }),
  })
  .refine(
    ({ action, payload }) =>
      (action !== "opportunity" && action !== "request") ||
      payload.revision !== undefined,
    { path: ["payload", "revision"], message: "Reload before saving." },
  );
export async function POST(req: Request) {
  try {
    assertOrigin(req);
    const db = await database();
    const user = await activeUser(db);
    if (!user)
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const { data: allowed } = await db.rpc("is_staff");
    if (!allowed)
      return NextResponse.json(
        { error: "Active staff access and MFA required." },
        { status: 403 },
      );
    await rateLimit(user.id, "sales-write", 60, 60);
    const p = schema.parse(await req.json());
    const { data, error } = await db.rpc("sales_command", {
      action: p.action,
      p: p.payload,
    });
    if (error?.code === "PT409")
      return NextResponse.json(
        { error: "This record changed. Reload before saving." },
        { status: 409 },
      );
    if (error)
      throw new Error(
        "Update failed. Check your permissions and the selected record.",
      );
    return NextResponse.json({ id: data });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof z.ZodError
            ? e.issues[0].message
            : e instanceof Error
              ? e.message
              : "Update failed.",
      },
      { status: 400 },
    );
  }
}
