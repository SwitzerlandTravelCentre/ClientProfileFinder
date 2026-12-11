import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "@/lib/database/server";
import { activeUser } from "@/lib/auth/session";
import { assertOrigin, rateLimit } from "@/lib/security/requests";
import {
  profileSchema,
  editSchema,
  requestSchema,
  accountSchema,
  requestUpdateSchema,
  requestNoteSchema,
} from "@/lib/validation";
import { generateProfileDescription } from "@/features/preference-finder/services/description";
export async function POST(req: Request) {
  try {
    assertOrigin(req);
    const db = await database();
    const user = await activeUser(db);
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
        p = v;
        break;
      }
      case "request_update":
        p = requestUpdateSchema.parse(raw.payload);
        break;
      case "request_note":
        p = requestNoteSchema.parse(raw.payload);
        break;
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
      if (error.code === "PT401")
        return NextResponse.json({ error: "Please sign in." }, { status: 401 });
      const conflict = /Profile changed|Request changed/.test(error.message);
      return NextResponse.json(
        {
          error: conflict
            ? "This record changed. Reload before saving."
            : error.message.includes("Add a short message")
              ? "Add a short message for STC Signature."
              : error.message.includes("Request is closed")
                ? "Please contact STC Signature to make changes."
                : "Your changes could not be saved. Check the information and retry.",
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
