import express from "express";
import crypto from "crypto";
import * as db from "../db.js";
import { recordConsent } from "../consent.js";
import { asyncHandler } from "../asyncHandler.js";
import { requireAdmin } from "../adminAuth.js";

const router = express.Router();

// Resolve the volunteer's real tier from their session token.
// Returns "Verified Responder" / "Young Responder" for approved volunteers,
// or null if the token is missing, invalid, or the volunteer is not yet approved.
async function tierFromToken(req) {
  const token = req.headers.authorization?.replace("Bearer ", "").trim();
  if (!token) return null;
  const volunteers = await db.list("volunteers");
  const v = volunteers.find(vol => vol.session_token === token);
  if (!v || v.status !== "Approved") return null;
  return v.volunteer_tier === "Young" ? "Young Responder" : "Verified Responder";
}

// Hashes a post's owner key so the database never holds a usable key.
function hashKey(key) {
  return crypto.createHash("sha256").update(String(key)).digest("hex");
}

// Removes the owner-key hash from a post before it is sent to any browser.
function publicPost(post) {
  if (!post) return post;
  const { owner_key_hash, ...rest } = post;
  return rest;
}

// Checks the X-Post-Owner-Key header against the post's stored hash (constant-time).
function isOwner(req, post) {
  const key = req.headers["x-post-owner-key"];
  if (!key || !post.owner_key_hash) return false;
  const a = Buffer.from(hashKey(key), "hex");
  const b = Buffer.from(post.owner_key_hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

router.get("/posts", asyncHandler(async (req, res) => {
  const posts = await db.list("community_posts");
  res.json({ posts: posts.filter(p => !p.is_hidden).map(publicPost) });
}));

// Admin: get EVERY post, including hidden ones. Without this, hiding a
// post from the admin dashboard would make it permanently inaccessible.
router.get("/posts/all", requireAdmin, asyncHandler(async (req, res) => {
  const posts = await db.list("community_posts");
  res.json({ posts: posts.map(publicPost) });
}));

router.post("/posts", asyncHandler(async (req, res) => {
  const { display_name, content, country, topic } = req.body;
  if (!display_name || !content) {
    return res.status(400).json({ error: "Display name and content are required." });
  }
  const tier_label = (await tierFromToken(req)) || "Seeker";
  // A random key handed only to the poster's browser; it lets them edit or delete this post later.
  const owner_key = crypto.randomBytes(24).toString("hex");
  const post = await db.insert("community_posts", {
    display_name,
    tier_label,
    content,
    country: country || null,
    topic: topic || null,
    is_pinned: false,
    is_hidden: false,
    flag_count: 0,
    moderator_note: null,
    replies: [],
    owner_key_hash: hashKey(owner_key),
    edited_at: null,
    edit_history: []
  }, {
    // Columns added after launch: if the live DB lacks them, still publish the post.
    optionalColumns: ["owner_key_hash", "edited_at", "edit_history", "topic", "country", "replies"]
  });
  // Only hand out an edit key if the database actually stored its hash.
  const keyStored = !!post.owner_key_hash;

  // Approved volunteers post under their own verified tier and are never shown
  // the tickbox, so there is nothing to record for them.
  if (tier_label === "Seeker") {
    await recordConsent(req, { subject_type: "community_post", subject_id: post.id, email: null });
  }

  res.status(201).json({ post: publicPost(post), owner_key: keyStored ? owner_key : null });
}));

// Lets the original poster change their post's text or topic (requires their owner key).
// The previous version is kept in edit_history so moderators can still see what was said.
router.patch("/posts/:postId", asyncHandler(async (req, res) => {
  const post = await db.getOne("community_posts", req.params.postId);
  // Hidden posts are treated as not found, so an owner can't edit around a moderation decision.
  if (!post || post.is_hidden) return res.status(404).json({ error: "Post not found." });
  if (!isOwner(req, post)) return res.status(403).json({ error: "You can only edit your own posts." });

  const content = (req.body.content || "").trim();
  if (!content) return res.status(400).json({ error: "Your post can't be empty." });
  const topic = req.body.topic || post.topic || null;

  const updated = await db.update("community_posts", post.id, {
    content,
    topic,
    edited_at: new Date().toISOString(),
    edit_history: [
      ...(post.edit_history || []),
      { content: post.content, topic: post.topic || null, replaced_at: new Date().toISOString() }
    ]
  });
  res.json({ post: publicPost(updated) });
}));

// Lets the original poster delete their own post (requires their owner key).
router.delete("/posts/:postId/mine", asyncHandler(async (req, res) => {
  const post = await db.getOne("community_posts", req.params.postId);
  if (!post || post.is_hidden) return res.status(404).json({ error: "Post not found." });
  if (!isOwner(req, post)) return res.status(403).json({ error: "You can only delete your own posts." });
  await db.remove("community_posts", post.id);
  res.json({ deleted: true });
}));

router.post("/posts/:postId/replies", asyncHandler(async (req, res) => {
  const { display_name, content } = req.body;
  const post = await db.getOne("community_posts", req.params.postId);
  if (!post) return res.status(404).json({ error: "Post not found." });

  const tier_label = (await tierFromToken(req)) || "Seeker";
  const reply = {
    id: Math.random().toString(36).slice(2, 10),
    display_name,
    tier_label,
    content,
    created_at: new Date().toISOString(),
    is_hidden: false,
    flag_count: 0
  };
  const replies = [...(post.replies || []), reply];
  const updated = await db.update("community_posts", post.id, { replies });
  res.status(201).json({ post: publicPost(updated) });
}));

router.post("/posts/:postId/flag", asyncHandler(async (req, res) => {
  const { replyId } = req.body;
  const post = await db.getOne("community_posts", req.params.postId);
  if (!post) return res.status(404).json({ error: "Post not found." });

  if (replyId) {
    const replies = (post.replies || []).map(r =>
      r.id === replyId ? { ...r, flag_count: (r.flag_count || 0) + 1 } : r
    );
    const updated = await db.update("community_posts", post.id, { replies });
    return res.json({ post: publicPost(updated) });
  }
  const updated = await db.update("community_posts", post.id, { flag_count: (post.flag_count || 0) + 1 });
  res.json({ post: publicPost(updated) });
}));

router.patch("/posts/:postId/moderate", requireAdmin, asyncHandler(async (req, res) => {
  // Admins can't overwrite the owner key or edit history through this route.
  const { owner_key_hash, edit_history, ...patch } = req.body;
  const updated = await db.update("community_posts", req.params.postId, patch);
  if (!updated) return res.status(404).json({ error: "Post not found." });
  res.json({ post: publicPost(updated) });
}));

router.delete("/posts/:postId", requireAdmin, asyncHandler(async (req, res) => {
  await db.remove("community_posts", req.params.postId);
  res.json({ deleted: true });
}));

export default router;