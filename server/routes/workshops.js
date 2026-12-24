import express from "express";
import * as db from "../db.js";
import { asyncHandler } from "../asyncHandler.js";
import { requireAdmin } from "../adminAuth.js";
import { directImageUrl } from "../imageUrl.js";

const router = express.Router();

router.get("/", asyncHandler(async (req, res) => {
  const workshops = await db.list("workshops");
  res.json({ workshops: workshops.filter(w => w.is_visible !== false) });
}));

const WORKSHOP_FIELDS = ["title", "date", "time", "format", "location_or_link", "description", "flyer_url", "is_visible"];
// Added after launch, so older databases may not have them yet.
const OPTIONAL_WORKSHOP_COLUMNS = ["flyer_url"];

// Keeps only known workshop fields and turns blank date/time into null
// (the database's date/time columns reject an empty string).
function cleanWorkshop(body) {
  const out = {};
  for (const key of WORKSHOP_FIELDS) {
    if (!(key in body)) continue;
    const val = typeof body[key] === "string" ? body[key].trim() : body[key];
    out[key] = (key === "date" || key === "time") && !val ? null : val;
  }
  if (out.flyer_url) out.flyer_url = directImageUrl(out.flyer_url);
  return out;
}

router.post("/", requireAdmin, asyncHandler(async (req, res) => {
  const fields = cleanWorkshop(req.body);
  if (!fields.title || !fields.date) return res.status(400).json({ error: "Title and date are required." });
  const workshop = await db.insert("workshops", { format: "virtual", ...fields, is_visible: true },
    { optionalColumns: OPTIONAL_WORKSHOP_COLUMNS });
  res.status(201).json({ workshop });
}));

router.patch("/:id", requireAdmin, asyncHandler(async (req, res) => {
  const fields = cleanWorkshop(req.body);
  if ("title" in fields && !fields.title) return res.status(400).json({ error: "Title can't be empty." });
  if ("date" in fields && !fields.date) return res.status(400).json({ error: "Date can't be empty." });
  const updated = await db.update("workshops", req.params.id, fields, { optionalColumns: OPTIONAL_WORKSHOP_COLUMNS });
  if (!updated) return res.status(404).json({ error: "Workshop not found." });
  res.json({ workshop: updated });
}));

router.delete("/:id", requireAdmin, asyncHandler(async (req, res) => {
  await db.remove("workshops", req.params.id);
  const rsvps = await db.list("workshop_rsvps", { workshop_id: req.params.id });
  for (const r of rsvps) await db.remove("workshop_rsvps", r.id);
  res.json({ deleted: true });
}));

router.post("/:id/rsvp", asyncHandler(async (req, res) => {
  const { name, email } = req.body;
  if (!name || !email) return res.status(400).json({ error: "Name and email are required." });
  const workshop = await db.getOne("workshops", req.params.id);
  if (!workshop) return res.status(404).json({ error: "Workshop not found." });
  const existing = await db.list("workshop_rsvps", { workshop_id: req.params.id });
  if (existing.find(r => r.email === email)) {
    return res.status(409).json({ error: "You've already registered for this workshop." });
  }
  const rsvp = await db.insert("workshop_rsvps", { workshop_id: req.params.id, name, email });
  res.status(201).json({ rsvp });
}));

router.get("/:id/rsvps", requireAdmin, asyncHandler(async (req, res) => {
  const rsvps = await db.list("workshop_rsvps", { workshop_id: req.params.id });
  res.json({ rsvps, count: rsvps.length });
}));

export default router;