
import { Hono } from "hono";
import { cors } from "hono/cors";
import { createRemoteJWKSet, jwtVerify } from "jose";

type Env = {
  APP_NAME: string;
  API_V1_PREFIX: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SUPABASE_JWT_JWKS_URL: string;
  SUPABASE_JWT_ISSUER?: string;
  SUPABASE_JWT_AUDIENCE?: string;
  CORS_ORIGINS?: string;
  SUPABASE_STORAGE_BUCKET?: string;
};

type Role = "citizen" | "moderator" | "admin";
type Authed = { id: string; email: string | null; role: Role; profile: any; token: string };

const app = new Hono<{ Bindings: Env; Variables: { auth?: Authed } }>();

function jsonError(message: string, status = 400) {
  return Response.json({ detail: message }, { status });
}

function getCorsOrigins(env: Env) {
  const raw = (env.CORS_ORIGINS || "*").trim();
  if (!raw || raw === "*") return "*";
  const list = raw.split(",").map(s => s.trim()).filter(Boolean);
  return (origin: string) => {
    if (list.includes(origin)) return origin;
    // allow Cloudflare Pages previews for this project
    if (/^https:\/\/[a-z0-9-]+\.civicpulse-bnl\.pages\.dev$/.test(origin)) return origin;
    if (origin === 'https://civicpulse-bnl.pages.dev') return origin;
    return "";
  };
}

const rlHits = new Map<string, {count:number, reset:number}>();
function rateLimit(key:string, limit:number, windowMs:number) {
  const now = Date.now();
  const cur = rlHits.get(key);
  if (!cur || cur.reset <= now) { rlHits.set(key,{count:1, reset: now+windowMs}); return null; }
  cur.count++;
  if (cur.count > limit) return Math.max(1, Math.ceil((cur.reset-now)/1000));
  return null;
}

app.use("*", async (c, next) => {
  const origins = getCorsOrigins(c.env);
  return cors({
    origin: origins as any,
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET","POST","PATCH","PUT","DELETE","OPTIONS"],
    maxAge: 86400,
    credentials: false,
  })(c, next);
});

app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("X-Frame-Options", "DENY");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  c.header("Cross-Origin-Resource-Policy", "same-site");
});

app.use("/api/*", async (c, next) => {
  if (c.req.method === "OPTIONS") return next();
  const ip = c.req.header("cf-connecting-ip") || c.req.header("x-forwarded-for") || "unknown";
  const pth = new URL(c.req.url).pathname;
  let limit = 120;
  if (pth.includes("/auth/")) limit = 30;
  if (pth.endsWith("/media")) limit = 20;
  if (pth.includes("/admin/")) limit = 120;
  if (pth.endsWith("/reports") && c.req.method === "POST") limit = 20;
  const retry = rateLimit(`${ip}:${c.req.method}:${pth.startsWith("/api/v1/admin")?"admin":pth.startsWith("/api/v1/auth")?"auth":"gen"}`, limit, 60_000);
  if (retry) return c.json({ detail: "Too many requests. Please try again later." }, 429, { "Retry-After": String(retry) });
  await next();
});

app.get("/", (c) => c.json({ name: c.env.APP_NAME || "CivicPulse", status: "ok", docs: "/docs", api: c.env.API_V1_PREFIX || "/api/v1" }));

const api = new Hono<{ Bindings: Env; Variables: { auth?: Authed } }>();

api.get("/health", (c) => c.json({ status: "ok", service: "civicpulse-api" }));

