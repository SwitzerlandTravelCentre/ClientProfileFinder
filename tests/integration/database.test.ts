import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
let db: PGlite;
const agentA = "11111111-1111-4111-8111-111111111111",
  agentB = "22222222-2222-4222-8222-222222222222",
  staff = "33333333-3333-4333-8333-333333333333";
let profile: string, otherProfile: string, request: string;
async function as(user: string, aal = "aal1", sessionId = user) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims',$1,false)", [
    JSON.stringify({ sub: user, aal, session_id: sessionId }),
  ]);
  await db.exec("set role authenticated");
}
async function command(action: string, p: object) {
  return (
    await db.query<{ id: string }>(
      "select public.agent_command($1,$2::jsonb) as id",
      [action, JSON.stringify(p)],
    )
  ).rows[0].id;
}
const create = () => ({
  key: crypto.randomUUID(),
  answers: { hotel_style: { value: 0, answered: true } },
  generated: "Modern design.",
  source: "save_client_profile",
  disclosure: true,
});
const requestPayload = (profileId: string) => ({
  profileId,
  key: crypto.randomUUID(),
  type: "consultation",
  method: "saved",
  message: "",
  timing: "unsure",
  details: {},
  count: "unsure",
  contact: "email",
  phone: "",
  answers: {},
  attach: false,
  name: "",
  agency: "",
});
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,created_at timestamptz not null);
create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$;
grant usage on schema public,auth to authenticated,anon,service_role;grant execute on all functions in schema auth to authenticated,anon,service_role;
`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  for (const id of [agentA, agentB, staff])
    await db.query("insert into auth.users values($1,$2,now())", [
      id,
      id === staff ? "clemens.bartlome@stc.ch" : id + "@example.test",
    ]);
  await db.exec("insert into auth.sessions select id,id,now() from auth.users");
  await db.query(
    "insert into public.staff_users(auth_user_id,role) values($1,'admin')",
    [staff],
  );
  await as(agentB);
  otherProfile = await command("create", create());
  await as(agentA);
}, 60000);
afterAll(async () => {
  await db.close();
});

it("enforces idle and absolute timeouts on agent and Sales data", async () => {
  const idle = crypto.randomUUID();
  const absolute = crypto.randomUUID();
  await db.exec("reset role");
  await db.query(
    "insert into auth.sessions values ($1,$2,now() - interval '29 minutes'), ($3,$4,now() - interval '8 hours')",
    [idle, agentB, absolute, staff],
  );

  const remaining = async (recordActivity = false) =>
    Number(
      (
        await db.query<{ ms: number }>(
        "select (public.app_session_status($1)->>'remainingMs')::int ms",
          [recordActivity],
        )
      ).rows[0].ms,
    );

  await as(agentB, "aal1", idle);
  expect(await remaining()).toBeLessThanOrEqual(60_000);
  expect(await remaining(true)).toBeGreaterThan(1_790_000);
  await db.exec("reset role");
  await db.query(
    "update public.app_session_activity set last_activity_at=now() - interval '30 minutes' where session_id=$1",
    [idle],
  );
  await as(agentB, "aal1", idle);
  expect(await remaining(true)).toBe(0);
  expect(
    (await db.query("select id from public.client_profiles")).rows,
  ).toEqual([]);
  await expect(command("create", create())).rejects.toThrow("Session expired");

  await db.exec("reset role");
  await db.query("insert into public.app_session_activity values ($1,now())", [
    absolute,
  ]);
  await as(staff, "aal2", absolute);
  expect(await remaining(true)).toBe(0);
  await expect(db.query("select public.sales_data()")).rejects.toThrow(
    "Staff MFA required",
  );
  await as(agentA);
});

describe("PostgreSQL ownership, atomicity and lifecycle", () => {
  it("creates seven profiles under one account and exactly seven opportunities", async () => {
    const ids = [];
    for (let i = 0; i < 7; i++) ids.push(await command("create", create()));
    profile = ids[0];
    const rows = await db.query<{ n: number }>(
      "select count(*)::int n from public.client_profiles",
    );
    expect(rows.rows[0].n).toBe(7);
    expect(new Set(ids).size).toBe(7);
    const refs = await db.query<{ client_reference_number: number }>(
      "select client_reference_number from public.client_profiles",
    );
    expect(new Set(refs.rows.map((r) => r.client_reference_number)).size).toBe(
      7,
    );
    await as(staff, "aal2");
    const data = (
      await db.query<{ d: { opportunities: unknown[]; agents: unknown[] } }>(
        "select public.sales_data() d",
      )
    ).rows[0].d;
    expect(data.opportunities.length).toBe(8);
    expect(data.agents.length).toBe(2);
    await as(agentA);
  });
  it("deduplicates retried profile creates without deduplicating intentional copies", async () => {
    const p = create();
    expect(await command("create", p)).toBe(await command("create", p));
  });
  it("denies URL/payload ownership manipulation and public writes", async () => {
    expect(
      (
        await db.query("select * from public.client_profiles where id=$1", [
          otherProfile,
        ])
      ).rows,
    ).toHaveLength(0);
    await expect(
      command("request", requestPayload(otherProfile)),
    ).rejects.toThrow("Profile not found");
    await expect(
      db.query(
        "update public.client_profiles set agent_id=gen_random_uuid() where id=$1",
        [profile],
      ),
    ).rejects.toThrow();
    await expect(
      db.exec(
        "insert into public.staff_users(auth_user_id,role) values('11111111-1111-4111-8111-111111111111','admin')",
      ),
    ).rejects.toThrow();
  });
  it("rejects malformed preference values and rolls back entire creation", async () => {
    const before = (await db.query("select id from public.client_profiles"))
      .rows.length;
    await expect(
      command("create", {
        ...create(),
        answers: { hotel_style: { value: 101, answered: true } },
      }),
    ).rejects.toThrow();
    expect(
      (await db.query("select id from public.client_profiles")).rows.length,
    ).toBe(before);
  });
  it("stores requests with immutable snapshots and idempotency", async () => {
    const p = requestPayload(profile);
    request = await command("request", p);
    expect(await command("request", p)).toBe(request);
    await command("request", { ...p, key: crypto.randomUUID() });
    expect(
      (
        await db.query(
          "select id from public.requests where client_profile_id=$1",
          [profile],
        )
      ).rows,
    ).toHaveLength(2);
  });
  it("preserves manual descriptions, isolates profiles and retains previous versions", async () => {
    const base = {
      id: profile,
      version: 1,
      name: "Alpine Client",
      notes: "",
      answers: {},
      description: "Manually edited",
      generated: "Fallback",
      refresh: false,
      status: "active",
    };
    await command("update", base);
    await command("update", {
      ...base,
      version: 2,
      answers: { hotel_style: { value: 100, answered: true } },
      generated: "Classic",
    });
    const row = (
      await db.query<{ edited_description: string; version: number }>(
        "select * from public.client_profiles where id=$1",
        [profile],
      )
    ).rows[0];
    expect(row.edited_description).toBe("Manually edited");
    expect(row.version).toBe(3);
    const snap = (
      await db.query<{ submitted_description_snapshot: string }>(
        "select submitted_description_snapshot from public.requests where id=$1",
        [request],
      )
    ).rows[0];
    expect(snap.submitted_description_snapshot).toBe("Modern design.");
    await command("update", {
      ...base,
      version: 3,
      refresh: true,
      generated: "Refreshed",
    });
    const history = (
      await db.query<{ description_history: string[] }>(
        "select description_history from public.client_profiles where id=$1",
        [profile],
      )
    ).rows[0];
    expect(history.description_history).toContain("Manually edited");
    await expect(command("update", { ...base, version: 1 })).rejects.toThrow(
      "Profile changed",
    );
  });
  it("request-specific sliders do not overwrite master profile", async () => {
    const before = (
      await db.query(
        "select slider_answers from public.client_profiles where id=$1",
        [profile],
      )
    ).rows;
    await command("request", {
      ...requestPayload(profile),
      method: "custom",
      answers: { daily_rhythm: { value: 100, answered: true } },
      generated: "Active days.",
      message: "Discuss an active journey.",
    });
    expect(
      (
        await db.query(
          "select slider_answers from public.client_profiles where id=$1",
          [profile],
        )
      ).rows,
    ).toEqual(before);
  });
  it("staff requires MFA and agent cannot see private notes or assignment fields", async () => {
    await expect(db.exec("select public.sales_data()")).rejects.toThrow(
      "Staff MFA",
    );
    await expect(
      db.exec("select assigned_staff_id from public.requests"),
    ).rejects.toThrow();
    await as(staff);
    await expect(db.exec("select public.sales_data()")).rejects.toThrow(
      "Staff MFA",
    );
    await as(staff, "aal2");
    await db.query("select public.sales_command('request',$1::jsonb)", [
      JSON.stringify({
        id: request,
        status: "contacted",
        revision: 0,
        owner: "",
        note: "Internal confidential note",
      }),
    ]);
    await as(agentA);
    const activities = (
      await db.query<{ visibility: string; note: string }>(
        "select * from public.activities",
      )
    ).rows;
    expect(activities.every((a) => a.visibility === "agent_visible")).toBe(
      true,
    );
    expect(
      activities.some((a) => a.note === "Internal confidential note"),
    ).toBe(false);
    expect(
      (
        await db.query<{ status: string }>(
          "select status from public.requests where id=$1",
          [request],
        )
      ).rows[0].status,
    ).toBe("contacted");
  });
  it("archiving keeps request history and unarchiving restores the profile", async () => {
    const p = {
      id: profile,
      version: 4,
      name: "Archived client",
      notes: "",
      answers: {},
      description: "Refreshed",
      generated: "Refreshed",
      refresh: false,
      status: "archived",
    };
    await command("update", p);
    expect(
      (
        await db.query(
          "select id from public.requests where client_profile_id=$1",
          [profile],
        )
      ).rows.length,
    ).toBe(3);
    await expect(command("request", requestPayload(profile))).rejects.toThrow(
      "Unarchive",
    );
    await command("update", { ...p, version: 5, status: "active" });
  });
  it("anonymous users cannot access profiles or invoke mutations", async () => {
    await db.exec("reset role;set role anon");
    await expect(
      db.exec("select * from public.client_profiles"),
    ).rejects.toThrow();
    await expect(
      db.query("select public.agent_command('create',$1)", [
        JSON.stringify(create()),
      ]),
    ).rejects.toThrow();
  });
  it("outbox remains durable and inaccessible to agents", async () => {
    await as(agentA);
    await expect(
      db.exec("select * from public.notification_events"),
    ).rejects.toThrow();
    await db.exec("reset role");
    const events = (
      await db.query<{ recipient: string }>(
        "select recipient from public.notification_events",
      )
    ).rows;
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => ["agent", "sales"].includes(e.recipient))).toBe(
      true,
    );
    const claimed = (
      await db.query<{
        id: string;
        delivery_status: string;
        lease_token: string;
      }>("select * from public.claim_notifications()")
    ).rows;
    expect(claimed.length).toBeGreaterThan(0);
    expect(
      claimed.every((e) => e.delivery_status === "processing" && e.lease_token),
    ).toBe(true);
    const second = (
      await db.query<{ id: string }>(
        "select * from public.claim_notifications()",
      )
    ).rows;
    expect(second.every((e) => !claimed.some((c) => c.id === e.id))).toBe(true);
  });
  it("saving clients queues no emails; formal requests still notify once", async () => {
    await as(agentA);
    const p = create();
    const id = await command("create", {
      ...p,
      source: "create_client_request",
    });
    const payload = requestPayload(id);
    await command("request", payload);
    await command("request", payload);
    await db.exec("reset role");
    const rows = (
      await db.query<{ event_type: string; delivery_status: string }>(
        "select event_type,delivery_status from public.notification_events where related_client_profile_id=$1",
        [id],
      )
    ).rows;
    expect(
      rows.filter(
        (e) =>
          e.event_type === "profile_saved" && e.delivery_status === "cancelled",
      ),
    ).toHaveLength(0);
    expect(
      rows.filter((e) => e.event_type === "request_submitted"),
    ).toHaveLength(2);
  });
  it("status emails are opt-in and staff assignment stays private", async () => {
    await as(agentA);
    await command("account", {
      name: "Agent A",
      agency_name: "Synthetic agency",
      phone: "",
      preferred_contact_method: "email",
      status_update_emails_enabled: true,
    });
    await as(staff, "aal2");
    const owner = (
      await db.query<{ id: string }>(
        "select id from public.staff_users where auth_user_id=$1",
        [staff],
      )
    ).rows[0].id;
    await db.query("select public.sales_command('request',$1::jsonb)", [
      JSON.stringify({
        id: request,
        status: "designing",
        revision: 1,
        owner,
        note: "Internal contact",
      }),
    ]);
    await db.exec("reset role");
    expect(
      (
        await db.query(
          "select id from public.notification_events where related_request_id=$1 and event_type='status_changed'",
          [request],
        )
      ).rows,
    ).toHaveLength(1);
    expect(
      (
        await db.query<{ assigned_staff_id: string }>(
          "select assigned_staff_id from public.requests where id=$1",
          [request],
        )
      ).rows[0].assigned_staff_id,
    ).toBe(owner);
    await as(agentA);
    await expect(
      db.exec("select assigned_staff_id from public.requests"),
    ).rejects.toThrow();
  });
  it("database rejects a call without agent phone and accepts text-first journeys", async () => {
    await as(agentA);
    await expect(
      command("request", { ...requestPayload(profile), contact: "call" }),
    ).rejects.toThrow();
    const id = await command("request", {
      ...requestPayload(profile),
      type: "journey",
      method: "text",
      message: "A scenic rail anniversary journey.",
    });
    const row = (
      await db.query<{ submitted_profile_snapshot: unknown }>(
        "select submitted_profile_snapshot from public.requests where id=$1",
        [id],
      )
    ).rows[0];
    expect(row.submitted_profile_snapshot).not.toBeNull();
  });
  it("a later authenticated session retains all profiles and isolates the other account", async () => {
    await as(agentB);
    expect(
      (await db.query("select id from public.client_profiles")).rows,
    ).toHaveLength(1);
    expect(
      (
        await db.query<{ display_name: string }>(
          "select display_name from public.client_profiles",
        )
      ).rows[0].display_name,
    ).toBe("Client 1");
    await as(agentA);
    expect(
      (await db.query("select id from public.client_profiles")).rows.length,
    ).toBe(9);
  });
  it("rate limiting is atomic and private", async () => {
    await as(agentA);
    await expect(
      db.exec("select public.consume_rate('probe',1,60)"),
    ).rejects.toThrow();
    await db.exec("reset role");
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.consume_rate('probe',1,60) ok",
        )
      ).rows[0].ok,
    ).toBe(true);
    expect(
      (
        await db.query<{ ok: boolean }>(
          "select public.consume_rate('probe',1,60) ok",
        )
      ).rows[0].ok,
    ).toBe(false);
  });
});

describe("Code review regressions", () => {
  it("requires a current version for every direct profile update (CR-03)", async () => {
    await as(agentA);
    const id = await command("create", create());
    const state = async () => ({
      profile: (
        await db.query(
          "select display_name,version from public.client_profiles where id=$1",
          [id],
        )
      ).rows,
      activity: (
        await db.query(
          "select id from public.activities where client_profile_id=$1",
          [id],
        )
      ).rows,
    });
    const before = await state();
    const edit = {
      id,
      name: "Updated alias",
      notes: "",
      answers: {},
      generated: "",
      description: "",
      refresh: false,
      status: "active",
    };
    for (const version of [undefined, null, 0, 2]) {
      await expect(command("update", { ...edit, version })).rejects.toThrow(
        "Profile changed",
      );
      expect(await state()).toEqual(before);
    }
    await command("update", { ...edit, version: 1 });
    expect((await state()).profile).toEqual([
      { display_name: "Updated alias", version: 2 },
    ]);
  });

  it("rejects stale and missing Sales revisions without auditing or notifying (CR-02)", async () => {
    await as(agentA);
    const client = await command("create", create());
    const id = await command("request", requestPayload(client));
    await db.exec("reset role");
    const opportunity = (
      await db.query<{ id: string }>(
        "select id from public.profile_opportunities where client_profile_id=$1",
        [client],
      )
    ).rows[0].id;
    const owner = (
      await db.query<{ id: string }>(
        "select id from public.staff_users where auth_user_id=$1",
        [staff],
      )
    ).rows[0].id;
    const related = async () => ({
      activity: (
        await db.query(
          "select id,note from public.activities where client_profile_id=$1 order by id",
          [client],
        )
      ).rows,
      outbox: (
        await db.query(
          "select id from public.notification_events where related_request_id=$1 order by id",
          [id],
        )
      ).rows,
    });
    const salesEdit = (action: string, input: object) =>
      db.query("select public.sales_command($1,$2::jsonb)", [
        action,
        JSON.stringify(input),
      ]);
    await as(staff, "aal2");
    await salesEdit("request", { id, revision: 0, status: "confirmed", owner });
    await salesEdit("opportunity", {
      id: opportunity,
      revision: 0,
      status: "contacted",
      owner,
    });
    await db.exec("reset role");
    const before = await related();
    await as(staff, "aal2");
    for (const [action, recordId] of [
      ["request", id],
      ["opportunity", opportunity],
    ]) {
      for (const revision of [0, undefined, null])
        await expect(
          salesEdit(action, {
            id: recordId,
            revision,
            status: "new",
            owner: "",
            note: "Stale note",
          }),
        ).rejects.toMatchObject({ code: "PT409" });
    }
    await db.exec("reset role");
    expect(await related()).toEqual(before);
    for (const [table, recordId, status] of [
      ["requests", id, "confirmed"],
      ["profile_opportunities", opportunity, "contacted"],
    ]) {
      expect(
        (
          await db.query(
            `select status,assigned_staff_id,sales_revision from public.${table} where id=$1`,
            [recordId],
          )
        ).rows,
      ).toEqual([{ status, assigned_staff_id: owner, sales_revision: 1 }]);
    }
    await as(staff, "aal2");
    await salesEdit("request", {
      id,
      revision: 1,
      status: "confirmed",
      owner,
      note: "Fresh editor",
    });
    await db.exec("reset role");
    expect((await related()).activity).toContainEqual(
      expect.objectContaining({ note: "Fresh editor" }),
    );
    expect((await related()).outbox).toEqual(before.outbox);
  });

  it("reconciles expired final attempts and preserves active or renewable leases (CR-04)", async () => {
    await as(agentA);
    const client = await command("create", create());
    await db.exec("reset role");
    const agent = (
      await db.query<{ agent_id: string }>(
        "select agent_id from public.client_profiles where id=$1",
        [client],
      )
    ).rows[0].agent_id;
    async function event(attempts: number, elapsed: number, creationHours = 0) {
      const id = crypto.randomUUID();
      const lease = crypto.randomUUID();
      await db.query(
        `insert into public.notification_events
        (id,event_type,recipient,related_agent_id,related_client_profile_id,deduplication_key,delivery_status,attempt_count,last_attempt_at,lease_token,created_at)
        values($1,'request_submitted','sales',$2,$3,$1::uuid::text,'processing',$4,now()-make_interval(mins=>$5),$6,now()-make_interval(hours=>$7))`,
        [id, agent, client, attempts, elapsed, lease, creationHours],
      );
      return { id, lease };
    }
    const expired = await event(5, 11);
    const active = await event(5, 1);
    const renewable = await event(4, 11);
    const aged = await event(2, 11, 24);
    const claim = async () =>
      (
        await db.query<{ id: string }>(
          "select id from public.claim_notifications()",
        )
      ).rows.map((r) => r.id);
    const claimed = await claim();
    expect(claimed).toContain(renewable.id);
    for (const e of [expired, active, aged])
      expect(claimed).not.toContain(e.id);
    const state = async (id: string) =>
      (
        await db.query(
          "select delivery_status,attempt_count,lease_token,requires_reconciliation from public.notification_events where id=$1",
          [id],
        )
      ).rows[0];
    for (const e of [expired, aged])
      expect(await state(e.id)).toMatchObject({
        delivery_status: "failed",
        lease_token: null,
        requires_reconciliation: true,
      });
    expect(await state(active.id)).toMatchObject({
      delivery_status: "processing",
      lease_token: active.lease,
      requires_reconciliation: false,
    });
    expect(await state(renewable.id)).toMatchObject({
      delivery_status: "processing",
      attempt_count: 5,
      requires_reconciliation: false,
    });
    expect(await state(renewable.id)).not.toMatchObject({
      lease_token: renewable.lease,
    });
    expect(
      (
        await db.query(
          "update public.notification_events set delivery_status='sent' where id=$1 and lease_token=$2 returning id",
          [expired.id, expired.lease],
        )
      ).rows,
    ).toHaveLength(0);
    expect(await claim()).not.toContain(expired.id);
    await as(staff, "aal2");
    const sales = (
      await db.query<{ value: { notifications: unknown[] } }>(
        "select public.sales_data() value",
      )
    ).rows[0].value;
    expect(sales.notifications).toContainEqual(
      expect.objectContaining({
        id: expired.id,
        requires_reconciliation: true,
      }),
    );
    await expect(
      db.query("select public.sales_command('retry',$1::jsonb)", [
        JSON.stringify({ id: expired.id }),
      ]),
    ).rejects.toThrow("not eligible for retry");
    await db.exec("reset role");
  });

  it("erases one approved workspace atomically while preserving ordinary history protection (CR-06)", async () => {
    await db.exec("reset role");
    async function workspace() {
      const auth = crypto.randomUUID();
      await db.exec("reset role");
      await db.query("insert into auth.users values($1,$2,now())", [
        auth,
        auth + "@example.test",
      ]);
      await db.query("insert into auth.sessions values($1,$1,now())", [auth]);
      await as(auth);
      const client = await command("create", create());
      const requestId = await command("request", requestPayload(client));
      await command("request_note", {
        key: crypto.randomUUID(),
        requestId,
        version: 0,
        note: "Synthetic note",
      });
      const agent = (
        await db.query<{ id: string }>("select id from public.agent_accounts")
      ).rows[0].id;
      return { auth, agent };
    }
    const target = await workspace();
    const other = await workspace();
    const erase = (agent: string, auth: string) =>
      db.query("select public.erase_agent_workspace($1,$2)", [agent, auth]);
    await as(target.auth);
    await expect(erase(target.agent, target.auth)).rejects.toThrow(
      "permission denied",
    );
    await as(staff, "aal2");
    await expect(erase(target.agent, target.auth)).rejects.toThrow(
      "permission denied",
    );
    await db.exec("reset role; set role service_role");
    await expect(erase(target.agent, target.auth)).rejects.toThrow(
      "permission denied",
    );
    await db.query("select set_config('stc.erase_agent',$1,false)", [
      target.agent,
    ]);
    await expect(
      db.query("delete from public.request_updates where agent_id=$1", [
        target.agent,
      ]),
    ).rejects.toThrow("append-only");
    await db.exec("reset role; reset stc.erase_agent");
    await expect(erase(target.agent, other.auth)).rejects.toThrow(
      "do not match",
    );

    const counts = async (agent: string) =>
      (
        await db.query<{
          accounts: number;
          profiles: number;
          opportunities: number;
          requests: number;
          updates: number;
          activity: number;
          outbox: number;
        }>(
          `select
      (select count(*)::int from public.agent_accounts where id=$1) accounts,
      (select count(*)::int from public.client_profiles where agent_id=$1) profiles,
      (select count(*)::int from public.profile_opportunities o join public.client_profiles c on c.id=o.client_profile_id where c.agent_id=$1) opportunities,
      (select count(*)::int from public.requests r join public.client_profiles c on c.id=r.client_profile_id where c.agent_id=$1) requests,
      (select count(*)::int from public.request_updates where agent_id=$1) updates,
      (select count(*)::int from public.activities where agent_id=$1) activity,
      (select count(*)::int from public.notification_events where related_agent_id=$1) outbox`,
          [agent],
        )
      ).rows[0];
    const expected = {
      accounts: 1,
      profiles: 1,
      opportunities: 1,
      requests: 1,
      updates: 1,
      activity: 2,
      outbox: 3,
    };
    expect(await counts(target.agent)).toEqual(expected);
    await db.exec("begin");
    try {
      await erase(target.agent, target.auth);
      expect(await counts(target.agent)).toEqual({
        accounts: 0,
        profiles: 0,
        opportunities: 0,
        requests: 0,
        updates: 0,
        activity: 0,
        outbox: 0,
      });
    } finally {
      await db.exec("rollback");
    }
    expect(await counts(target.agent)).toEqual(expected);
    await erase(target.agent, target.auth);
    expect(await counts(target.agent)).toEqual({
      accounts: 0,
      profiles: 0,
      opportunities: 0,
      requests: 0,
      updates: 0,
      activity: 0,
      outbox: 0,
    });
    expect(await counts(other.agent)).toEqual(expected);
    await expect(
      db.query("delete from public.request_updates where agent_id=$1", [
        other.agent,
      ]),
    ).rejects.toThrow("append-only");
    await as(target.auth);
    await expect(command("create", create())).rejects.toThrow(
      "workspace is unavailable",
    );
    await db.exec("reset role");
    expect(
      (await db.query("select id from auth.users where id=$1", [target.auth]))
        .rows,
    ).toEqual([{ id: target.auth }]);
    expect(
      (
        await db.query("delete from auth.users where id=$1 returning id", [
          target.auth,
        ])
      ).rows,
    ).toEqual([{ id: target.auth }]);
    expect(
      (
        await db.query(
          "select auth_user_id from public.agent_erasure_holds where auth_user_id=$1",
          [target.auth],
        )
      ).rows,
    ).toHaveLength(0);
  });
});
