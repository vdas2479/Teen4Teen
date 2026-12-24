import express from "express";
import * as db from "../db.js";
import { supabase } from "../db.js";
import { asyncHandler } from "../asyncHandler.js";
import { createAdminSession, requireAdmin, getPrimaryAdminCredentials } from "../adminAuth.js";

const router = express.Router();

// ─────────────────────────────────────────────────────────────────────────
// Admin login.
//
// There are TWO ways to be an admin, and they are checked in this order:
//
//   1. The PRIMARY ADMIN ACCOUNT, configured via env vars (or the defaults
//      below). This is checked FIRST, on purpose, and works whether or not
//      Supabase is configured. Previously this was only reachable when
//      Supabase was NOT configured, which meant that as soon as Supabase
//      env vars were added (e.g. on Render) the primary admin was locked
//      out entirely. Do not move this below the Supabase block.
//
//   2. ADDITIONAL ADMINS stored in Supabase Auth, used only when Supabase
//      is configured and the credentials did not match the primary admin.
//
// Both paths return 401 with the same message on failure, so this does not
// leak which emails exist.
// ─────────────────────────────────────────────────────────────────────────
router.post("/login", asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const invalid = { error: "Invalid email or password." };

  if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
    return res.status(401).json(invalid);
  }

  // ── 1. Primary admin account ───────────────────────────────────────────
  // Override on the host (Render → Environment) with ADMIN_EMAIL /
  // ADMIN_PASSWORD. DEV_ADMIN_* are the older names, still honoured.
  const { email: adminEmail, password: adminPassword } = getPrimaryAdminCredentials();

  const emailMatches = Boolean(adminEmail && adminPassword) &&
    email.trim().toLowerCase() === adminEmail;
  if (emailMatches && password === adminPassword) {
    return res.json({ token: createAdminSession(), email: adminEmail });
  }

  // ── 2. Supabase Auth admins ────────────────────────────────────────────
  if (supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data?.session) return res.status(401).json(invalid);
    const admins = await db.list("admins");
    const isAdmin = admins.some(admin => admin.email?.trim().toLowerCase() === data.user.email?.trim().toLowerCase());
    if (!isAdmin) return res.status(401).json(invalid);
    return res.json({ token: data.session.access_token, email: data.user.email });
  }

  return res.status(401).json(invalid);
}));

router.get("/overview", requireAdmin, asyncHandler(async (req, res) => {
  const [volunteers, requests, posts] = await Promise.all([
    db.list("volunteers"),
    db.list("meeting_requests"),
    db.list("community_posts")
  ]);

  res.json({
    pending_applications: volunteers.filter(v => v.status === "Pending").length,
    new_meeting_requests: requests.filter(r => r.status === "New").length,
    flagged_posts: posts.filter(p => (p.flag_count || 0) > 0).length,
    total_volunteers: volunteers.length
  });
}));

// Tables the app reads/writes; the system check counts rows in each.
const CHECK_TABLES = [
  "volunteers", "onboarding_progress", "meeting_requests", "community_posts", "chats",
  "chat_messages", "volunteer_admin_chats", "volunteer_admin_messages", "consent_records",
  "videos", "workshops", "workshop_rsvps", "admins", "site_settings"
];

// Works out which kind of Supabase key is configured (never returns the key itself).
function supabaseKeyKind() {
  const key = (process.env.SUPABASE_SERVICE_KEY || "").trim();
  if (!key) return "none";
  if (key.startsWith("sb_secret_")) return "secret";
  if (key.startsWith("sb_publishable_")) return "public";
  try {
    const payload = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8"));
    if (payload.role === "service_role") return "secret";
    if (payload.role === "anon") return "public";
  } catch { /* not a JWT */ }
  return "unknown";
}

// Admin-only health report: where data lives, which key is used, and row counts per table,
// with plain-English warnings so problems can be diagnosed from the dashboard.
router.get("/diagnostics", requireAdmin, asyncHandler(async (req, res) => {
  const keyKind = supabase ? supabaseKeyKind() : "none";
  const tables = [];
  for (const name of CHECK_TABLES) {
    if (supabase) {
      // Fetch one row rather than head:true — HEAD requests hide "table missing" errors.
      const { count, error } = await supabase.from(name).select("*", { count: "exact" }).limit(1);
      tables.push(error
        ? { name, ok: false, error: error.message || error.code || "Unknown error" }
        : { name, ok: true, count: count ?? 0 });
    } else {
      try {
        const rows = await db.list(name);
        tables.push({ name, ok: true, count: Array.isArray(rows) ? rows.length : 0 });
      } catch (e) {
        tables.push({ name, ok: false, error: e.message });
      }
    }
  }

  const warnings = [];
  if (db.mode === "local-json" && process.env.NODE_ENV === "production") {
    warnings.push("The site is NOT connected to Supabase. Data is being kept in a temporary file on Render, which is wiped every time the site redeploys or wakes up from sleep — that's why volunteers and requests disappear. Fix: in Render → Environment, add SUPABASE_URL and SUPABASE_SERVICE_KEY.");
  }
  if (keyKind === "public") {
    warnings.push("SUPABASE_SERVICE_KEY is set to the PUBLIC (anon/publishable) key. Supabase hides private tables like volunteers and meeting requests from that key, so the admin pages look empty. Fix: in Supabase → Project Settings → API Keys, copy the service_role / secret key into Render's SUPABASE_SERVICE_KEY.");
  }
  if (tables.some(t => !t.ok)) {
    warnings.push("Some tables are missing or unreadable (marked below). Fix: run supabase/catch_up.sql in the Supabase SQL Editor (safe to run again).");
  }

  res.json({
    data_mode: db.mode,
    node_env: process.env.NODE_ENV || "development",
    supabase_key_kind: keyKind,
    tables,
    warnings
  });
}));

export default router;