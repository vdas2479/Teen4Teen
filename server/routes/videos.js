import express from "express";
import * as db from "../db.js";
import { asyncHandler } from "../asyncHandler.js";
import { requireAdmin } from "../adminAuth.js";

const router = express.Router();

router.get("/", asyncHandler(async (req, res) => {
  const filters = req.query.tag ? { category_tag: req.query.tag } : {};
  const videos = await db.list("videos", filters);
  res.json({ videos: videos.filter(v => v.is_visible !== false) });
}));

const VIDEO_FIELDS = ["youtube_url", "title", "creator", "description", "category_tag", "is_visible"];
// Added after launch, so older databases may not have it yet.
const OPTIONAL_VIDEO_COLUMNS = ["creator"];

// Keeps only known video fields, trimming text values.
function cleanVideo(body) {
  const out = {};
  for (const key of VIDEO_FIELDS) {
    if (key in body) out[key] = typeof body[key] === "string" ? body[key].trim() : body[key];
  }
  return out;
}

router.post("/", requireAdmin, asyncHandler(async (req, res) => {
  const fields = cleanVideo(req.body);
  if (!fields.youtube_url || !fields.title) return res.status(400).json({ error: "YouTube URL and title are required." });
  const video = await db.insert("videos", { category_tag: "General", ...fields, is_visible: true },
    { optionalColumns: OPTIONAL_VIDEO_COLUMNS });
  res.status(201).json({ video });
}));

router.patch("/:id", requireAdmin, asyncHandler(async (req, res) => {
  const fields = cleanVideo(req.body);
  if ("youtube_url" in fields && !fields.youtube_url) return res.status(400).json({ error: "YouTube URL can't be empty." });
  if ("title" in fields && !fields.title) return res.status(400).json({ error: "Title can't be empty." });
  const updated = await db.update("videos", req.params.id, fields, { optionalColumns: OPTIONAL_VIDEO_COLUMNS });
  if (!updated) return res.status(404).json({ error: "Video not found." });
  res.json({ video: updated });
}));

router.delete("/:id", requireAdmin, asyncHandler(async (req, res) => {
  await db.remove("videos", req.params.id);
  res.json({ deleted: true });
}));

export default router;