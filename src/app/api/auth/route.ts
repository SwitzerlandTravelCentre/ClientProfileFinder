import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "@/lib/database/server";
import {
  assertOrigin,
  rateLimit,
  verifyCaptcha,
} from "@/lib/security/requests";
import { emailOtpLength } from "@/config/auth";
import { sessionStatus } from "@/lib/auth/session";
const schema = z.object({
  action: z.enum(["send", "verify", "logout", "enroll", "mfa"]),
  email: z.email().max(254).optional(),
  code: z
    .string()
    .regex(/^\d{6,10}$/)
    .optional(),
  captcha: z.string().max(2048).default(""),
  factorId: z.uuid().optional(),
});
export async function POST(req: Request) {
  try {
    assertOrigin(req);
    const p = schema.parse(await req.json());
    const db = await database();
    if (p.action === "send" || p.action === "verify") {
      if (!p.email) throw new Error("Enter your email address.");
      await rateLimit(
        p.email.toLowerCase(),
        p.action,
        p.action === "send" ? 5 : 10,
        900,
      );
    }
    if (p.action === "send") {
      await verifyCaptcha(p.captcha);
      const { error } = await db.auth.signInWithOtp({
        email: p.email!,
        options: { shouldCreateUser: true },
      });
      if (error) throw new Error("We couldn't send your login code.");
      return NextResponse.json({ ok: true });
    }
    if (p.action === "verify") {
      if (!p.code || p.code.length !== emailOtpLength)
        throw new Error(`Enter all ${emailOtpLength} digits from your email.`);
      const { error } = await db.auth.verifyOtp({
        email: p.email!,
        token: p.code,
        type: "email",
      });
      if (error) throw new Error("Your code is invalid or has expired.");
      const {
        data: { user },
      } = await db.auth.getUser();
      let created = false;
      if (user) {
        const { data: staff } = await db
          .from("staff_users")
          .select("id")
          .eq("auth_user_id", user.id)
          .maybeSingle();
        if (!staff) {
          const { data: existing } = await db
            .from("agent_accounts")
            .select("id")
            .maybeSingle();
          const { error: accountError } = await db.rpc("ensure_agent");
          if (accountError)
            throw new Error("Your account could not be created. Please retry.");
          created = !existing;
        }
      }
      return NextResponse.json({ ok: true, created });
    }
    const {
      data: { user },
    } = await db.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    if (p.action === "logout") {
      await db.auth.signOut();
      return NextResponse.json({ ok: true });
    }
    if ((await sessionStatus(db)).remainingMs === 0)
      return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    const { data: allowed } = await db.rpc("can_access_staff");
    if (!allowed)
      return NextResponse.json(
        { error: "Staff access required." },
        { status: 403 },
      );
    await rateLimit(user.id, "mfa", 10, 900);
    if (p.action === "enroll") {
      const { data: factors } = await db.auth.mfa.listFactors();
      for (const factor of factors?.all ?? []) {
        if (factor.status === "unverified")
          await db.auth.mfa.unenroll({ factorId: factor.id });
      }
      const { data, error } = await db.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Switzerland Sales",
      });
      if (error) throw new Error("MFA enrolment failed.");
      return NextResponse.json(data);
    }
    if (!p.code || !/^\d{6}$/.test(p.code) || !p.factorId)
      throw new Error("Enter your authenticator code.");
    const { error } = await db.auth.mfa.challengeAndVerify({
      factorId: p.factorId,
      code: p.code,
    });
    if (error) throw new Error("Authenticator code was not accepted.");
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      {
        error:
          e instanceof z.ZodError
            ? e.issues[0].message
            : e instanceof Error
              ? e.message
              : "Authentication failed.",
      },
      { status: 400 },
    );
  }
}
