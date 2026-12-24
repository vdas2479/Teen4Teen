import crypto from "crypto";
import * as db from "./db.js";
import { supabase } from "./db.js";
import { asyncHandler } from "./asyncHandler.js";

const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;

// Returns the primary admin's email/password from env vars (dev defaults only outside production).
export function getPrimaryAdminCredentials() {
  const prod = process.env.NODE_ENV === "production";
  const email = process.env.ADMIN_EMAIL || process.env.DEV_ADMIN_EMAIL || (prod ? "" : "midge2100@gmail.com");
  const password = process.env.ADMIN_PASSWORD || process.env.DEV_ADMIN_PASSWORD || (prod ? "" : "teen4teen");
  return { email: email.trim().toLowerCase(), password };
}

// Derives the signing secret for primary-admin sessions; changing the admin password invalidates every session.
function sessionSecret() {
  const { email, password } = getPrimaryAdminCredentials();
  return crypto.createHash("sha256")
    .update(`t4t-admin-session|${process.env.ADMIN_SESSION_SECRET || ""}|${email}|${password}`)
    .digest();
}

// Signs an expiry time so the token can be checked without server memory.
function sign(expiresAt) {
  return crypto.createHmac("sha256", sessionSecret()).update(`primary.${expiresAt}`).digest("hex");
}

// Issues a signed, self-expiring session token for the primary admin.
// Signed rather than stored in memory, so it survives Render restarts and redeploys.
export function createAdminSession() {
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_MS;
  return `p.${expiresAt}.${sign(expiresAt)}`;
}

// True if the token is a correctly signed, unexpired primary-admin session.
function isValidPrimarySession(token) {
  const m = /^p\.(\d+)\.([0-9a-f]{64})$/.exec(token);
  if (!m) return false;
  const expiresAt = Number(m[1]);
  if (!(expiresAt > Date.now())) return false;
  const { email, password } = getPrimaryAdminCredentials();
  if (!email || !password) return false;
  const a = Buffer.from(m[2], "hex");
  const b = Buffer.from(sign(expiresAt), "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Reject requests unless their bearer token belongs to an active, authorized admin.
export const requireAdmin = asyncHandler(async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return res.status(401).json({ error: "Admin authentication required." });
  if (isValidPrimarySession(token)) return next();
  if (token.startsWith("p.") || !supabase) {
    return res.status(401).json({ error: "Admin session is invalid or expired." });
  }

  const { data, error } = await supabase.auth.getUser(token);
  const email = data?.user?.email?.trim().toLowerCase();
  if (error || !email) return res.status(401).json({ error: "Admin session is invalid or expired." });

  const admins = await db.list("admins");
  if (!admins.some(admin => admin.email?.trim().toLowerCase() === email)) {
    return res.status(403).json({ error: "This account is not authorized as an admin." });
  }

  next();
});
