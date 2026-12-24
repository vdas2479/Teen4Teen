import { useRef, useState } from "react";

// Tracks one visible success/error message and runs admin actions so failures are never silent.
export function useAdminAction() {
  const [notice, setNotice] = useState(null); // { type: "ok" | "error", text }
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);

  // Shows a message; success messages fade after a few seconds, errors stay until dismissed.
  function show(type, text) {
    clearTimeout(timer.current);
    setNotice({ type, text });
    if (type === "ok") timer.current = setTimeout(() => setNotice(null), 4000);
  }

  // Runs an async action, showing `successText` if it works or the server's error if it doesn't.
  // Returns true on success so callers can reset forms only when the save really happened.
  async function run(fn, successText) {
    setBusy(true);
    try {
      await fn();
      if (successText) show("ok", successText);
      return true;
    } catch (e) {
      show("error", e.message || "Something went wrong.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { notice, busy, run, show, clear: () => setNotice(null) };
}

// Banner that displays the current admin message, styled green for success and red for problems.
export function AdminNotice({ notice, onClose }) {
  if (!notice) return null;
  const ok = notice.type === "ok";
  return (
    <div role={ok ? "status" : "alert"} style={{
      background: ok ? "#F0FDF4" : "#FEF2F2",
      color: ok ? "#166534" : "#991B1B",
      border: `1px solid ${ok ? "#BBF7D0" : "#FECACA"}`,
      borderRadius: 10, padding: "0.7rem 1rem", marginBottom: "1rem", fontSize: "0.9rem",
      display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.8rem",
      position: "sticky", top: "0.5rem", zIndex: 5
    }}>
      <span>{ok ? "✓ " : "⚠ "}{notice.text}</span>
      <button onClick={onClose} aria-label="Dismiss" style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", fontWeight: 700 }}>✕</button>
    </div>
  );
}
