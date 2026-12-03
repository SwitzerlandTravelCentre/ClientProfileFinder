import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
let db: PGlite;
let profile: string;
let request: string;
let legacySnapshot: unknown;
let version = 0;
const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222",
  staff = "33333333-3333-4333-8333-333333333333";
async function as(id: string, aal = "aal1") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)", [
    JSON.stringify({ sub: id, aal }),
  ]);
  await db.exec("set role authenticated");
}
async function cmd(action: string, p: object) {
  return (
    await db.query<{ id: string }>(
      "select public.agent_command($1,$2::jsonb) id",
      [action, JSON.stringify(p)],
    )
  ).rows[0].id;
}
async function row() {
  return (
    await db.query<Record<string, unknown>>(
      "select request_number,original_submission,travel_timing_type,travel_timing_details,traveller_count_category,changes_pending_review,agent_update_version,status,submitted_profile_snapshot from public.requests where id=$1",
      [request],
    )
  ).rows[0];
}
const payload = () => ({
  key: crypto.randomUUID(),
  requestId: request,
  version,
  timing: "summer",
  details: { year: "2027" },
  count: "3-4",
});
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$;
 grant usage on schema public,auth to authenticated,anon,service_role;grant execute on all functions in schema auth to authenticated,anon,service_role;`);
  await db.exec(
    readFileSync("supabase/migrations/202612010001_core.sql", "utf8"),
  );
  for (const id of [a, b, staff])
    await db.query("insert into auth.users values($1,$2,now())", [
      id,
      id === staff ? "clemens.bartlome@stc.ch" : id + "@example.test",
    ]);
  await db.query(
    "insert into public.staff_users(auth_user_id,role) values($1,'sales')",
    [staff],
  );
  await as(a);
  profile = await cmd("create", {
    key: crypto.randomUUID(),
    answers: { hotel_style: { value: 72, answered: false } },
    generated: "Old description",
    source: "save_client_profile",
    disclosure: true,
  });
  request = await cmd("request", {
    key: crypto.randomUUID(),
    profileId: profile,
    type: "journey",
    method: "saved",
    timing: "spring",
    details: {},
    count: "2",
    contact: "email",
    phone: "",
    message: "Original message",
  });
  legacySnapshot = (
    await db.query(
      "select submitted_profile_snapshot from public.requests where id=$1",
      [request],
    )
  ).rows[0];
  await db.exec("reset role");
  await db.exec(
    readFileSync("supabase/migrations/202612020001_client_flow.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202612020002_review_fixes.sql", "utf8"),
  );
  await db.exec(
    readFileSync("supabase/migrations/202612020003_staff_allowlist.sql", "utf8"),
  );
  await as(a);
}, 60000);
afterAll(async () => {
  await db.close();
});
describe("Additive migration and secure request changes", () => {
  it("backfills immutable random references while preserving old snapshots and unknown positions", async () => {
    const r = await row();
    expect(r.request_number).toMatch(/^SIG-[2-9A-H]{10}$/);
    expect(
      (
        await db.query(
          "select submitted_profile_snapshot from public.requests where id=$1",
          [request],
        )
      ).rows[0],
    ).toEqual(legacySnapshot);
    const p = (
      await db.query<{ slider_answers: Record<string, unknown> }>(
        "select slider_answers from public.client_profiles where id=$1",
        [profile],
      )
    ).rows[0];
    expect(p.slider_answers.hotel_style).toEqual({
      value: 72,
      isUnknown: true,
    });
    expect(r.original_submission).toMatchObject({
      timing: "spring",
      count: "2",
      message: "Original message",
      contactDetailsKnown: false,
    });
  });
  it("saves an opportunity with activity but no immediate notifications or formal request", async () => {
    const p = await cmd("create", {
      key: crypto.randomUUID(),
      answers: { hotel_style: { value: 50, isUnknown: false } },
      generated: "Balanced",
      source: "save_client_profile",
      disclosure: true,
    });
    expect(
      (
        await db.query(
          "select id from public.requests where client_profile_id=$1",
          [p],
        )
      ).rows,
    ).toHaveLength(0);
    await as(staff, "aal2");
    const d = (
      await db.query<{ d: { opportunities: { client_profile_id: string }[] } }>(
        "select public.sales_data() d",
      )
    ).rows[0].d;
    expect(d.opportunities.some((o) => o.client_profile_id === p)).toBe(true);
    await db.exec("reset role");
    expect(
      (
        await db.query(
          "select id from public.notification_events where related_client_profile_id=$1",
          [p],
        )
      ).rows,
    ).toHaveLength(0);
    await as(a);
  });
  it("atomically renames the existing client, snapshots account contact data, and deduplicates submission", async () => {
    await cmd("account", {
      name: "Agent One",
      agency_name: "Agency",
      phone: "+41 44 123 4567",
      preferred_contact_method: "call",
      status_update_emails_enabled: false,
    });
    const count = (await db.query("select id from public.client_profiles")).rows
      .length;
    const p = {
      key: crypto.randomUUID(),
      profileId: profile,
      clientName: "Smith Family",
      type: "journey",
      timing: "month",
      details: { month: "2027-09" },
      count: "2",
      message: "Rail trip",
      contact: "call",
      phone: "",
    };
    const id = await cmd("request", p);
    expect(
      await cmd("request", { ...p, clientName: "Retry must not rename" }),
    ).toBe(id);
    expect(
      (await db.query("select id from public.client_profiles")).rows,
    ).toHaveLength(count);
    const s = (
      await db.query<{
        original_submission: Record<string, unknown>;
        request_number: string;
      }>(
        "select original_submission,request_number from public.requests where id=$1",
        [id],
      )
    ).rows[0];
    expect(s.original_submission).toMatchObject({
      agentName: "Agent One",
      agency: "Agency",
      phone: "+41 44 123 4567",
      clientName: "Smith Family",
    });
    expect(s.request_number).not.toBe((await row()).request_number);
    await cmd("account", {
      name: "New Name",
      agency_name: "New Agency",
      phone: "",
      preferred_contact_method: "email",
      status_update_emails_enabled: false,
    });
    expect(
      (
        await db.query<{ original_submission: unknown }>(
          "select original_submission from public.requests where id=$1",
          [id],
        )
      ).rows[0].original_submission,
    ).toEqual(s.original_submission);
    await expect(
      cmd("request", {
        ...p,
        key: crypto.randomUUID(),
        clientName: "Must roll back",
        contact: "call",
        phone: "",
      }),
    ).rejects.toThrow();
    expect(
      (
        await db.query<{ display_name: string }>(
          "select display_name from public.client_profiles where id=$1",
          [profile],
        )
      ).rows[0].display_name,
    ).toBe("Smith Family");
  });
  it("requires a message for an otherwise empty unknown client", async () => {
    await expect(
      cmd("request", {
        key: crypto.randomUUID(),
        profileId: profile,
        clientName: "Smith Family",
        type: "journey",
        timing: "unsure",
        details: {},
        count: "unsure",
        contact: "email",
        phone: "",
        message: "",
      }),
    ).rejects.toThrow("Add a short message");
  });
  it("no-op saves create no history and no review flag", async () => {
    await cmd("request_update", {
      ...payload(),
      timing: "spring",
      details: {},
      count: "2",
    });
    expect(
      (await db.query("select id from public.request_updates")).rows,
    ).toHaveLength(0);
    expect((await row()).changes_pending_review).toBe(false);
  });
  it("changes dates and group size once with immutable before/after history and one outbox event", async () => {
    const p = payload();
    await cmd("request_update", p);
    await cmd("request_update", p);
    version++;
    const r = await row();
    expect(r).toMatchObject({
      travel_timing_type: "summer",
      traveller_count_category: "3-4",
      changes_pending_review: true,
      status: "new",
      agent_update_version: 1,
    });
    const u = (
      await db.query<{ changes: unknown; id: string }>(
        "select * from public.request_updates where request_id=$1",
        [request],
      )
    ).rows;
    expect(u).toHaveLength(1);
    expect(u[0].changes).toMatchObject({
      timing: {
        before: { type: "spring" },
        after: { type: "summer", details: { year: "2027" } },
      },
      travellers: { before: "2", after: "3-4" },
    });
    expect(r.original_submission).toMatchObject({
      timing: "spring",
      count: "2",
    });
    await db.exec("reset role");
    expect(
      (
        await db.query(
          "select id from public.notification_events where request_update_id=$1",
          [u[0].id],
        )
      ).rows,
    ).toHaveLength(1);
    await as(a);
  });
  it("rejects forged ownership, stale edits and invalid values without partial writes", async () => {
    await as(b);
    await expect(cmd("request_update", payload())).rejects.toThrow(
      "Request not found",
    );
    await expect(
      cmd("request_note", { ...payload(), note: "Foreign note" }),
    ).rejects.toThrow("Request not found");
    expect(
      (await db.query("select * from public.request_updates")).rows,
    ).toHaveLength(0);
    await as(a);
    await expect(
      cmd("request_update", { ...payload(), version: 0, count: "5+" }),
    ).rejects.toThrow("Request changed");
    await expect(
      cmd("request_update", {
        ...payload(),
        timing: "dates",
        details: { start: "2027-02-30", end: "2027-03-02" },
      }),
    ).rejects.toThrow();
    expect((await row()).agent_update_version).toBe(version);
  });
  it("only MFA-authorised Sales can review the version inspected, without changing planning status", async () => {
    await expect(
      db.query("select public.sales_command('review',$1)", [
        JSON.stringify({ id: request, version }),
      ]),
    ).rejects.toThrow("Staff MFA");
    await as(staff);
    await expect(
      db.query("select public.sales_command('review',$1)", [
        JSON.stringify({ id: request, version }),
      ]),
    ).rejects.toThrow("Staff MFA");
    await as(staff, "aal2");
    await expect(
      db.query("select public.sales_command('review',$1)", [
        JSON.stringify({ id: request, version: 0 }),
      ]),
    ).rejects.toThrow("New updates arrived");
    await db.query("select public.sales_command('review',$1)", [
      JSON.stringify({ id: request, version }),
    ]);
    const d = (
      await db.query<{
        d: { requests: Record<string, unknown>[]; request_updates: unknown[] };
      }>("select public.sales_data() d")
    ).rows[0].d;
    expect(d.requests.find((r) => r.id === request)).toMatchObject({
      changes_pending_review: false,
      status: "new",
    });
    expect(d.request_updates).toHaveLength(1);
    await as(a);
  });
  it("notes are append-only, attributed to the current agent and flag review again", async () => {
    const p = {
      ...payload(),
      note: "Client would like to bring their dog.",
      agent_id: b,
    };
    await cmd("request_note", p);
    await cmd("request_note", p);
    version++;
    expect((await row()).changes_pending_review).toBe(true);
    const notes = (
      await db.query<{ actor_user_id: string; note: string }>(
        "select * from public.request_updates where update_type='note_added'",
      )
    ).rows;
    expect(notes).toHaveLength(1);
    expect(notes[0].actor_user_id).toBe(a);
    await expect(
      db.exec("update public.request_updates set note='Changed'"),
    ).rejects.toThrow();
    await expect(
      db.exec("delete from public.request_updates"),
    ).rejects.toThrow();
    await db.exec("reset role");
    await expect(
      db.exec("update public.request_updates set note='Changed'"),
    ).rejects.toThrow("append-only");
    await expect(
      db.query(
        "update public.requests set request_number='SIG-AAAAAAAAAA' where id=$1",
        [request],
      ),
    ).rejects.toThrow("immutable");
    await expect(
      db.query("update public.requests set message='Changed' where id=$1", [
        request,
      ]),
    ).rejects.toThrow("immutable");
    await as(a);
  });
  it("confirmed and closed requests reject ordinary changes and notes", async () => {
    for (const [revision, status] of [
      "confirmed",
      "closed_without_booking",
    ].entries()) {
      await as(staff, "aal2");
      await db.query("select public.sales_command('request',$1)", [
        JSON.stringify({
          id: request,
          status,
          revision,
          owner: "",
          note: "Private Sales note",
        }),
      ]);
      await as(a);
      await expect(cmd("request_update", payload())).rejects.toThrow(
        "Request is closed",
      );
      await expect(
        cmd("request_note", { ...payload(), note: "New information" }),
      ).rejects.toThrow("Request is closed");
    }
    expect(
      (
        await db.query<{ note: string }>("select note from public.activities")
      ).rows.some((x) => x.note === "Private Sales note"),
    ).toBe(false);
  });
});
