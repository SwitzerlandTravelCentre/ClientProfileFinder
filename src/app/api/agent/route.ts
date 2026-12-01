import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "@/lib/database/server";
import { assertOrigin, rateLimit } from "@/lib/security/requests";
import {
  profileSchema,
  editSchema,
  requestSchema,
  accountSchema,
} from "@/lib/validation";
import { generateProfileDescription } from "@/features/preference-finder/services/description";
export async function POST(req: Request) {
  try {
    assertOrigin(req);
    const db = await database();
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    await rateLimit(user.id, "agent-write", 60, 60);
    const raw = await req.json();
    let p;
    switch (raw.action) {
      case "create": {
        const v = profileSchema.parse(raw.payload);
        p = { ...v, generated: generateProfileDescription(v.answers) };
        break;
      }
      case "update": {
        const v = editSchema.parse(raw.payload);
        p = { ...v, generated: generateProfileDescription(v.answers) };
        break;
      }
      case "request": {
        const v = requestSchema.parse(raw.payload);
        p = { ...v, generated: generateProfileDescription(v.answers) };
        break;
      }
      case "account":
        p = accountSchema.parse(raw.payload);
        break;
      default:
        throw new Error("Unknown action.");
    }
    const { data, error } = await db.rpc("agent_command", {
      action: raw.action,
      p,
    });
    if (error) {
      const conflict = error.message.includes("Profile changed");
      return NextResponse.json(
        {
          error: conflict
            ? "This profile changed in another session. Reload before saving."
            : "Your changes could not be saved. Check the information and your access, then retry.",
        },
        { status: conflict ? 409 : 400 },
      );
    }
    return NextResponse.json({ id: data });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof z.ZodError
            ? e.issues[0].message
            : e instanceof Error
              ? e.message
              : "Unable to save.",
      },
      { status: 400 },
    );
  }
}
