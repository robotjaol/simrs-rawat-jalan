// Preview-only gateway: mimics the Supabase URL layout in front of PostgREST.
//   /rest/v1/*  -> PostgREST (real)
//   /auth/v1/*  -> minimal fake GoTrue (password login, getUser, refresh, logout)
// NOT a security boundary. Do not use outside local previews.
import { createHmac, randomUUID } from "node:crypto";
import http from "node:http";

const PORT = Number(process.env.GATEWAY_PORT || 54321);
const PGRST = new URL(process.env.PGRST_URL || "http://127.0.0.1:3001");
const SECRET = process.env.JWT_SECRET || "preview-only-secret-preview-only-secret-0123";
const PASSWORD = process.env.PREVIEW_PASSWORD || "Preview-2026!";

const b64 = (input) => Buffer.from(input).toString("base64url");
function sign(payload) {
  const head = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64(JSON.stringify(payload));
  const mac = createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${mac}`;
}
function verify(token) {
  const [head, body, mac] = String(token || "").split(".");
  if (!head || !body || !mac) return null;
  const expected = createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url");
  if (expected !== mac) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString());
  if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

const now = () => Math.floor(Date.now() / 1000);
export const anonKey = sign({ role: "anon", iss: "supabase", iat: now(), exp: now() + 10 * 365 * 86400 });
const serviceKey = sign({ role: "service_role", iss: "supabase", iat: now(), exp: now() + 10 * 365 * 86400 });

function userObject(profile) {
  return {
    id: profile.id, aud: "authenticated", role: "authenticated", email: profile.email,
    email_confirmed_at: "2026-01-01T00:00:00Z", phone: "", confirmed_at: "2026-01-01T00:00:00Z",
    last_sign_in_at: new Date().toISOString(),
    app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [],
    created_at: "2026-01-01T00:00:00Z", updated_at: new Date().toISOString(),
  };
}

function session(profile) {
  const exp = now() + 3600;
  const access = sign({
    aud: "authenticated", role: "authenticated", sub: profile.id, email: profile.email,
    iat: now(), exp, session_id: randomUUID(), app_metadata: { provider: "email" }, user_metadata: {},
  });
  const refresh = sign({ typ: "refresh", sub: profile.id, exp: now() + 7 * 86400 });
  return { access_token: access, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: refresh, user: userObject(profile) };
}

async function findProfile(filter) {
  const url = new URL("/profiles", PGRST);
  url.searchParams.set("select", "id,email,is_active");
  for (const [key, value] of Object.entries(filter)) url.searchParams.set(key, `eq.${value}`);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${serviceKey}` } });
  const rows = await res.json();
  return Array.isArray(rows) ? rows[0] : null;
}

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, accept-profile, content-profile, prefer, range",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
  "Access-Control-Expose-Headers": "content-range, content-profile",
};

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", ...cors });
  res.end(body === undefined ? "" : JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function auth(req, res, url) {
  const path = url.pathname.replace("/auth/v1", "");
  if (path === "/token" && req.method === "POST") {
    const grant = url.searchParams.get("grant_type");
    const body = JSON.parse((await readBody(req)).toString() || "{}");
    if (grant === "password") {
      const profile = await findProfile({ email: String(body.email || "").toLowerCase() });
      if (!profile || body.password !== PASSWORD) {
        return json(res, 400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
      }
      return json(res, 200, session(profile));
    }
    if (grant === "refresh_token") {
      const payload = verify(body.refresh_token);
      const profile = payload?.typ === "refresh" ? await findProfile({ id: payload.sub }) : null;
      if (!profile) return json(res, 400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
      return json(res, 200, session(profile));
    }
  }
  if (path === "/user" && req.method === "GET") {
    const payload = verify((req.headers.authorization || "").replace(/^Bearer /i, ""));
    if (!payload || payload.role !== "authenticated") return json(res, 401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
    const profile = await findProfile({ id: payload.sub });
    if (!profile) return json(res, 404, { code: 404, msg: "User not found" });
    return json(res, 200, userObject(profile));
  }
  if (path === "/logout") return json(res, 204);
  return json(res, 501, { code: 501, msg: "Not available in the preview gateway" });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === "OPTIONS") {
      res.writeHead(204, cors);
      return res.end();
    }
    if (url.pathname === "/health") return json(res, 200, { ok: true });
    if (url.pathname.startsWith("/auth/v1/")) return await auth(req, res, url);
    if (url.pathname.startsWith("/rest/v1/")) {
      const target = new URL(url.pathname.replace("/rest/v1", "") + url.search, PGRST);
      const headers = { ...req.headers, host: target.host };
      const upstream = http.request(target, { method: req.method, headers }, (up) => {
        const passthrough = Object.fromEntries(Object.entries(up.headers).filter(([name]) => !name.toLowerCase().startsWith("access-control-")));
        res.writeHead(up.statusCode, { ...passthrough, ...cors });
        up.pipe(res);
      });
      upstream.on("error", () => json(res, 502, { message: "PostgREST tidak terjangkau" }));
      req.pipe(upstream);
      return;
    }
    return json(res, 404, { message: "Not found in preview gateway" });
  } catch (error) {
    console.error(error);
    return json(res, 500, { message: "gateway error" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Gateway pratinjau di http://127.0.0.1:${PORT}`);
  console.log(`ANON_KEY=${anonKey}`);
});