function sbHeaders(env: Env, opts?: { auth?: string; prefer?: string }) {
  const h: Record<string,string> = {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${opts?.auth || env.SUPABASE_SERVICE_ROLE_KEY}`,
  };
  if (opts?.prefer) h["Prefer"] = opts.prefer;
  return h;
}

async function sbFetch(env: Env, path: string, init?: RequestInit & { auth?: string; prefer?: string; json?: any; query?: Record<string,string|number|undefined> }) {
  const url = new URL(env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" + path.replace(/^\//, ""));
  if (init?.query) {
    for (const [k,v] of Object.entries(init.query)) if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
  }
  const headers = { ...sbHeaders(env, { auth: init?.auth, prefer: init?.prefer }), ...(init?.headers as any || {}) };
  if (init?.json !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(url.toString(), { ...init, headers, body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { res, data, text };
}

async function sbRpc(env: Env, fn: string, body: any) {
  const res = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/" + fn, {
    method: "POST",
    headers: { ...sbHeaders(env), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { res, data };
}

function asInt(v: string | undefined, d: number) {
  const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : d;
}
function isUuid(v: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v); }
const REPORT_STATUSES = new Set(["submitted","under_review","verified","in_progress","resolved","rejected"]);
function cleanStatus(v: string | undefined) { const s = (v||"").trim(); return REPORT_STATUSES.has(s) ? s : ""; }
function cleanQ(v: string | undefined) { return (v||"").trim().slice(0,120).replace(/[(),]/g," ").replace(/[\r\n]/g," ").trim(); }

async function getOrCreateProfile(env: Env, userId: string, email: string | null, roleHint?: string) {
  const found = await sbFetch(env, "profiles", { query: { id: `eq.${userId}`, select: "*" } });
  if (found.res.ok && Array.isArray(found.data) && found.data[0]) {
    const p = found.data[0];
    // touch last_sign_in_at best-effort
    if (!p.last_sign_in_at) {
      await sbFetch(env, `profiles?id=eq.${userId}`, { method: "PATCH", prefer: "return=minimal", json: { last_sign_in_at: new Date().toISOString(), updated_at: new Date().toISOString() } });
    }
    return p;
  }
  const role = (roleHint === "admin" || roleHint === "moderator" || roleHint === "citizen") ? roleHint : "citizen";
  const full_name = email ? email.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, m => m.toUpperCase()) : null;
  const now = new Date().toISOString();
  const ins = await sbFetch(env, "profiles", { method: "POST", prefer: "return=representation", json: { id: userId, full_name, role, is_active: true, last_sign_in_at: now, created_at: now, updated_at: now } });
  if (!ins.res.ok) throw new Error(`profile create failed`);
  return Array.isArray(ins.data) ? ins.data[0] : ins.data;
}

async function requireAuth(c: any): Promise<Authed | Response> {
  const authz = c.req.header("authorization") || c.req.header("Authorization");
  if (!authz || !authz.toLowerCase().startsWith("bearer ")) return jsonError("Missing Authorization header", 401);
  const token = authz.slice(7).trim();
  try {
    const jwks = createRemoteJWKSet(new URL(c.env.SUPABASE_JWT_JWKS_URL));
    const { payload } = await jwtVerify(token, jwks, {
      issuer: c.env.SUPABASE_JWT_ISSUER || undefined,
      audience: c.env.SUPABASE_JWT_AUDIENCE || "authenticated",
    });
    const sub = String(payload.sub || "");
    if (!sub) return jsonError("Token missing subject", 401);
    const email = (payload.email as string) || null;
    // never trust role from client token for app privilege; use profile role
    const profile = await getOrCreateProfile(c.env, sub, email, "citizen");
    if (!profile?.is_active) return jsonError("Account is inactive", 403);
    const auth: Authed = { id: sub, email, role: profile.role as Role, profile, token };
    c.set("auth", auth);
    return auth;
  } catch (e: any) {
    return jsonError("Invalid or expired token", 401);
  }
}

function requireRoles(...roles: Role[]) {
  return async (c: any, next: any) => {
    const a = await requireAuth(c);
    if (a instanceof Response) return a;
    if (!roles.includes(a.role)) return jsonError("Insufficient permissions", 403);
    await next();
  };
}

function pageMeta(total: number, page: number, pageSize: number) {
  return { page, page_size: pageSize, total, total_pages: Math.max(1, Math.ceil(total / pageSize)) };
}

function haversineKm(lat1:number, lon1:number, lat2:number, lon2:number) {
  const R=6371; const toRad=(d:number)=>d*Math.PI/180;
  const dLat=toRad(lat2-lat1); const dLon=toRad(lon2-lon1);
  const a=Math.sin(dLat/2)**2 + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLon/2)**2;
  return 2*R*Math.asin(Math.sqrt(a));
}

async function getCategoryMap(env: Env) {
  const r = await sbFetch(env, "categories", { query: { select: "*", order: "name.asc" } });
  const list = (r.res.ok && Array.isArray(r.data)) ? r.data : [];
  const byId = new Map(list.map((c:any)=>[c.id,c]));
  return { list, byId };
}

async function getSupportCountMap(env: Env, reportIds: string[]) {
  const map = new Map<string, number>();
  if (!reportIds.length) return map;
  // simple per-report count (small demo scale)
  for (const id of reportIds) {
    const r = await sbFetch(env, "report_supports", { query: { select: "report_id", report_id: `eq.${id}` } , headers: { Prefer: "count=exact" } as any });
    const count = Number(r.res.headers.get("content-range")?.split("/")?.[1] || (Array.isArray(r.data)?r.data.length:0));
    map.set(id, Number.isFinite(count) ? count : 0);
  }
  return map;
}

async function getPrimaryMediaMap(env: Env, reportIds: string[]) {
  const map = new Map<string, any[]>();
  if (!reportIds.length) return map;
  const r = await sbFetch(env, "report_media", { query: { select: "*", report_id: `in.(${reportIds.join(",")})`, order: "is_primary.desc,created_at.asc" } });
  const rows = (r.res.ok && Array.isArray(r.data)) ? r.data : [];
  for (const row of rows) {
    const arr = map.get(row.report_id) || []; arr.push(row); map.set(row.report_id, arr);
  }
  return map;
}

function shapeReport(row:any, category:any, supportCount=0, media:any[]=[], followed=false, supported=false, updates:any[]=[]) {
  const mediaArr = (media||[]).map((m:any)=>({ ...m }));
  const primary = mediaArr.find((m:any)=>m.is_primary) || mediaArr[0] || null;
  return {
    ...row,
    category_name: category?.name || null,
    primary_image_url: primary?.public_url || null,
    category,
    support_count: supportCount,
    media: mediaArr,
    updates: (updates||[]).map((u:any)=>({ ...u })),
    followed_by_me: followed,
    supported_by_me: supported,
  };
}

api.get("/categories", async (c) => {
  const { list } = await getCategoryMap(c.env);
  return c.json(list);
});

api.post("/auth/register", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const full_name = String(body.full_name || "").trim().slice(0, 120) || null;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonError("Valid email is required", 400);
  if (password.length < 8) return jsonError("Password must be at least 8 characters", 400);

  const res = await fetch(`${c.env.SUPABASE_URL}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      "apikey": c.env.SUPABASE_SERVICE_ROLE_KEY,
      "Authorization": `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: full_name || undefined } }),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = String(data?.msg || data?.message || data?.error_description || "Could not create account");
    if (/already|exists|registered/i.test(msg)) return jsonError("An account with this email already exists.", 409);
    return jsonError("Could not create account. Please try again.", 400);
  }
  const userId = data?.id;
  if (userId) {
    const now = new Date().toISOString();
    await sbFetch(c.env, "profiles", { method: "POST", prefer: "resolution=merge-duplicates,return=minimal", json: { id: userId, full_name, role: "citizen", is_active: true, created_at: now, updated_at: now } });
  }
  return c.json({ ok: true });
});

api.get("/auth/me", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  return c.json(a.profile);
});

api.get("/auth/me/reports", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const page = asInt(c.req.query("page"), 1);
  const pageSize = Math.min(asInt(c.req.query("page_size"), 20), 100);
  const from = (page-1)*pageSize; const to = from + pageSize - 1;
  const r = await sbFetch(c.env, "reports", { query: { select: "*", user_id: `eq.${a.id}`, order: "created_at.desc", offset: String(from), limit: String(pageSize) }, headers: { Prefer: "count=exact" } as any });
  if (!r.res.ok) return jsonError("Failed to load reports", 500);
  const rows = Array.isArray(r.data) ? r.data : [];
  const total = Number(r.res.headers.get("content-range")?.split("/")?.[1] || rows.length);
  const { byId } = await getCategoryMap(c.env);
  const supportMap = await getSupportCountMap(c.env, rows.map((x:any)=>x.id));
  const mediaMap = await getPrimaryMediaMap(c.env, rows.map((x:any)=>x.id));
  return c.json({ items: rows.map((row:any)=>shapeReport(row, byId.get(row.category_id)||null, supportMap.get(row.id)||0, mediaMap.get(row.id)||[])), pagination: pageMeta(total,page,pageSize) });
});

api.get("/me/follows", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const r = await sbFetch(c.env, "report_follows", { query: { select: "report_id,created_at,reports(*)", user_id: `eq.${a.id}`, order: "created_at.desc" } });
  if (!r.res.ok) return jsonError("Failed to load follows", 500);
  const rows = Array.isArray(r.data) ? r.data : [];
  const { byId } = await getCategoryMap(c.env);
  const reportIds = rows.map((x:any)=>x.report_id);
  const supportMap = await getSupportCountMap(c.env, reportIds);
  const mediaMap = await getPrimaryMediaMap(c.env, reportIds);
  const items = rows.map((x:any)=>({ report: shapeReport(x.reports, byId.get(x.reports?.category_id)||null, supportMap.get(x.report_id)||0, mediaMap.get(x.report_id)||[], true, false), created_at: x.created_at }));
  return c.json(items);
});

api.get("/notifications", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const r = await sbFetch(c.env, "notifications", { query: { select: "*", user_id: `eq.${a.id}`, order: "created_at.desc", limit: "100" } });
  if (!r.res.ok) return jsonError("Failed to load notifications", 500);
  return c.json(r.data || []);
});

api.post("/notifications/:id/read", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  const r = await sbFetch(c.env, `notifications?id=eq.${id}&user_id=eq.${a.id}`, { method: "PATCH", prefer: "return=representation", json: { is_read: true } });
  if (!r.res.ok) return jsonError("Failed to update notification", 500);
  const row = Array.isArray(r.data) ? r.data[0] : r.data;
  if (!row) return jsonError("Notification not found", 404);
  return c.json(row);
});

api.post("/notifications/read-all", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const r = await sbFetch(c.env, `notifications?user_id=eq.${a.id}&is_read=eq.false`, { method: "PATCH", prefer: "return=minimal", json: { is_read: true } });
  if (!r.res.ok) return jsonError("Failed to update notifications", 500);
  return c.json({ ok: true });
});

api.get("/analytics/public", async (c) => {
  const reports = await sbFetch(c.env, "reports", { query: { select: "id,status,category_id,created_at", order: "created_at.desc", limit: "1000" } });
  const rows = Array.isArray(reports.data) ? reports.data : [];
  const { list: cats } = await getCategoryMap(c.env);
  const byStatus: Record<string, number> = {};
  const byCatCount: Record<string, number> = {};
  for (const r of rows) { byStatus[r.status] = (byStatus[r.status]||0)+1; byCatCount[r.category_id] = (byCatCount[r.category_id]||0)+1; }
  const byCategory = cats.map((cat:any)=>({ category_id: cat.id, name: cat.name, slug: cat.slug, count: byCatCount[cat.id]||0 }))
    .filter((x:any)=>x.count>0).sort((a:any,b:any)=>b.count-a.count || a.name.localeCompare(b.name));
  const recent = rows.slice(0,8);
  // shape recent minimal
  const catById = new Map(cats.map((c:any)=>[c.id,c]));
  const recentItems = recent.map((r:any)=>({ ...r, category: catById.get(r.category_id)||null, support_count:0, media:[], updates:[] }));
  return c.json({ total_reports: rows.length, by_status: byStatus, by_category: byCategory, recent_reports: recentItems });
});

api.get("/reports", async (c) => {
  const page = asInt(c.req.query("page"), 1);
  const pageSize = Math.min(asInt(c.req.query("page_size"), 20), 100);
  const status = cleanStatus(c.req.query("status"));
  const categoryIdRaw = (c.req.query("category_id") || "").trim();
  const categoryId = isUuid(categoryIdRaw) ? categoryIdRaw : "";
  const q = cleanQ(c.req.query("q"));
  const sort = c.req.query("sort") || "newest";
  const query: Record<string,string> = { select: "*", limit: String(pageSize), offset: String((page-1)*pageSize) };
  if (status) query.status = `eq.${status}`;
  if (categoryId) query.category_id = `eq.${categoryId}`;
  if (q) query.or = `(title.ilike.*${q}*,description.ilike.*${q}*,location_label.ilike.*${q}*)`;
  if (sort === "oldest") query.order = "created_at.asc";
  else if (sort === "most_supported") query.order = "created_at.desc"; // fallback; support sort handled below
  else query.order = "created_at.desc";
  const r = await sbFetch(c.env, "reports", { query, headers: { Prefer: "count=exact" } as any });
  if (!r.res.ok) return jsonError("Failed to load reports", 500);
  let rows = Array.isArray(r.data) ? r.data : [];
  const total = Number(r.res.headers.get("content-range")?.split("/")?.[1] || rows.length);
  const { byId } = await getCategoryMap(c.env);
  const supportMap = await getSupportCountMap(c.env, rows.map((x:any)=>x.id));
  const mediaMap = await getPrimaryMediaMap(c.env, rows.map((x:any)=>x.id));
  let items = rows.map((row:any)=>shapeReport(row, byId.get(row.category_id)||null, supportMap.get(row.id)||0, mediaMap.get(row.id)||[]));
  if (sort === "most_supported") items.sort((a:any,b:any)=>(b.support_count-a.support_count) || (new Date(b.created_at).getTime()-new Date(a.created_at).getTime()));
  return c.json({ items, pagination: pageMeta(total,page,pageSize) });
});

api.get("/reports/map", async (c) => {
  const minLat = Number(c.req.query("min_lat")); const maxLat = Number(c.req.query("max_lat"));
  const minLng = Number(c.req.query("min_lng")); const maxLng = Number(c.req.query("max_lng"));
  const status = cleanStatus(c.req.query("status")); const categoryIdRaw = (c.req.query("category_id")||"").trim(); const categoryId = isUuid(categoryIdRaw) ? categoryIdRaw : "";
  const query: Record<string,string> = { select: "*", limit: "300", order: "created_at.desc" };
  if (Number.isFinite(minLat)) query["latitude"] = `gte.${minLat}`;
  if (Number.isFinite(maxLat)) query["latitude"] = (query["latitude"] ? `${query["latitude"]},lte.${maxLat}` : `lte.${maxLat}`);
  // PostgREST can't combine same key twice easily; do simple filters
  const url = new URL(c.env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/reports");
  url.searchParams.set("select","*"); url.searchParams.set("limit","300"); url.searchParams.set("order","created_at.desc");
  if (Number.isFinite(minLat)) url.searchParams.append("latitude","gte."+minLat);
  if (Number.isFinite(maxLat)) url.searchParams.append("latitude","lte."+maxLat);
  if (Number.isFinite(minLng)) url.searchParams.append("longitude","gte."+minLng);
  if (Number.isFinite(maxLng)) url.searchParams.append("longitude","lte."+maxLng);
  if (status) url.searchParams.set("status", `eq.${status}`);
  if (categoryId) url.searchParams.set("category_id", `eq.${categoryId}`);
  const res = await fetch(url.toString(), { headers: sbHeaders(c.env) });
  const rows = res.ok ? await res.json() : [];
  const { byId } = await getCategoryMap(c.env);
  const list = (Array.isArray(rows)?rows:[]).map((row:any)=>shapeReport(row, byId.get(row.category_id)||null, 0, []));
  return c.json(list);
});

api.post("/reports", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const body = await c.req.json().catch(()=>null) as any;
  if (!body) return jsonError("Invalid JSON", 400);
  const title = String(body.title || "").trim();
  const description = String(body.description || "").trim();
  const category_id = String(body.category_id || "").trim();
  const latitude = Number(body.latitude); const longitude = Number(body.longitude);
  const location_label = body.location_label ? String(body.location_label).trim().slice(0,180) : null;
  if (title.length < 8 || title.length > 160) return jsonError("Title must be 8-160 characters", 400);
  if (description.length < 20 || description.length > 5000) return jsonError("Description must be 20-5000 characters", 400);
  if (!isUuid(category_id)) return jsonError("Valid category is required", 400);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return jsonError("Valid location is required", 400);
  const cat = await sbFetch(c.env, "categories", { query: { id: `eq.${category_id}`, select: "id" } });
  if (!cat.res.ok || !Array.isArray(cat.data) || !cat.data[0]) return jsonError("Invalid category_id", 400);
  const nowIso = new Date().toISOString();
  const ins = await sbFetch(c.env, "reports", { method: "POST", prefer: "return=representation", json: {
    id: crypto.randomUUID(), user_id: a.id, category_id, title, description, status: "submitted",
    latitude, longitude, location_label, is_demo: false,
    created_at: nowIso, updated_at: nowIso,
  }});
  if (!ins.res.ok) return jsonError("Failed to create report", 500);
  const report = Array.isArray(ins.data) ? ins.data[0] : ins.data;
  // initial update
  await sbFetch(c.env, "report_updates", { method: "POST", prefer: "return=minimal", json: { id: crypto.randomUUID(), report_id: report.id, actor_id: a.id, status: "submitted", note_public: "Report submitted.", created_at: new Date().toISOString() } });
  // compute relations (deterministic)
  await computeAndStoreRelations(c.env, report.id).catch(()=>{});
  return c.json(report);
});

api.get("/reports/:id", async (c) => {
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  const r = await sbFetch(c.env, "reports", { query: { id: `eq.${id}`, select: "*" } });
  if (!r.res.ok || !Array.isArray(r.data) || !r.data[0]) return jsonError("Report not found", 404);
  const row = r.data[0];
  const { byId } = await getCategoryMap(c.env);
  const media = await sbFetch(c.env, "report_media", { query: { report_id: `eq.${id}`, select: "*", order: "is_primary.desc,created_at.asc" } });
  const updates = await sbFetch(c.env, "report_updates", { query: { report_id: `eq.${id}`, select: "*", order: "created_at.desc" } });
  const supports = await sbFetch(c.env, "report_supports", { query: { report_id: `eq.${id}`, select: "report_id" }, headers: { Prefer: "count=exact" } as any });
  const supportCount = Number(supports.res.headers.get("content-range")?.split("/")?.[1] || (Array.isArray(supports.data)?supports.data.length:0));
  let followed=false, supported=false;
  const authz = c.req.header("authorization");
  if (authz) {
    const a = await requireAuth(c);
    if (!(a instanceof Response)) {
      const f = await sbFetch(c.env, "report_follows", { query: { report_id: `eq.${id}`, user_id: `eq.${a.id}`, select: "report_id" } });
      followed = !!(Array.isArray(f.data) && f.data[0]);
      const s = await sbFetch(c.env, "report_supports", { query: { report_id: `eq.${id}`, user_id: `eq.${a.id}`, select: "report_id" } });
      supported = !!(Array.isArray(s.data) && s.data[0]);
    }
  }
  return c.json(shapeReport(row, byId.get(row.category_id)||null, supportCount, Array.isArray(media.data)?media.data:[], followed, supported, Array.isArray(updates.data)?updates.data:[]));
});

api.get("/reports/:id/support", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  const s = await sbFetch(c.env, "report_supports", { query: { report_id: `eq.${id}`, user_id: `eq.${a.id}`, select: "report_id" } });
  const count = await sbFetch(c.env, "report_supports", { query: { report_id: `eq.${id}`, select: "report_id" }, headers: { Prefer: "count=exact" } as any });
  const supportCount = Number(count.res.headers.get("content-range")?.split("/")?.[1] || (Array.isArray(count.data)?count.data.length:0));
  return c.json({ supported: !!(Array.isArray(s.data) && s.data[0]), support_count: supportCount });
});

api.post("/reports/:id/support", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  const existing = await sbFetch(c.env, "report_supports", { query: { report_id: `eq.${id}`, user_id: `eq.${a.id}`, select: "report_id" } });
  if (Array.isArray(existing.data) && existing.data[0]) {
    await sbFetch(c.env, `report_supports?report_id=eq.${id}&user_id=eq.${a.id}`, { method: "DELETE" });
  } else {
    await sbFetch(c.env, "report_supports", { method: "POST", prefer: "return=minimal", json: { id: crypto.randomUUID(), report_id: id, user_id: a.id, created_at: new Date().toISOString() } });
  }
  const count = await sbFetch(c.env, "report_supports", { query: { report_id: `eq.${id}`, select: "report_id" }, headers: { Prefer: "count=exact" } as any });
  const supportCount = Number(count.res.headers.get("content-range")?.split("/")?.[1] || (Array.isArray(count.data)?count.data.length:0));
  const now = await sbFetch(c.env, "report_supports", { query: { report_id: `eq.${id}`, user_id: `eq.${a.id}`, select: "report_id" } });
  return c.json({ supported: !!(Array.isArray(now.data) && now.data[0]), support_count: supportCount });
});

api.post("/reports/:id/follow", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  const existing = await sbFetch(c.env, "report_follows", { query: { report_id: `eq.${id}`, user_id: `eq.${a.id}`, select: "report_id" } });
  if (!(Array.isArray(existing.data) && existing.data[0])) {
    await sbFetch(c.env, "report_follows", { method: "POST", prefer: "return=minimal", json: { id: crypto.randomUUID(), report_id: id, user_id: a.id, created_at: new Date().toISOString() } });
  }
  return c.json({ following: true });
});

api.delete("/reports/:id/follow", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  await sbFetch(c.env, `report_follows?report_id=eq.${id}&user_id=eq.${a.id}`, { method: "DELETE" });
  return c.json({ following: false });
});

function tokenize(s: string) {
  return (s.toLowerCase().match(/[a-z0-9]+/g) || []).filter(w => w.length > 2);
}
function scoreRelation(a:any,b:any){
  const km = haversineKm(Number(a.latitude),Number(a.longitude),Number(b.latitude),Number(b.longitude));
  let geo = 0; if (km <= 0.5) geo=40; else if (km<=2) geo=28; else if (km<=10) geo=16; else if (km<=30) geo=6;
  const cat = a.category_id === b.category_id ? 35 : 0;
  const ta = new Set(tokenize(`${a.title} ${a.description||''}`));
  const tb = new Set(tokenize(`${b.title} ${b.description||''}`));
  let overlap = 0; for (const t of ta) if (tb.has(t)) overlap++;
  const kw = Math.min(25, overlap * 5);
  const score = Math.min(100, geo+cat+kw);
  const reasons:any = { distance_km: Math.round(km*100)/100, same_category: a.category_id===b.category_id, shared_keywords: overlap, score_breakdown:{geo,category:cat,keywords:kw} };
  return { score, reasons };
}

async function computeAndStoreRelations(env: Env, reportId: string) {
  const one = await sbFetch(env, "reports", { query: { id: `eq.${reportId}`, select: "*" } });
  if (!one.res.ok || !Array.isArray(one.data) || !one.data[0]) return;
  const report = one.data[0];
  const others = await sbFetch(env, "reports", { query: { select: "*", id: `neq.${reportId}`, limit: "200", order: "created_at.desc" } });
  const rows = Array.isArray(others.data) ? others.data : [];
  for (const other of rows) {
    const { score, reasons } = scoreRelation(report, other);
    if (score < 40) continue;
    const aId = report.id < other.id ? report.id : other.id;
    const bId = report.id < other.id ? other.id : report.id;
    const existing = await sbFetch(env, "report_relations", { query: { report_a_id: `eq.${aId}`, report_b_id: `eq.${bId}`, select: "id,review_status" } });
    if (Array.isArray(existing.data) && existing.data[0]) {
      await sbFetch(env, `report_relations?id=eq.${existing.data[0].id}`, { method:"PATCH", prefer:"return=minimal", json:{ similarity_score: score, reason: reasons } });
    } else {
      await sbFetch(env, "report_relations", { method:"POST", prefer:"return=minimal", json:{ id: crypto.randomUUID(), report_a_id: aId, report_b_id: bId, similarity_score: score, reason: reasons, review_status:"pending", created_at: new Date().toISOString() } });
    }
  }
}

api.get("/intelligence/reports/:id/related", async (c) => {
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  const rel = await sbFetch(c.env, "report_relations", { query: { or: `(report_a_id.eq.${id},report_b_id.eq.${id})`, select: "*", order: "similarity_score.desc", limit: "20" } });
  const rows = Array.isArray(rel.data) ? rel.data : [];
  const { byId } = await getCategoryMap(c.env);
  const out:any[] = [];
  for (const r of rows) {
    const otherId = r.report_a_id === id ? r.report_b_id : r.report_a_id;
    const rr = await sbFetch(c.env, "reports", { query: { id:`eq.${otherId}`, select:"*" } });
    const other = Array.isArray(rr.data) ? rr.data[0] : null;
    if (!other) continue;
    const reason = r.reason || {};
    const bd = reason.score_breakdown || {};
    const text = `Distance ${reason.distance_km ?? "?"}km; same category: ${reason.same_category ? "yes":"no"}; shared keywords: ${reason.shared_keywords ?? 0}.`;
    out.push({ relation_id:r.id, report: shapeReport(other, byId.get(other.category_id)||null, 0, []), similarity_score: r.similarity_score, score_breakdown: bd, reason_text: text, review_status: r.review_status||"pending" });
  }
  return c.json(out);
});

api.post("/intelligence/reports/:id/related/refresh", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  if (!["moderator","admin"].includes(a.role)) return jsonError("Insufficient permissions", 403);
  const rid = c.req.param("id"); if (!isUuid(rid)) return jsonError("Invalid id", 400);
  await computeAndStoreRelations(c.env, rid);
  return c.json({ ok: true });
});

api.post("/reports/:id/media", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  const reportId = c.req.param("id");
  if (!isUuid(reportId)) return jsonError("Invalid id", 400);
  const reportRes = await sbFetch(c.env, "reports", { query: { id:`eq.${reportId}`, select:"id,user_id" } });
  const report = Array.isArray(reportRes.data) ? reportRes.data[0] : null;
  if (!report) return jsonError("Report not found", 404);
  if (report.user_id !== a.id && !["admin","moderator"].includes(a.role)) return jsonError("Insufficient permissions", 403);
  const form = await c.req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError("File is required", 400);
  const allowed = ["image/jpeg","image/png","image/webp"];
  const declared = (file.type || "").toLowerCase();
  if (!allowed.includes(declared)) return jsonError("Unsupported image type. Use JPEG, PNG, or WEBP.", 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!bytes.length) return jsonError("Empty file", 400);
  if (bytes.length > 5*1024*1024) return jsonError("Image too large (max 5MB)", 400);
  const sig = Array.from(bytes.slice(0,12));
  const sniffed = (sig[0]===0xff && sig[1]===0xd8 && sig[2]===0xff) ? "image/jpeg"
    : (sig[0]===0x89 && sig[1]===0x50 && sig[2]===0x4e && sig[3]===0x47) ? "image/png"
    : (sig[0]===0x52 && sig[1]===0x49 && sig[2]===0x46 && sig[3]===0x46 && sig[8]===0x57 && sig[9]===0x45 && sig[10]===0x42 && sig[11]===0x50) ? "image/webp"
    : null;
  if (!sniffed || sniffed !== declared) return jsonError("File content type does not match image signature.", 400);
  const ext = sniffed === "image/jpeg" ? "jpg" : sniffed === "image/png" ? "png" : "webp";
  const path = `reports/${reportId}/${crypto.randomUUID().replace(/-/g,"")}.${ext}`;
  const bucket = c.env.SUPABASE_STORAGE_BUCKET || "report-media";
  const base = c.env.SUPABASE_URL.replace(/\/$/, "");
  const uploadUrl = `${base}/storage/v1/object/${bucket}/${path}`;
  const up = await fetch(uploadUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.env.SUPABASE_SERVICE_ROLE_KEY}`, apikey: c.env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": file.type, "x-upsert":"false" },
    body: bytes,
  });
  if (!up.ok) return jsonError(`Storage upload failed (${up.status})`, 502);
  const publicUrl = `${base}/storage/v1/object/public/${bucket}/${path}`;
  const ins = await sbFetch(c.env, "report_media", { method:"POST", prefer:"return=representation", json: {
    id: crypto.randomUUID(), report_id: reportId, storage_path: path, public_url: publicUrl, mime_type: sniffed, size_bytes: bytes.length, is_primary: true, created_at: new Date().toISOString()
  }});
  if (!ins.res.ok) return jsonError("Failed to save media record", 500);
  const row = Array.isArray(ins.data) ? ins.data[0] : ins.data;
  return c.json(row);
});

