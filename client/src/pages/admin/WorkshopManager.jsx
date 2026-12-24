import { useEffect, useState } from "react";
import { api } from "../../api";
import { useAdminAction, AdminNotice } from "./AdminNotice";

const initialForm = { title: "", date: "", time: "", format: "virtual", location_or_link: "", description: "", flyer_url: "" };

// The add/edit form shared by new and existing workshops.
function WorkshopForm({ value, onChange, onSubmit, submitLabel, onCancel, busy }) {
  return (
    <form onSubmit={onSubmit}>
      <div className="field"><label>Title</label><input required value={value.title} onChange={e => onChange({ ...value, title: e.target.value })} /></div>
      <div className="stack-mobile" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0 1rem" }}>
        <div className="field"><label>Date</label><input required type="date" value={value.date} onChange={e => onChange({ ...value, date: e.target.value })} /></div>
        <div className="field"><label>Time</label><input type="time" value={value.time} onChange={e => onChange({ ...value, time: e.target.value })} /></div>
      </div>
      <div className="field">
        <label>Format</label>
        <select value={value.format} onChange={e => onChange({ ...value, format: e.target.value })}>
          <option value="virtual">Virtual</option>
          <option value="in-person">In-person</option>
        </select>
      </div>
      <div className="field"><label>Location or link</label><input value={value.location_or_link} onChange={e => onChange({ ...value, location_or_link: e.target.value })} placeholder="e.g. https://meet.google.com/..." /></div>
      <div className="field"><label>Description</label><textarea rows={2} value={value.description} onChange={e => onChange({ ...value, description: e.target.value })} /></div>
      <div className="field">
        <label>Flyer image URL <span style={{ fontWeight: 400, color: "var(--gray)" }}>(optional)</span></label>
        <input value={value.flyer_url || ""} onChange={e => onChange({ ...value, flyer_url: e.target.value })} placeholder="Paste a link to your flyer image (Google Drive, Canva, Imgur…)" />
        <span className="field-hint">Tip: in Google Drive, open the image → Share → "Anyone with the link" → copy the link.</span>
      </div>
      <div style={{ display: "flex", gap: "0.6rem" }}>
        <button className="btn btn-primary" type="submit" disabled={busy}>{submitLabel}</button>
        {onCancel && <button className="btn btn-ghost" type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

// Admin page for posting, editing and deleting workshops and seeing who signed up.
export default function WorkshopManager() {
  const [workshops, setWorkshops] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [rsvps, setRsvps] = useState({});
  const [expandedRsvps, setExpandedRsvps] = useState(null);
  const { notice, busy, run, show, clear } = useAdminAction();

  // Fetches the current workshop list, showing an error if it can't.
  function load() {
    return api.listWorkshops()
      .then(d => setWorkshops(d.workshops || []))
      .catch(e => show("error", `Could not load workshops: ${e.message}`))
      .finally(() => setLoaded(true));
  }
  useEffect(() => { load(); }, []);

  // Opens or closes the sign-up list for one workshop.
  async function loadRsvps(workshopId) {
    if (expandedRsvps === workshopId) { setExpandedRsvps(null); return; }
    await run(async () => {
      const d = await api.getWorkshopRsvps(workshopId);
      setRsvps(prev => ({ ...prev, [workshopId]: d.rsvps }));
      setExpandedRsvps(workshopId);
    });
  }

  // Posts a new workshop and clears the form only if it saved.
  async function add(e) {
    e.preventDefault();
    const ok = await run(() => api.addWorkshop(form), `"${form.title}" is posted and now shows on the Workshops page.`);
    if (ok) { setForm(initialForm); load(); }
  }

  // Opens the inline editor pre-filled with a workshop's details.
  function startEdit(w) {
    setEditingId(w.id);
    setEditForm({ title: w.title, date: w.date || "", time: (w.time || "").slice(0, 5), format: w.format || "virtual", location_or_link: w.location_or_link || "", description: w.description || "", flyer_url: w.flyer_url || "" });
  }

  // Saves edits to an existing workshop.
  async function saveEdit(e) {
    e.preventDefault();
    const ok = await run(() => api.updateWorkshop(editingId, editForm), "Workshop updated.");
    if (ok) { setEditingId(null); setEditForm(null); load(); }
  }

  // Deletes a workshop (and its sign-ups) after confirmation.
  async function del(w) {
    if (!window.confirm(`Delete "${w.title}"? Its sign-up list will be deleted too. This cannot be undone.`)) return;
    const ok = await run(() => api.deleteWorkshop(w.id), "Workshop deleted.");
    if (ok) load();
  }

  return (
    <div>
      <h2>Workshop Manager</h2>
      <AdminNotice notice={notice} onClose={clear} />

      <div className="card" style={{ marginBottom: "1.5rem", maxWidth: 520 }}>
        <h3 style={{ fontSize: "1rem", marginTop: 0 }}>Add a new workshop</h3>
        <WorkshopForm value={form} onChange={setForm} onSubmit={add} submitLabel={busy ? "Saving…" : "Post workshop"} busy={busy} />
      </div>

      {!loaded && <p>Loading...</p>}
      {loaded && workshops.length === 0 && <p style={{ color: "var(--gray)" }}>No workshops yet.</p>}

      {workshops.map(w => (
        <div key={w.id} className="card" style={{ marginBottom: "0.7rem" }}>
          {editingId === w.id ? (
            <>
              <p style={{ fontWeight: 700, fontSize: "0.88rem", marginBottom: "0.8rem" }}>Editing: {w.title}</p>
              <WorkshopForm value={editForm} onChange={setEditForm} onSubmit={saveEdit} submitLabel={busy ? "Saving…" : "Save changes"} busy={busy} onCancel={() => setEditingId(null)} />
            </>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                <div>
                  <strong>{w.title}</strong>
                  <span style={{ fontSize: "0.82rem", color: "var(--gray-soft)", marginLeft: "0.5rem" }}>
                    {w.date}{w.time ? ` · ${w.time}` : ""} · {w.format === "virtual" ? "Virtual" : "In-person"}
                  </span>
                  {w.description && <p style={{ fontSize: "0.83rem", color: "var(--gray)", margin: "0.3rem 0 0" }}>{w.description}</p>}
                  {w.location_or_link && <p style={{ fontSize: "0.82rem", margin: "0.2rem 0 0" }}><a href={w.location_or_link} target="_blank" rel="noreferrer">Link →</a></p>}
                </div>
                <div style={{ display: "flex", gap: "0.4rem", flexShrink: 0 }}>
                  <button className="btn-ghost btn" style={{ fontSize: "0.78rem" }} onClick={() => loadRsvps(w.id)}>
                    {expandedRsvps === w.id ? "Hide sign-ups" : "See sign-ups"}
                  </button>
                  <button className="btn-ghost btn" style={{ fontSize: "0.78rem" }} onClick={() => startEdit(w)}>Edit</button>
                  <button className="btn-ghost btn" style={{ fontSize: "0.78rem", color: "#C0392B" }} onClick={() => del(w)}>Delete</button>
                </div>
              </div>

              {expandedRsvps === w.id && (
                <div style={{ marginTop: "0.8rem", borderTop: "1px solid var(--lavender-soft)", paddingTop: "0.8rem" }}>
                  {(rsvps[w.id] || []).length === 0 ? (
                    <p style={{ fontSize: "0.85rem", color: "var(--gray)", margin: 0 }}>No sign-ups yet.</p>
                  ) : (
                    <>
                      <p style={{ fontSize: "0.85rem", fontWeight: 700, margin: "0 0 0.5rem", color: "var(--purple-deep)" }}>
                        {rsvps[w.id].length} {rsvps[w.id].length === 1 ? "person" : "people"} signed up
                      </p>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.3rem 1rem" }}>
                        {rsvps[w.id].map(r => (
                          <div key={r.id} style={{ fontSize: "0.83rem", padding: "0.3rem 0", borderBottom: "1px solid var(--lavender-soft)" }}>
                            <strong>{r.name}</strong> · <span style={{ color: "var(--gray-soft)" }}>{r.email}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  );
}
