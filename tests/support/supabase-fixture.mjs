// Local-only browser-test fixture: real migrations/RLS/RPCs in PGlite, simulated Auth/REST.
// This does not test Supabase Auth, SMTP delivery, Turnstile or hosted connectivity.
import { createServer } from "node:http";
import { randomUUID, randomInt, createHmac } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id) on delete cascade,created_at timestamptz not null);
create function auth.uid() returns uuid language sql stable as $$select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}')$$;
grant usage on schema public,auth to authenticated,anon,service_role;grant execute on all functions in schema auth to authenticated,anon,service_role;`);
for (const file of readdirSync("supabase/migrations").sort())
  await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
const users = new Map(),
  codes = new Map();
const secret = randomUUID();
function token(user, sessionId) {
  const payload = {
    sub: user.id,
    session_id: sessionId,
    email: user.email,
    role: "authenticated",
    aud: "authenticated",
    aal: user.staff ? "aal2" : "aal1",
    amr: [{ method: "otp", timestamp: Math.floor(Date.now() / 1000) }],
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
  const text =
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
      "base64url",
    ) +
    "." +
    Buffer.from(JSON.stringify(payload)).toString("base64url");
  return (
    text + "." + createHmac("sha256", secret).update(text).digest("base64url")
  );
}
function claims(bearer) {
  if (!bearer) return null;
  const [head, body, sig] = bearer.split(".");
  if (
    sig !==
    createHmac("sha256", secret)
      .update(head + "." + body)
      .digest("base64url")
  )
    return null;
  return JSON.parse(Buffer.from(body, "base64url").toString());
}
function session(user, sessionId) {
  return {
    access_token: token(user, sessionId),
    refresh_token: token(user, sessionId),
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user,
  };
}
function identifier(value) {
  if (!/^[a-z_][a-z0-9_]*$/.test(value)) throw new Error("Invalid identifier");
  return '"' + value + '"';
}
let queue = Promise.resolve();
async function handle(req, res) {
  const url = new URL(req.url, "http://127.0.0.1:54329");
  const send = (value, status = 200) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(value));
  };
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length
      ? JSON.parse(Buffer.concat(chunks).toString())
      : {};
    const bearer = req.headers.authorization?.replace(/^Bearer /i, "");
    const jwt = claims(bearer);
    if (url.pathname === "/health") return send({ ok: true });
    if (url.pathname === "/_test/code")
      return send({ code: codes.get(url.searchParams.get("email")) });
    if (url.pathname === "/_test/session-age" && req.method === "POST") {
      const user = users.get(body.email);
      if (!user) return send({ error: "Unknown test user" }, 404);
      await db.exec("reset role");
      await db.query(
        "update auth.sessions set created_at=now() - make_interval(secs => $2) where user_id=$1",
        [user.id, body.ageSeconds],
      );
      await db.query(
        "insert into public.app_session_activity select id, now() - make_interval(secs => $2) from auth.sessions where user_id=$1 on conflict (session_id) do update set last_activity_at=excluded.last_activity_at",
        [user.id, body.idleSeconds],
      );
      return send({ ok: true });
    }
    if (url.pathname === "/_test/staff") {
      await db.exec("reset role");
      const email = body.email;
      const user = {
        id: randomUUID(),
        email,
        aud: "authenticated",
        role: "authenticated",
        email_confirmed_at: new Date().toISOString(),
        app_metadata: { provider: "email" },
        user_metadata: {},
        staff: true,
      };
      users.set(email, user);
      await db.query("insert into auth.users values($1,$2,now())", [
        user.id,
        email,
      ]);
      await db.query(
        "insert into public.staff_users(auth_user_id,role) values($1,'sales') on conflict (auth_user_id) do nothing",
        [user.id],
      );
      return send({ ok: true });
    }
    if (url.pathname === "/auth/v1/otp") {
      codes.set(body.email, String(randomInt(10000000, 100000000)));
      return send({});
    }
    if (url.pathname === "/auth/v1/verify") {
      if (body.token !== codes.get(body.email))
        return send({ msg: "Invalid code" }, 403);
      codes.delete(body.email);
      let user = users.get(body.email);
      if (!user) {
        user = {
          id: randomUUID(),
          email: body.email,
          aud: "authenticated",
          role: "authenticated",
          email_confirmed_at: new Date().toISOString(),
          app_metadata: { provider: "email" },
          user_metadata: {},
        };
        users.set(body.email, user);
        await db.exec("reset role");
        await db.query("insert into auth.users values($1,$2,now())", [
          user.id,
          body.email,
        ]);
      }
      const sessionId = randomUUID();
      await db.exec("reset role");
      await db.query("insert into auth.sessions values($1,$2,now())", [
        sessionId,
        user.id,
      ]);
      return send(session(user, sessionId));
    }
    if (url.pathname === "/auth/v1/user") {
      const user = [...users.values()].find((u) => u.id === jwt?.sub);
      return send(user ?? { msg: "No user" }, user ? 200 : 401);
    }
    if (url.pathname === "/auth/v1/logout") {
      await db.exec("reset role");
      if (url.searchParams.get("scope") === "local") {
        await db.query("delete from auth.sessions where id=$1", [
          jwt?.session_id,
        ]);
      } else {
        await db.query("delete from auth.sessions where user_id=$1", [
          jwt?.sub,
        ]);
      }
      return send({});
    }
    if (url.pathname === "/auth/v1/token") {
      const c = claims(body.refresh_token);
      const u = [...users.values()].find((u) => u.id === c?.sub);
      return send(
        u ? session(u, c.session_id) : { msg: "Expired" },
        u ? 200 : 401,
      );
    }
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claims',$1,false)", [
      JSON.stringify(jwt ?? {}),
    ]);
    await db.exec(
      "set role " +
        (bearer === "sb_secret_fixture"
          ? "service_role"
          : jwt
            ? "authenticated"
            : "anon"),
    );
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const name = url.pathname.split("/").at(-1);
      if (
        ![
          "ensure_agent",
          "is_staff",
          "can_access_staff",
          "agent_command",
          "sales_command",
          "sales_data",
          "consume_rate",
          "app_session_status",
        ].includes(name)
      )
        throw new Error("Unsupported RPC");
      const args = Object.keys(body);
      const result = await db.query(
        `select public.${identifier(name)}(${args.map((k, i) => identifier(k) + " => $" + (i + 1)).join(",")}) result`,
        Object.values(body).map((v) =>
          typeof v === "object" ? JSON.stringify(v) : v,
        ),
      );
      return send(result.rows[0].result);
    }
    if (url.pathname.startsWith("/rest/v1/")) {
      const table = url.pathname.split("/").at(-1);
      if (
        ![
          "agent_accounts",
          "client_profiles",
          "requests",
          "request_updates",
          "activities",
          "staff_users",
        ].includes(table)
      )
        throw new Error("Unsupported table");
      const columns = (url.searchParams.get("select") ?? "*")
        .split(",")
        .map((c) => (c === "*" ? "*" : identifier(c)))
        .join(",");
      const vals = [];
      const filters = [];
      for (const [k, v] of url.searchParams) {
        if (["select", "order", "limit"].includes(k)) continue;
        if (v.startsWith("in.(") && v.endsWith(")")) {
          vals.push(v.slice(4, -1).split(","));
          filters.push(identifier(k) + "=any($" + vals.length + ")");
          continue;
        }
        if (!v.startsWith("eq.")) throw new Error("Unsupported filter");
        vals.push(
          v === "eq.true" ? true : v === "eq.false" ? false : v.slice(3),
        );
        filters.push(identifier(k) + "=$" + vals.length);
      }
      let sql =
        `select ${columns} from public.${identifier(table)}` +
        (filters.length ? " where " + filters.join(" and ") : "");
      if (url.searchParams.has("order")) {
        const [field, direction] = url.searchParams.get("order").split(".");
        sql +=
          " order by " +
          identifier(field) +
          (direction === "desc" ? " desc" : " asc");
      }
      const rows = (await db.query(sql, vals)).rows;
      if (req.headers.accept?.includes("vnd.pgrst.object")) {
        if (rows.length !== 1)
          return send(
            {
              code: "PGRST116",
              details: rows.length + " rows",
              message: "Expected one row",
            },
            406,
          );
        return send(rows[0]);
      }
      return send(rows);
    }
    send({ error: "Unsupported fixture route" }, 404);
  } catch (error) {
    if (error.code === "PT409")
      return send({ message: error.message, code: error.code }, 409);
    send({ message: error.message, code: "FIXTURE" }, 400);
  }
}
createServer((req, res) => {
  queue = queue.then(() => handle(req, res));
}).listen(54329, "127.0.0.1");
