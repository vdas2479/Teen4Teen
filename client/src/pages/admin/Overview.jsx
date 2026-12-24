import { useEffect, useState } from "react";
import { api } from "../../api";

// Plain-English labels for the database tables shown in the system check.
const TABLE_LABELS = {
  volunteers: "Volunteer applications",
  onboarding_progress: "Onboarding progress",
  meeting_requests: "Meeting requests",
  community_posts: "Community posts",
  chats: "Seeker chats",
  chat_messages: "Chat messages",
  volunteer_admin_chats: "Volunteer ↔ admin chats",
  volunteer_admin_messages: "Volunteer ↔ admin messages",
  consent_records: "Consent records",
  videos: "Videos",
  workshops: "Workshops",
  workshop_rsvps: "Workshop RSVPs",
  admins: "Admin accounts",
  site_settings: "Site settings"
};

// Admin landing page: headline counts plus a system check that explains database problems.
export default function Overview() {
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState("");
  const [diag, setDiag] = useState(null);
  const [diagError, setDiagError] = useState("");
  const [showTables, setShowTables] = useState(false);

  // Loads the headline counts and the system check side by side.
  function load() {
    setStatsError(""); setDiagError("");
    api.overview().then(setStats).catch(e => setStatsError(e.message));
    api.diagnostics().then(setDiag).catch(e => setDiagError(e.message));
  }

  useEffect(load, []);

  const cards = stats ? [
    ["Pending Applications", stats.pending_applications],
    ["New Meeting Requests", stats.new_meeting_requests],
    ["Flagged Posts", stats.flagged_posts],
    ["Total Volunteers", stats.total_volunteers],
  ] : [];

  const healthy = diag && diag.warnings.length === 0;

  return (
    <div>
      <h2>Overview</h2>

      {statsError && <p style={errorBox}>Could not load the overview: {statsError}</p>}
      {!stats && !statsError && <p>Loading...</p>}
      {stats && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem" }}>
          {cards.map(([label, value]) => (
            <div key={label} className="card" style={{ textAlign: "center" }}>
              <div style={{ fontSize: "2rem", fontWeight: 700, color: "var(--rose)" }}>{value}</div>
              <div style={{ fontSize: "0.85rem", color: "var(--gray)" }}>{label}</div>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ marginTop: "1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <h3 style={{ margin: 0 }}>System check</h3>
          <button className="btn btn-secondary" onClick={load} style={{ padding: "0.35rem 0.9rem", fontSize: "0.85rem" }}>Re-check</button>
        </div>

        {diagError && <p style={errorBox}>The system check couldn't run: {diagError}</p>}
        {!diag && !diagError && <p>Checking...</p>}

        {diag && (
          <>
            <p style={{ margin: "0.8rem 0", fontSize: "0.92rem" }}>
              Data is stored in: <strong>{diag.data_mode === "supabase" ? "Supabase (permanent)" : "a local file (temporary on Render)"}</strong>
              {diag.data_mode === "supabase" && <> · Key type: <strong>{{ secret: "secret / service_role ✓", public: "public / anon ✗", unknown: "unrecognised" }[diag.supabase_key_kind] || diag.supabase_key_kind}</strong></>}
            </p>

            {healthy
              ? <p style={okBox}>✓ Everything looks connected correctly.</p>
              : diag.warnings.map((w, i) => <p key={i} style={errorBox}>⚠ {w}</p>)}

            <button onClick={() => setShowTables(s => !s)} style={linkBtn}>
              {showTables ? "Hide" : "Show"} table details
            </button>
            {showTables && (
              <table style={{ width: "100%", fontSize: "0.88rem", marginTop: "0.6rem", borderCollapse: "collapse" }}>
                <tbody>
                  {diag.tables.map(t => (
                    <tr key={t.name} style={{ borderTop: "1px solid #eee" }}>
                      <td style={{ padding: "0.35rem 0" }}>{TABLE_LABELS[t.name] || t.name}</td>
                      <td style={{ padding: "0.35rem 0", textAlign: "right", color: t.ok ? "inherit" : "#991B1B" }}>
                        {t.ok ? `${t.count} row${t.count === 1 ? "" : "s"}` : `✗ ${t.error}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const errorBox = { background: "#FEF2F2", color: "#991B1B", border: "1px solid #FECACA", borderRadius: 10, padding: "0.7rem 0.9rem", fontSize: "0.9rem", lineHeight: 1.5 };
const okBox = { background: "#F0FDF4", color: "#166534", border: "1px solid #BBF7D0", borderRadius: 10, padding: "0.7rem 0.9rem", fontSize: "0.9rem" };
const linkBtn = { background: "none", border: "none", color: "var(--purple, #7C3AED)", cursor: "pointer", padding: 0, fontSize: "0.88rem", textDecoration: "underline" };
