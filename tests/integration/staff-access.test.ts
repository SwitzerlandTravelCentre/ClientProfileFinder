import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

let db: PGlite;
const staff = "33333333-3333-4333-8333-333333333333";
const legacy = "44444444-4444-4444-8444-444444444444";
const agent = "55555555-5555-4555-8555-555555555555";
async function as(id: string, aal = "aal2") {
  await db.exec("reset role");
  await db.query(
    "insert into auth.sessions values($1,$1,now()) on conflict do nothing",
    [id],
  );
  await db.query("select set_config('request.jwt.claims',$1,false)", [
    JSON.stringify({
      sub: id,
      aal,
      session_id: id,
      email: "clemens.bartlome@stc.ch",
    }),
  ]);
  await db.exec("set role authenticated");
}
async function access() {
  return (
    await db.query(
      "select public.can_access_staff() eligible, public.is_staff() allowed",
    )
  ).rows[0];
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,created_at timestamptz not null);
    create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$;
    grant usage on schema public,auth to authenticated,anon,service_role;
    grant execute on all functions in schema auth to authenticated,anon,service_role;
  `);
  for (const file of readdirSync("supabase/migrations").sort()) {
    if (file === "202612020003_staff_allowlist.sql") {
      await db.query("insert into auth.users values($1,'other@stc.ch',now())", [
        legacy,
      ]);
      await db.query(
        "insert into public.staff_users(auth_user_id,role) values($1,'admin')",
        [legacy],
      );
    }
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  }
  await db.query(
    "insert into auth.users values($1,'clemens.bartlome@stc.ch',now()),($2,'agent@example.test',now())",
    [staff, agent],
  );
  await db.query(
    "insert into public.staff_users(auth_user_id,role) values($1,'admin')",
    [staff],
  );
}, 60000);
beforeEach(async () => {
  await db.exec("reset role;begin");
});
afterEach(async () => {
  await db.exec("rollback;reset role");
});
afterAll(async () => {
  await db.close();
});

it.each([
  "fabian.bryner@stc.ch",
  "markus.kohli@stc.ch",
  "CLEMENS.BARTLOME@STC.CH",
])("allows verified active staff %s only after MFA", async (email) => {
  await db.query("update auth.users set email=$1 where id=$2", [email, staff]);
  await as(staff, "aal1");
  expect(await access()).toEqual({ eligible: true, allowed: false });
  await as(staff, "aal2");
  expect(await access()).toEqual({ eligible: true, allowed: true });
  await as(staff, "aal1");
  await expect(db.query("select public.sales_data()")).rejects.toThrow(
    "Staff MFA",
  );
});

it("allows Sales reads and writes with an eligible staff AAL2 session", async () => {
  await as(staff);
  expect(await access()).toEqual({ eligible: true, allowed: true });
  await expect(db.query("select public.sales_data()")).resolves.toBeDefined();
  await expect(
    db.query("select public.sales_command('staff',$1::jsonb)", [
      JSON.stringify({ id: legacy, role: "sales", active: false }),
    ]),
  ).resolves.toBeDefined();
});

it("denies pre-existing out-of-list staff even with AAL2 and an allowlisted JWT email", async () => {
  await as(legacy);
  expect(await access()).toEqual({ eligible: false, allowed: false });
  await expect(db.query("select public.sales_data()")).rejects.toThrow(
    "Staff MFA",
  );
});

it("denies direct Sales writes for pre-existing out-of-list admins", async () => {
  await as(legacy);
  await expect(
    db.query("select public.sales_command('staff',$1::jsonb)", [
      JSON.stringify({ id: staff, role: "sales", active: false }),
    ]),
  ).rejects.toThrow("Staff MFA");
});

it.each(["other@stc.ch", "clemens.bartlome@stc.ch.attacker.test", null])(
  "revokes existing access when the current Auth email becomes %s",
  async (email) => {
    await db.query("update auth.users set email=$1 where id=$2", [
      email,
      staff,
    ]);
    await as(staff);
    expect(await access()).toEqual({ eligible: false, allowed: false });
  },
);

it("denies unverified staff", async () => {
  await db.query("update auth.users set email_confirmed_at=null where id=$1", [
    staff,
  ]);
  await as(staff);
  expect(await access()).toEqual({ eligible: false, allowed: false });
});

it("denies inactive staff", async () => {
  await db.query(
    "update public.staff_users set active=false where auth_user_id=$1",
    [staff],
  );
  await as(staff);
  expect(await access()).toEqual({ eligible: false, allowed: false });
});

it("does not grant staff membership from email alone", async () => {
  await db.query(
    "update auth.users set email='former@example.test' where id=$1",
    [staff],
  );
  await db.query(
    "update auth.users set email='clemens.bartlome@stc.ch' where id=$1",
    [agent],
  );
  await as(agent);
  expect(await access()).toEqual({ eligible: false, allowed: false });
});

it("rejects staff activation outside the list through the admin RPC", async () => {
  await as(staff);
  await expect(
    db.query("select public.sales_command('staff',$1::jsonb)", [
      JSON.stringify({ id: agent, role: "sales", active: true }),
    ]),
  ).rejects.toThrow("Staff email is not allowed");
});

it("keeps self-registration open for other agent emails without an invitation", async () => {
  await as(agent, "aal1");
  await expect(db.query("select public.ensure_agent()")).resolves.toBeDefined();
  expect(
    (await db.query("select id from public.agent_accounts")).rows,
  ).toHaveLength(1);
  expect(await access()).toEqual({ eligible: false, allowed: false });
});

it("does not expose staff eligibility to anonymous callers", async () => {
  await db.exec("set role anon");
  await expect(db.query("select public.can_access_staff()")).rejects.toThrow(
    "permission denied",
  );
});

it("consumes the pending Sales grant only on email confirmation", async () => {
  await db.query(
    "update auth.users set email='markus.kohli@stc.ch', email_confirmed_at=null where id=$1",
    [agent],
  );
  await as(agent);
  expect(await access()).toEqual({ eligible: false, allowed: false });
  await db.exec("reset role");
  await db.query("update auth.users set email_confirmed_at=now() where id=$1", [
    agent,
  ]);
  await as(agent);
  expect(await access()).toEqual({ eligible: true, allowed: true });
  await db.exec("reset role");
  await db.query(
    "update public.staff_users set active=false where auth_user_id=$1",
    [agent],
  );
  await db.query("update auth.users set email_confirmed_at=now() where id=$1", [
    agent,
  ]);
  await as(agent);
  expect(await access()).toEqual({ eligible: false, allowed: false });
});
