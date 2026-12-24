import { useEffect, useState } from "react";
import { api } from "../../api";
import { useAdminAction, AdminNotice } from "./AdminNotice";

const STATUSES = ["New", "Matched", "In Progress", "Closed"];

// Admin inbox for seeker meeting requests: review, get match suggestions, approve a match, track status.
export default function MeetingRequestInbox() {
  const [requests, setRequests] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState("");
  const [matches, setMatches] = useState({});
  const [loadingMatches, setLoadingMatches] = useState(null);
  const [chatLinks, setChatLinks] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [loadError, setLoadError] = useState("");
  const { notice, busy, run, clear } = useAdminAction();

  // Fetches every meeting request (refreshed automatically every 10 seconds).
  function load() {
    return api.listMeetingRequests()
      .then(d => { setRequests(d.requests || []); setLoadError(""); })
      .catch(error => setLoadError(`Could not load meeting requests: ${error.message}`))
      .finally(() => setLoaded(true));
  }

  useEffect(() => {
    load();
    const interval = setInterval(load, 10000);
    return () => clearInterval(interval);
  }, []);

  // Asks the server for the top volunteer suggestions for one request.
  async function viewMatches(id) {
    setLoadingMatches(id);
    await run(async () => {
      const { suggestions } = await api.getMatches(id);
      setMatches(prev => ({ ...prev, [id]: suggestions }));
    });
    setLoadingMatches(null);
  }

  // Confirms a volunteer match, which opens a private chat and emails the seeker their link.
  async function confirm(request, volunteer) {
    if (!window.confirm(`Match ${request.display_name || "this seeker"} with ${volunteer.name}? This opens a private chat between them.`)) return;
    await run(async () => {
      const { chat_link } = await api.confirmMatch(request.id, volunteer.id);
      setChatLinks(prev => ({ ...prev, [request.id]: chat_link }));
      setMatches(prev => ({ ...prev, [request.id]: undefined }));
      await load();
    }, `Matched with ${volunteer.name}. The seeker's chat link is shown below — send it to them if email isn't set up yet.`);
  }

  // Changes a request's status (e.g. In Progress, Closed, or back to New).
  async function setStatus(request, status) {
    const ok = await run(() => api.updateMeetingRequest(request.id, { status }), `Request marked "${status}".`);
    if (ok) load();
  }

  // Fetches the seeker's private chat link for an already-matched request.
  async function showChatLink(requestId) {
    if (chatLinks[requestId]) return;
    await run(async () => {
      const { chat_link } = await api.getChatLink(requestId);
      setChatLinks(prev => ({ ...prev, [requestId]: chat_link }));
    });
  }

  // Copies a chat link to the clipboard and briefly shows "Copied".
  async function copyLink(requestId, link) {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(requestId);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      window.prompt("Copy this link:", link);
    }
  }

  const counts = Object.fromEntries(STATUSES.map(s => [s, requests.filter(r => r.status === s).length]));
  const shown = filter ? requests.filter(r => r.status === filter) : requests;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.8rem" }}>
        <h2>Meeting Request Inbox</h2>
        <button className="btn btn-ghost" style={{ fontSize: "0.8rem" }} onClick={load}>↻ Refresh</button>
      </div>
      <AdminNotice notice={notice} onClose={clear} />
      {loadError && <p role="alert" style={{ color: "#991B1B" }}>{loadError}</p>}

      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem", flexWrap: "wrap" }}>
        <button className={`btn ${filter === "" ? "btn-primary" : "btn-ghost"}`} onClick={() => setFilter("")} style={{ fontSize: "0.8rem" }}>All ({requests.length})</button>
        {STATUSES.map(s => (
          <button key={s} className={`btn ${filter === s ? "btn-primary" : "btn-ghost"}`} onClick={() => setFilter(s)} style={{ fontSize: "0.8rem" }}>{s} ({counts[s]})</button>
        ))}
      </div>

      {!loaded && <p>Loading...</p>}
      {loaded && shown.length === 0 && <p style={{ color: "var(--gray)" }}>{filter ? `No "${filter}" requests.` : "No meeting requests yet."}</p>}

      {shown.map(r => (
        <div key={r.id} className="card" style={{ marginBottom: "1rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem" }}>
            <div>
              <strong>{r.display_name || "Anonymous"}</strong> · {r.email} ·{" "}
              {r.preferred_responder_type && <span className="tag">{r.preferred_responder_type}</span>}{" "}
              <span className="tag" style={{ background: r.meeting_format === "call" ? "#FFF9E6" : "var(--lavender-soft)", color: r.meeting_format === "call" ? "#6B5300" : "var(--purple-deep)" }}>
                {r.meeting_format === "call" ? "📞 Call" : "💬 Chat"}
              </span>{" "}
              <span className="tag" style={{ background: "var(--lavender)", color: "var(--purple)" }}>{r.status}</span>
            </div>
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
              {r.status === "New" && (
                <button className="btn btn-secondary" style={{ fontSize: "0.8rem" }} disabled={loadingMatches === r.id} onClick={() => viewMatches(r.id)}>
                  {loadingMatches === r.id ? "Finding matches..." : "Suggest matches"}
                </button>
              )}
              {r.status === "Matched" && (
                <button className="btn btn-ghost" style={{ fontSize: "0.78rem" }} disabled={busy} onClick={() => setStatus(r, "In Progress")}>Mark in progress</button>
              )}
              {r.status !== "Closed" && (
                <button className="btn btn-ghost" style={{ fontSize: "0.78rem" }} disabled={busy} onClick={() => setStatus(r, "Closed")}>Close</button>
              )}
              {r.status === "Closed" && (
                <button className="btn btn-ghost" style={{ fontSize: "0.78rem" }} disabled={busy} onClick={() => setStatus(r, r.matched_volunteer_id ? "In Progress" : "New")}>Reopen</button>
              )}
            </div>
          </div>

          <p style={{ fontSize: "0.83rem", color: "var(--gray)", margin: "0.5rem 0 0" }}>
            {r.created_at && <>Received {new Date(r.created_at).toLocaleString()}</>}
            {r.support_type && <> · Looking for help with: <strong>{r.support_type}</strong></>}
            {r.availability && <> · Availability: {r.availability}</>}
          </p>
          {r.notes && <p style={{ fontSize: "0.88rem", marginTop: "0.5rem" }}>"{r.notes}"</p>}

          {(r.status === "Matched" || r.status === "In Progress" || chatLinks[r.id]) && (
            <div style={{ marginTop: "0.7rem" }}>
              {chatLinks[r.id] ? (
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                  <code style={{ fontSize: "0.78rem", background: "var(--lavender-soft)", padding: "0.3em 0.7em", borderRadius: 8, wordBreak: "break-all" }}>
                    {chatLinks[r.id]}
                  </code>
                  <button className="btn btn-ghost" style={{ fontSize: "0.78rem" }} onClick={() => copyLink(r.id, chatLinks[r.id])}>
                    {copiedId === r.id ? "Copied ✓" : "Copy"}
                  </button>
                </div>
              ) : (
                <button className="btn btn-ghost" style={{ fontSize: "0.78rem" }} onClick={() => showChatLink(r.id)}>
                  Show seeker's chat link
                </button>
              )}
              <p style={{ fontSize: "0.76rem", color: "var(--gray-soft)", marginTop: "0.3rem" }}>
                Use this to send the seeker their private chat link yourself if email delivery isn't set up yet.
              </p>
            </div>
          )}

          {matches[r.id] && (
            <div style={{ marginTop: "0.8rem" }}>
              {matches[r.id].length === 0 && (
                <p style={{ fontSize: "0.85rem", color: "var(--gray)" }}>
                  No approved volunteers match yet. Volunteers only appear here after you give them "Final approve" in the Application Inbox.
                </p>
              )}
              {matches[r.id].map(m => (
                <div key={m.volunteer.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", padding: "0.5rem 0", borderTop: "1px solid var(--lavender)" }}>
                  <div style={{ fontSize: "0.88rem" }}>
                    <strong>{m.volunteer.name}</strong> — {m.rationale || "General match"}
                  </div>
                  <button className="btn btn-primary" style={{ fontSize: "0.78rem" }} disabled={busy} onClick={() => confirm(r, m.volunteer)}>
                    Approve match
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
