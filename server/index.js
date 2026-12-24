// Must be the first import: ESM runs imports before this file's body, so db.js
// would otherwise read SUPABASE_* before server/.env has been loaded.
import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

import volunteersRouter from "./routes/volunteers.js";
import volunteerAuthRouter from "./routes/volunteerAuth.js";
import onboardingRouter from "./routes/onboarding.js";
import mockSessionRouter from "./routes/mockSession.js";
import communityRouter from "./routes/community.js";
import videosRouter from "./routes/videos.js";
import workshopsRouter from "./routes/workshops.js";
import meetingRequestsRouter from "./routes/meetingRequests.js";
import chatsRouter from "./routes/chats.js";
import adminChatsRouter from "./routes/adminChats.js";
import adminRouter from "./routes/admin.js";
import settingsRouter from "./routes/settings.js";
import { mode } from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// Render (and Hostinger) put a proxy in front of this app, so without this
// req.ip is the proxy's address rather than the visitor's — which would make
// every IP in the consent audit trail identical and useless.
app.set("trust proxy", 1);

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", data_mode: mode });
});

app.use("/api/volunteers", volunteersRouter);
app.use("/api/volunteer-auth", volunteerAuthRouter);
app.use("/api/onboarding", onboardingRouter);
app.use("/api/mock-session", mockSessionRouter);
app.use("/api/community", communityRouter);
app.use("/api/videos", videosRouter);
app.use("/api/workshops", workshopsRouter);
app.use("/api/meeting-requests", meetingRequestsRouter);
app.use("/api/chats", chatsRouter);
app.use("/api/admin-chats", adminChatsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/settings", settingsRouter);

const clientDistPath = path.join(__dirname, "..", "client", "dist");

if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(clientDistPath, "index.html"));
  });
  console.log("Serving built frontend from client/dist alongside the API.");
} else {
  console.log("No client/dist found — running API-only. Run `npm run build` in client/ to serve the frontend from here too.");
}

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`\nTeen4Teen server running on http://localhost:${PORT}`);
  console.log(`Data mode: ${mode}${mode === "local-json" ? " (set SUPABASE_URL + SUPABASE_SERVICE_KEY in .env to switch to Supabase)" : ""}\n`);
});

// ── Global error handler ──────────────────────────────────────────────
app.use((err, req, res, next) => {
  // Supabase errors carry the useful part in details/hint/code, so log those too.
  console.error(`Request error on ${req.method} ${req.originalUrl}:`, err?.message || err,
    err?.details ? `| details: ${err.details}` : "", err?.hint ? `| hint: ${err.hint}` : "",
    err?.code ? `| code: ${err.code}` : "");
  if (res.headersSent) return next(err);
  // Garbled or oversized request bodies are the sender's fault (400/413), not a server error.
  if (err?.type === "entity.parse.failed") return res.status(400).json({ error: "That request couldn't be read. Please try again." });
  if (err?.type === "entity.too.large") return res.status(413).json({ error: "That submission is too large." });
  res.status(500).json({ error: "Something went wrong on our end. Please try again." });
});

// ── Process-level safety net ────────────────────────────────────────────
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("Uncaught exception:", err);
});