function canTransition(from:string,to:string){
  const allowed: Record<string,string[]> = {
    submitted:["under_review","rejected"],
    under_review:["verified","rejected"],
    verified:["in_progress","rejected"],
    in_progress:["resolved","rejected"],
    resolved:[],
    rejected:[],
  };
  return (allowed[from]||[]).includes(to);
}

api.get("/admin/reports", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  if (!["moderator","admin"].includes(a.role)) return jsonError("Insufficient permissions", 403);
  const page = asInt(c.req.query("page"), 1); const pageSize = Math.min(asInt(c.req.query("page_size"), 30), 100);
  const status = cleanStatus(c.req.query("status")); const q = cleanQ(c.req.query("q"));
  const url = new URL(c.env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/reports");
  url.searchParams.set("select","*"); url.searchParams.set("order","created_at.desc");
  url.searchParams.set("limit", String(pageSize)); url.searchParams.set("offset", String((page-1)*pageSize));
  if (status) url.searchParams.set("status", `eq.${status}`);
  if (q) url.searchParams.set("or", `(title.ilike.*${q}*,description.ilike.*${q}*,location_label.ilike.*${q}*)`);
  const res = await fetch(url.toString(), { headers: { ...sbHeaders(c.env), Prefer: "count=exact" } });
  const rows = res.ok ? await res.json() : [];
  const total = Number(res.headers.get("content-range")?.split("/")?.[1] || (Array.isArray(rows)?rows.length:0));
  const { byId } = await getCategoryMap(c.env);
  const supportMap = await getSupportCountMap(c.env, (Array.isArray(rows)?rows:[]).map((x:any)=>x.id));
  const mediaMap = await getPrimaryMediaMap(c.env, (Array.isArray(rows)?rows:[]).map((x:any)=>x.id));
  const items = (Array.isArray(rows)?rows:[]).map((row:any)=>shapeReport(row, byId.get(row.category_id)||null, supportMap.get(row.id)||0, mediaMap.get(row.id)||[]));
  return c.json({ items, pagination: pageMeta(total,page,pageSize) });
});

