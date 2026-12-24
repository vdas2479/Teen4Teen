import { useEffect, useState } from "react";
import { api } from "../../api";
import { useAdminAction, AdminNotice } from "./AdminNotice";

const TAGS = ["Anxiety", "Self-Worth", "Grief", "Relationships", "Identity", "Healing", "General"];
const initialForm = { youtube_url: "", title: "", creator: "", description: "", category_tag: "General" };

// Pulls the 11-character video id out of any common YouTube link (watch, youtu.be, shorts, embed, live).
function youtubeId(url = "") {
  const m = url.match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}

// The add/edit form shared by new and existing videos.
function VideoForm({ value, onChange, onSubmit, submitLabel, onCancel, busy }) {
  return (
    <form onSubmit={onSubmit}>
      <div className="field">
        <label>YouTube URL</label>
        <input required value={value.youtube_url} onChange={e => onChange({ ...value, youtube_url: e.target.value })} placeholder="https://www.youtube.com/watch?v=..." />
      </div>
      <div className="field">
        <label>Title</label>
        <input required value={value.title} onChange={e => onChange({ ...value, title: e.target.value })} />
      </div>
      <div className="field">
        <label>Creator / channel name</label>
        <input value={value.creator || ""} onChange={e => onChange({ ...value, creator: e.target.value })} placeholder="e.g. Kati Morton" />
      </div>
      <div className="field">
        <label>Description</label>
        <textarea rows={2} value={value.description} onChange={e => onChange({ ...value, description: e.target.value })} />
      </div>
      <div className="field">
        <label>Category</label>
        <select value={value.category_tag} onChange={e => onChange({ ...value, category_tag: e.target.value })}>
          {TAGS.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>
      <div style={{ display: "flex", gap: "0.6rem" }}>
        <button className="btn btn-primary" type="submit" disabled={busy}>{submitLabel}</button>
        {onCancel && <button className="btn btn-ghost" type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

// Admin page for the videos shown on the public Podcast page.
export default function VideoManager() {
  const [videos, setVideos] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const { notice, busy, run, show, clear } = useAdminAction();

  // Fetches the current video list, showing an error if it can't.
  function load() {
    return api.listVideos()
      .then(d => setVideos(d.videos || []))
      .catch(e => show("error", `Could not load videos: ${e.message}`))
      .finally(() => setLoaded(true));
  }
  useEffect(() => { load(); }, []);

  // Adds a new video, checking first that the link is a YouTube video the Podcast page can play.
  async function add(e) {
    e.preventDefault();
    if (!youtubeId(form.youtube_url)) {
      show("error", "That doesn't look like a YouTube video link. Open the video on YouTube, click Share → Copy, and paste that link.");
      return;
    }
    const ok = await run(() => api.addVideo(form), `"${form.title}" is added and now shows on the Podcast page.`);
    if (ok) { setForm(initialForm); load(); }
  }

  // Opens the inline editor pre-filled with a video's details.
  function startEdit(v) {
    setEditingId(v.id);
    setEditForm({ youtube_url: v.youtube_url, title: v.title, creator: v.creator || "", description: v.description || "", category_tag: v.category_tag || "General" });
  }

  // Saves edits to an existing video.
  async function saveEdit(e) {
    e.preventDefault();
    if (!youtubeId(editForm.youtube_url)) {
      show("error", "That doesn't look like a YouTube video link. Open the video on YouTube, click Share → Copy, and paste that link.");
      return;
    }
    const ok = await run(() => api.updateVideo(editingId, editForm), "Video updated.");
    if (ok) { setEditingId(null); setEditForm(null); load(); }
  }

  // Deletes a video after confirmation.
  async function del(v) {
    if (!window.confirm(`Delete "${v.title}"? This cannot be undone.`)) return;
    const ok = await run(() => api.deleteVideo(v.id), "Video deleted.");
    if (ok) load();
  }

  return (
    <div>
      <h2>Podcast Videos</h2>
      <p style={{ fontSize: "0.88rem", color: "var(--gray)", marginTop: "-0.3rem" }}>
        Everything you add here appears on the public Podcast page, filtered by category.
      </p>
      <AdminNotice notice={notice} onClose={clear} />

      <div className="card" style={{ marginBottom: "1.5rem", maxWidth: 520 }}>
        <h3 style={{ fontSize: "1rem", marginTop: 0 }}>Add a new video</h3>
        <VideoForm value={form} onChange={setForm} onSubmit={add} submitLabel={busy ? "Saving…" : "Add video"} busy={busy} />
      </div>

      {!loaded && <p>Loading...</p>}
      {loaded && videos.length === 0 && <p style={{ color: "var(--gray)" }}>No videos yet.</p>}

      {videos.map(v => (
        <div key={v.id} className="card" style={{ marginBottom: "0.7rem" }}>
          {editingId === v.id ? (
            <>
              <p style={{ fontWeight: 700, fontSize: "0.88rem", marginBottom: "0.8rem" }}>Editing: {v.title}</p>
              <VideoForm value={editForm} onChange={setEditForm} onSubmit={saveEdit} submitLabel={busy ? "Saving…" : "Save changes"} busy={busy} onCancel={() => setEditingId(null)} />
            </>
          ) : (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
              <div>
                <strong>{v.title}</strong>
                {v.creator && <span style={{ fontSize: "0.82rem", color: "var(--gray-soft)", marginLeft: "0.5rem" }}>by {v.creator}</span>}
                <span className="tag" style={{ marginLeft: "0.5rem" }}>{v.category_tag}</span>
                {v.description && <p style={{ fontSize: "0.83rem", color: "var(--gray)", margin: "0.3rem 0 0" }}>{v.description}</p>}
              </div>
              <div style={{ display: "flex", gap: "0.4rem", flexShrink: 0 }}>
                <button className="btn-ghost btn" style={{ fontSize: "0.78rem" }} onClick={() => startEdit(v)}>Edit</button>
                <button className="btn-ghost btn" style={{ fontSize: "0.78rem", color: "#C0392B" }} onClick={() => del(v)}>Delete</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
