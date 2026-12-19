import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import ConsentCheck, { ConsentHint } from "../components/ConsentCheck";
import PolicyLink from "../components/PolicyLink";
import { LEGAL_CONFIG } from "../legalConfig";

const TOPICS = ["General", "Anxiety", "Self-Worth", "Grief", "Relationships", "Identity", "Healing"];

function Badge({ tier }) {
  const cls = tier === "Verified Responder" ? "badge-verified" : tier === "Young Responder" ? "badge-young" : "badge-seeker";
  return <span className={`tag ${cls}`}>{tier}</span>;
}

function timeAgo(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const hrs = Math.floor(diff / 3600000);
  if (hrs < 1) return "just now";
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// How many posts show before "See more", and how many each click reveals.
const INITIAL_POSTS = 6;
const MORE_STEP = 8;

// Browser storage key holding { postId: ownerKey } for posts made on this device.
const MY_POSTS_KEY = "t4t_my_posts";

// Reads this device's saved post owner keys (empty if storage is unavailable).
function loadMyKeys() {
  try { return JSON.parse(localStorage.getItem(MY_POSTS_KEY)) || {}; } catch { return {}; }
}

// Saves this device's post owner keys (silently skipped if storage is unavailable).
function saveMyKeys(keys) {
  try { localStorage.setItem(MY_POSTS_KEY, JSON.stringify(keys)); } catch { /* private mode etc. */ }
}

// Returns an age-group label ("Today", "This week", ...) for a post's timestamp.
function ageGroup(iso) {
  const days = (Date.now() - new Date(iso).getTime()) / 86400000;
  if (days < 1) return "Today";
  if (days < 7) return "This week";
  if (days < 30) return "This month";
  return "Older";
}

export default function Community({ volunteerToken, volunteerInfo }) {
  const isApprovedVolunteer = volunteerInfo?.status === "Approved";
  const tierLabel = volunteerInfo?.tier === "Young" ? "Young Responder" : "Verified Responder";

  const [posts, setPosts] = useState([]);
  const [showWarning, setShowWarning] = useState(true);
  const [displayName, setDisplayName] = useState(isApprovedVolunteer ? volunteerInfo.name : "");
  const [country, setCountry] = useState("");
  const [topic, setTopic] = useState("General");
  const [newPost, setNewPost] = useState("");
  const [replyDrafts, setReplyDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [communityConsent, setCommunityConsent] = useState(false);
  const postBlocked = !isApprovedVolunteer && !communityConsent;
  const consentRef = useRef(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_POSTS);
  const [toast, setToast] = useState(null); // { text, error }
  const [posting, setPosting] = useState(false);
  const toastTimer = useRef(null);

  // Shows a small popup message for a few seconds, replacing any current one.
  function showToast(text, error = false) {
    clearTimeout(toastTimer.current);
    setToast({ text, error });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const [topicFilter, setTopicFilter] = useState("All");
  const [myKeys, setMyKeys] = useState(loadMyKeys);
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const [editTopic, setEditTopic] = useState("General");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Records (or forgets, when key is null) the owner key for one of this device's posts.
  function rememberKey(postId, key) {
    setMyKeys(prev => {
      const next = { ...prev };
      if (key) next[postId] = key; else delete next[postId];
      saveMyKeys(next);
      return next;
    });
  }

  // Opens the inline editor for one of the user's own posts.
  function startEdit(post) {
    setConfirmDeleteId(null);
    setEditingId(post.id);
    setEditText(post.content);
    setEditTopic(post.topic || "General");
  }

  // Sends the edited text/topic to the server and swaps the updated post into the feed.
  async function saveEdit(postId) {
    if (!editText.trim()) return;
    try {
      const { post } = await api.editMyPost(postId, { content: editText.trim(), topic: editTopic }, myKeys[postId]);
      setPosts(prev => prev.map(p => p.id === postId ? post : p));
      setEditingId(null);
      showToast("💜 Your post has been updated!");
    } catch (err) {
      showToast(err.message || "Sorry, your changes couldn't be saved.", true);
    }
  }

  // Permanently deletes one of the user's own posts and removes it from the feed.
  async function deleteMine(postId) {
    try {
      await api.deleteMyPost(postId, myKeys[postId]);
      setPosts(prev => prev.filter(p => p.id !== postId));
      rememberKey(postId, null);
      setConfirmDeleteId(null);
      showToast("Your post has been deleted.");
    } catch (err) {
      showToast(err.message || "Sorry, your post couldn't be deleted.", true);
    }
  }

  // Older posts saved before topics existed are treated as "General".
  const topicOf = p => p.topic || "General";
  const topicCounts = posts.reduce((acc, p) => ({ ...acc, [topicOf(p)]: (acc[topicOf(p)] || 0) + 1 }), {});

  // Switches the feed to one topic (or "All") and starts again from the newest posts.
  function chooseTopic(t) {
    setTopicFilter(t);
    setVisibleCount(INITIAL_POSTS);
  }

  // Newest first, regardless of the order the server returns them in.
  const sortedPosts = posts
    .filter(p => topicFilter === "All" || topicOf(p) === topicFilter)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const visiblePosts = sortedPosts.slice(0, visibleCount);
  const hiddenCount = sortedPosts.length - visiblePosts.length;

  useEffect(() => {
    api.listPosts().then(d => setPosts(d.posts)).finally(() => setLoading(false));
  }, []);

  async function submitPost(e) {
    e.preventDefault();
    if (!newPost.trim()) return;
    if (postBlocked || posting) return;
    setPosting(true);
    try {
      const { post, owner_key } = await api.createPost({
        display_name: displayName.trim() || "anonymous",
        content: newPost.trim(),
        country: country.trim() || null,
        topic,
        consent_text: consentRef.current?.innerText || "",
        terms_version: LEGAL_CONFIG.effectiveDate
      }, volunteerToken);
      setPosts(prev => [post, ...prev]);
      if (owner_key) rememberKey(post.id, owner_key);
      setNewPost("");
      // If the feed is filtered to a different topic, switch so the new post is visible.
      if (topicFilter !== "All" && topicFilter !== topicOf(post)) chooseTopic(topicOf(post));
      showToast("💜 Your post has been successfully posted!");
    } catch {
      showToast("Sorry, your post couldn't be posted. Please try again.", true);
    } finally {
      setPosting(false);
    }
  }

  async function submitReply(postId) {
    const text = (replyDrafts[postId] || "").trim();
    if (!text) return;
    const { post } = await api.reply(postId, {
      display_name: displayName.trim() || "anonymous",
      content: text
    }, volunteerToken);
    setPosts(posts.map(p => p.id === postId ? post : p));
    setReplyDrafts({ ...replyDrafts, [postId]: "" });
  }

  async function flag(postId, replyId) {
    await api.flagPost(postId, replyId ? { replyId } : {});
    alert("Thanks for flagging this. An admin will review it.");
  }

  return (
    <div className="page stack-mobile" style={{ display: "grid", gridTemplateColumns: "360px 1fr", gap: "2rem", alignItems: "flex-start" }}>
      {/* Sidebar */}
      {/* Capped to the screen height with its own scrollbar, so the Post button is always reachable */}
      <div className="card sticky-desktop" style={{ position: "sticky", top: 90, maxHeight: "calc(100vh - 110px)", overflowY: "auto" }}>
        <span className="eyebrow">Community</span>
        <h1 style={{ fontSize: "2rem" }}>Ask, answer, and feel less alone.</h1>
        <p style={{ fontSize: "0.9rem" }}>
          Simple name-based posting creates an open advice space without full accounts.
        </p>

        {showWarning && (
          <div className="note-soft" style={{ marginBottom: "1.2rem", fontSize: "0.85rem" }}>
            This is a shared space. Posts here are public. Please protect your
            privacy and be kind.
            <button onClick={() => setShowWarning(false)} className="btn-ghost btn" style={{ display: "block", marginTop: "0.6rem", padding: "0.2em 0.7em", fontSize: "0.78rem" }}>
              Got it
            </button>
          </div>
        )}

        {isApprovedVolunteer && (
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem", background: "var(--lavender-soft)", borderRadius: 10, padding: "0.6em 0.9em", fontSize: "0.85rem", color: "var(--purple-deep)" }}>
            <span style={{ fontWeight: 700 }}>Posting as</span>
            <Badge tier={tierLabel} />
          </div>
        )}

        <form onSubmit={submitPost}>
          <div className="field">
            <label>Your name</label>
            <input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="e.g. quietharbor" />
          </div>
          <div className="field">
            <label>Country or region (optional)</label>
            <input value={country} onChange={e => setCountry(e.target.value)} placeholder="e.g. Kenya" />
          </div>
          <div className="field">
            <label>Topic</label>
            <select value={topic} onChange={e => setTopic(e.target.value)}>
              {TOPICS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="field">
            <label>What's on your mind?</label>
            <textarea rows={3} value={newPost} onChange={e => setNewPost(e.target.value)} placeholder="Share what you're going through, or ask for advice..." />
            <span className="field-hint">Please don't share personal identifying information.</span>
          </div>
          {!isApprovedVolunteer && (
            <>
              <div ref={consentRef}>
                <ConsentCheck checked={communityConsent} onChange={setCommunityConsent}>
                  I confirm I am 13 or older and understand this is a peer support space — not
                  professional mental health advice. I understand my post is public, I will not
                  share personal identifying information, and I agree to the{" "}
                  <PolicyLink doc="terms" /> and <PolicyLink doc="privacy" />.
                </ConsentCheck>
              </div>
              <ConsentHint show={postBlocked} />
            </>
          )}
          <button type="submit" className="btn btn-primary" disabled={postBlocked || posting} style={{ width: "100%", justifyContent: "center" }}>{posting ? "Posting..." : "Post"}</button>
        </form>
      </div>

      {/* Feed */}
      <div>
        {/* Topic filter — one chip per topic chosen in the post form */}
        {!loading && posts.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.4rem" }}>
            {["All", ...TOPICS].map(t => {
              const active = topicFilter === t;
              const count = t === "All" ? posts.length : (topicCounts[t] || 0);
              return (
                <button
                  key={t}
                  onClick={() => chooseTopic(t)}
                  className="chip"
                  aria-pressed={active}
                  style={{
                    fontSize: "0.82rem", padding: "0.35em 0.95em", cursor: "pointer",
                    border: `1.5px solid ${active ? "var(--purple-deep)" : "var(--lavender)"}`,
                    background: active ? "var(--purple-deep)" : "white",
                    color: active ? "white" : "var(--purple-deep)",
                    fontWeight: 700
                  }}
                >
                  {t} <span style={{ opacity: 0.7, fontWeight: 400 }}>({count})</span>
                </button>
              );
            })}
          </div>
        )}

        {loading && <p>Loading...</p>}
        {!loading && posts.length === 0 && <p style={{ color: "var(--gray)" }}>No posts yet. Be the first to share something.</p>}
        {!loading && posts.length > 0 && sortedPosts.length === 0 && (
          <p style={{ color: "var(--gray)" }}>No posts about {topicFilter} yet. Be the first to share something.</p>
        )}

        {visiblePosts.map((post, i) => {
          // Past the first batch, show an age heading whenever the age group changes.
          const group = ageGroup(post.created_at);
          const showHeading = i >= INITIAL_POSTS &&
            (i === INITIAL_POSTS || ageGroup(visiblePosts[i - 1].created_at) !== group);
          return (
          <div key={post.id}>
          {showHeading && (
            <h3 style={{ fontSize: "1rem", color: "var(--purple-deep)", margin: "1.6rem 0 0.8rem", paddingBottom: "0.3rem", borderBottom: "1.5px solid #ECDCFB" }}>
              {group}
            </h3>
          )}
          <div className="card" style={{ marginBottom: "1.2rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div style={{ display: "flex", gap: "0.6rem", alignItems: "baseline", flexWrap: "wrap" }}>
                  <strong style={{ fontFamily: "var(--font-display)", fontSize: "1.05rem" }}>{post.display_name}</strong>
                  {post.country && <span style={{ fontSize: "0.85rem", color: "var(--gray-soft)" }}>from {post.country}</span>}
                  <Badge tier={post.tier_label} />
                </div>
                {post.topic && <span className="tag" style={{ marginTop: "0.4rem", display: "inline-block" }}>{post.topic}</span>}
              </div>
              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
                {myKeys[post.id] && editingId !== post.id && (
                  <>
                    <button onClick={() => startEdit(post)} className="btn-ghost btn" style={{ fontSize: "0.75rem", padding: "0.3em 0.8em" }}>
                      ✏️ Edit
                    </button>
                    <button onClick={() => { setEditingId(null); setConfirmDeleteId(post.id); }} className="btn-ghost btn" style={{ fontSize: "0.75rem", padding: "0.3em 0.8em", color: "var(--pink-deep)" }}>
                      🗑️ Delete
                    </button>
                  </>
                )}
                <button onClick={() => flag(post.id)} title="Flag this post" className="chip" style={{ fontSize: "0.75rem", padding: "0.3em 0.8em", border: "none" }}>
                  🚩 Flag
                </button>
              </div>
            </div>

            {/* Delete confirmation — shown inline so it matches the rest of the page */}
            {confirmDeleteId === post.id && (
              <div className="note-soft" style={{ marginTop: "0.8rem", fontSize: "0.88rem" }}>
                Delete this post? This can't be undone, and any replies to it will be removed too.
                <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.6rem" }}>
                  <button onClick={() => deleteMine(post.id)} className="btn btn-primary" style={{ fontSize: "0.8rem", padding: "0.35em 1em" }}>Yes, delete</button>
                  <button onClick={() => setConfirmDeleteId(null)} className="btn btn-ghost" style={{ fontSize: "0.8rem", padding: "0.35em 1em" }}>Cancel</button>
                </div>
              </div>
            )}

            {editingId === post.id ? (
              <div style={{ marginTop: "0.8rem" }}>
                <div className="field">
                  <label>Topic</label>
                  <select value={editTopic} onChange={e => setEditTopic(e.target.value)}>
                    {TOPICS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Your post</label>
                  <textarea rows={4} value={editText} onChange={e => setEditText(e.target.value)} />
                  <span className="field-hint">Please don't share personal identifying information.</span>
                </div>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button onClick={() => saveEdit(post.id)} disabled={!editText.trim()} className="btn btn-primary" style={{ fontSize: "0.85rem" }}>Save and repost</button>
                  <button onClick={() => setEditingId(null)} className="btn btn-ghost" style={{ fontSize: "0.85rem" }}>Cancel</button>
                </div>
              </div>
            ) : (
              <p style={{ marginTop: "0.8rem", color: "var(--ink)" }}>{post.content}</p>
            )}
            <p style={{ fontSize: "0.78rem", color: "var(--gray-soft)" }}>
              {timeAgo(post.created_at)}{post.edited_at && " · edited"}
              {myKeys[post.id] && <span style={{ marginLeft: "0.5rem", color: "var(--purple-deep)", fontWeight: 700 }}>· Your post</span>}
            </p>

            {/* Replies */}
            <div style={{ marginTop: "0.6rem" }}>
              {(post.replies || []).length > 0 && (
                <p style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--purple-deep)", marginBottom: "0.5rem" }}>
                  💬 {post.replies.length} repl{post.replies.length === 1 ? "y" : "ies"}
                </p>
              )}
              {(post.replies || []).map(reply => (
                <div key={reply.id} style={{
                  background: "var(--lavender-soft)", borderRadius: "var(--radius-sm)",
                  padding: "0.8rem 1rem", marginBottom: "0.6rem"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                      <strong style={{ fontSize: "0.9rem", color: "var(--purple-deep)" }}>{reply.display_name}</strong>
                      <Badge tier={reply.tier_label} />
                    </div>
                    <button onClick={() => flag(post.id, reply.id)} className="btn-ghost btn" style={{ fontSize: "0.7rem", padding: "0.1em 0.5em" }}>
                      Flag
                    </button>
                  </div>
                  <p style={{ margin: "0.4rem 0 0 0", fontSize: "0.92rem" }}>{reply.content}</p>
                </div>
              ))}

              <div style={{ display: "flex", gap: "0.6rem", marginTop: "0.6rem" }}>
                <input
                  placeholder="Write a kind reply..."
                  value={replyDrafts[post.id] || ""}
                  onChange={e => setReplyDrafts({ ...replyDrafts, [post.id]: e.target.value })}
                  style={{ flex: 1, padding: "0.6em 1em", borderRadius: 999, border: "1.5px solid #ECDCFB" }}
                />
                <button onClick={() => submitReply(post.id)} className="btn btn-gold" style={{ fontSize: "0.85rem" }}>Reply</button>
              </div>
            </div>
          </div>
          </div>
          );
        })}

        {hiddenCount > 0 && (
          <div style={{ textAlign: "center", marginTop: "0.5rem" }}>
            <button onClick={() => setVisibleCount(visibleCount + MORE_STEP)} className="btn btn-ghost">
              See more ({hiddenCount} older post{hiddenCount === 1 ? "" : "s"})
            </button>
          </div>
        )}
      </div>

      {toast && (
        <div className={`toast${toast.error ? " toast-error" : ""}`} role="status" aria-live="polite">
          {toast.text}
        </div>
      )}
    </div>
  );
}