api.patch("/admin/reports/:id/status", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  if (!["moderator","admin"].includes(a.role)) return jsonError("Insufficient permissions", 403);
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  const body:any = await c.req.json().catch(()=>({}));
  const to = String(body.status || "");
  if (!canTransition("", to) && !["submitted","under_review","verified","in_progress","resolved","rejected"].includes(to)) return jsonError("Invalid status", 400);
  const curRes = await sbFetch(c.env, "reports", { query: { id:`eq.${id}`, select:"*" } });
  const report = Array.isArray(curRes.data) ? curRes.data[0] : null;
  if (!report) return jsonError("Report not found", 404);
  if (!canTransition(report.status, to)) return jsonError(`Invalid status transition: ${report.status} -> ${to}`, 400);
  const nowIso = new Date().toISOString();
  const patch: any = { status: to, updated_at: nowIso };
  if (to === 'verified') patch.verified_at = nowIso;
  if (to === 'resolved') patch.resolved_at = nowIso;
  const upd = await sbFetch(c.env, `reports?id=eq.${id}`, { method:"PATCH", prefer:"return=representation", json: patch });
  if (!upd.res.ok) return jsonError("Failed to update report", 500);
  const updated = Array.isArray(upd.data) ? upd.data[0] : upd.data;
  const note = body.note_public ? String(body.note_public).slice(0,500) : `Status changed to ${to}.`;
  await sbFetch(c.env, "report_updates", { method:"POST", prefer:"return=minimal", json: { id: crypto.randomUUID(), report_id:id, actor_id:a.id, status: to, note_public: note, created_at: new Date().toISOString() } });
  await sbFetch(c.env, "moderation_logs", { method:"POST", prefer:"return=minimal", json: { id: crypto.randomUUID(), actor_id:a.id, report_id:id, action:"status_change", previous_value: report.status, new_value: to, note_private: body.note_private ? String(body.note_private).slice(0,500) : null, created_at: new Date().toISOString() } });
  // notifications: reporter + followers
  const title = `Report status updated: ${to.replace("_"," ")}`;
  const msg = body.note_public ? String(body.note_public).slice(0,500) : `Your report status is now ${to.replace("_"," ")}.`;
  const notifs:any[] = [];
  const nowN = new Date().toISOString();
  if (report.user_id) notifs.push({ id: crypto.randomUUID(), user_id: report.user_id, report_id:id, type:"report_status_changed", title, body: msg, is_read:false, created_at: nowN });
  const followers = await sbFetch(c.env, "report_follows", { query: { report_id:`eq.${id}`, select:"user_id" } });
  for (const f of (Array.isArray(followers.data)?followers.data:[])) {
    if (f.user_id !== report.user_id) notifs.push({ id: crypto.randomUUID(), user_id:f.user_id, report_id:id, type:"report_status_changed", title, body: msg, is_read:false, created_at: nowN });
  }
  if (notifs.length) await sbFetch(c.env, "notifications", { method:"POST", prefer:"return=minimal", json: notifs });
  return c.json(updated);
});

