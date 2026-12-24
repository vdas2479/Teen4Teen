import express from "express";
import * as db from "../db.js";
import { asyncHandler } from "../asyncHandler.js";
import { requireAdmin } from "../adminAuth.js";
import { directImageUrl } from "../imageUrl.js";

const router = express.Router();

router.get("/", asyncHandler(async (req, res) => {
  const settings = await db.getSettings();
  res.json(settings);
}));

router.patch("/", requireAdmin, asyncHandler(async (req, res) => {
  const allowed = ["logo_url", "instagram_url", "tiktok_url", "discord_url", "youtube_url", "terms_url", "privacy_url"];
  const patch = {};
  for (const key of allowed) {
    if (key in req.body) patch[key] = typeof req.body[key] === "string" ? req.body[key].trim() : req.body[key];
  }
  if (patch.logo_url) patch.logo_url = directImageUrl(patch.logo_url);
  const updated = await db.updateSettings(patch);
  res.json(updated);
}));

export default router;