api.get("/admin/users", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  if (a.role !== "admin") return jsonError("Insufficient permissions", 403);
  const r = await sbFetch(c.env, "profiles", { query: { select:"*", order:"created_at.desc", limit:"200" } });
  if (!r.res.ok) return jsonError("Failed to load users", 500);
  return c.json(r.data || []);
});

api.patch("/admin/users/:id", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  if (a.role !== "admin") return jsonError("Insufficient permissions", 403);
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  const body:any = await c.req.json().catch(()=>({}));
  const patch:any = {};
  if (body.role && ["citizen","moderator","admin"].includes(body.role)) patch.role = body.role;
  if (typeof body.is_active === "boolean") patch.is_active = body.is_active;
  const r = await sbFetch(c.env, `profiles?id=eq.${id}`, { method:"PATCH", prefer:"return=representation", json: patch });
  if (!r.res.ok) return jsonError("Failed to update user", 500);
  const row = Array.isArray(r.data) ? r.data[0] : r.data;
  if (!row) return jsonError("User not found", 404);
  await sbFetch(c.env, "moderation_logs", { method:"POST", prefer:"return=minimal", json: { id: crypto.randomUUID(), actor_id:a.id, target_user_id:id, action:"user_update", previous_value: null, new_value: JSON.stringify(patch), created_at: new Date().toISOString() } });
  return c.json(row);
});

api.get("/admin/moderation-logs", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  if (!["moderator","admin"].includes(a.role)) return jsonError("Insufficient permissions", 403);
  const r = await sbFetch(c.env, "moderation_logs", { query: { select:"*", order:"created_at.desc", limit:"200" } });
  if (!r.res.ok) return jsonError("Failed to load moderation logs", 500);
  return c.json(r.data || []);
});

api.get("/admin/relations", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  if (!["moderator","admin"].includes(a.role)) return jsonError("Insufficient permissions", 403);
  const r = await sbFetch(c.env, "report_relations", { query: { select:"*", order:"score.desc,created_at.desc", limit:"200" } });
  if (!r.res.ok) return jsonError("Failed to load relations", 500);
  const rows = Array.isArray(r.data)?r.data:[];
  const { byId } = await getCategoryMap(c.env);
  const out:any[] = [];
  for (const rel of rows) {
    const [l,h] = await Promise.all([
      sbFetch(c.env, "reports", { query:{ id:`eq.${rel.report_a_id}`, select:"*" } }),
      sbFetch(c.env, "reports", { query:{ id:`eq.${rel.report_b_id}`, select:"*" } }),
    ]);
    const low = Array.isArray(l.data)?l.data[0]:null; const high = Array.isArray(h.data)?h.data[0]:null;
    if (!low || !high) continue;
    out.push({ ...rel, review_status: rel.review_status, report_low: shapeReport(low, byId.get(low.category_id)||null), report_high: shapeReport(high, byId.get(high.category_id)||null) });
  }
  return c.json(out);
});

api.post("/admin/relations/:id/review", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  if (!["moderator","admin"].includes(a.role)) return jsonError("Insufficient permissions", 403);
  const id = c.req.param("id");
  if (!isUuid(id)) return jsonError("Invalid id", 400);
  const body:any = await c.req.json().catch(()=>({}));
  const review_status = String(body.review_status || "");
  if (!['pending','confirmed','dismissed'].includes(review_status)) return jsonError('Invalid review_status', 400);
  const r = await sbFetch(c.env, `report_relations?id=eq.${id}`, { method:"PATCH", prefer:"return=representation", json:{ review_status, reviewed_by: a.id, reviewed_at: new Date().toISOString() } });
  if (!r.res.ok) return jsonError("Failed to update relation", 500);
  const row = Array.isArray(r.data)?r.data[0]:r.data;
  if (!row) return jsonError('Relation not found', 404);
  return c.json({ ...row, review_status: row.review_status });
});

api.get("/analytics/admin/overview", async (c) => {
  const a = await requireAuth(c); if (a instanceof Response) return a;
  if (!["moderator","admin"].includes(a.role)) return jsonError("Insufficient permissions", 403);
  // reuse public aggregation
  const reports = await sbFetch(c.env, "reports", { query: { select: "id,status,category_id,created_at", order: "created_at.desc", limit: "1000" } });
  const rows = Array.isArray(reports.data) ? reports.data : [];
  const { list: cats } = await getCategoryMap(c.env);
  const byStatus: Record<string, number> = {};
  const byCatCount: Record<string, number> = {};
  for (const r of rows) { byStatus[r.status] = (byStatus[r.status]||0)+1; byCatCount[r.category_id] = (byCatCount[r.category_id]||0)+1; }
  const byCategory = cats.map((cat:any)=>({ category_id: cat.id, name: cat.name, slug: cat.slug, count: byCatCount[cat.id]||0 }))
    .filter((x:any)=>x.count>0).sort((a:any,b:any)=>b.count-a.count || a.name.localeCompare(b.name));
  const recent = rows.slice(0,8).map((r:any)=>({ ...r, category: cats.find((x:any)=>x.id===r.category_id)||null, support_count:0, media:[], updates:[] }));
  const logs = await sbFetch(c.env, "moderation_logs", { query: { select:"id", limit:"1" }, headers: { Prefer:"count=exact" } as any });
  const moderation_actions = Number(logs.res.headers.get("content-range")?.split("/")?.[1] || 0);
  return c.json({ total_reports: rows.length, by_status: byStatus, by_category: byCategory, recent_reports: recent, moderation_actions });
});

// mount
app.route("/api/v1", api);

// also support custom prefix
app.use("*", async (c, next) => { await next(); });

export default app;
