"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/client";
import { fmtDate, NAVY, TEAL, RED } from "@/lib/domain";

export default function AgendaHubPage() {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try { const d = await api("/api/meetings"); setMeetings(d.meetings || []); }
    catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const addTopic = async (meetingId, topic) => {
    try { await api("/api/agenda", { method: "POST", body: JSON.stringify({ meetingId, topic }) }); load(); }
    catch (e) { setErr(e.message); }
  };
  const saveNotes = async (id, notes) => {
    try { await api(`/api/agenda/${id}`, { method: "PATCH", body: JSON.stringify({ notes }) }); }
    catch (e) { setErr(e.message); }
  };
  const removeTopic = async (id) => {
    try { await api(`/api/agenda/${id}`, { method: "DELETE" }); load(); }
    catch (e) { setErr(e.message); }
  };

  const query = q.trim().toLowerCase();
  const visible = meetings
    .map((m) => ({ m, agenda: (m.agendaItems || []).filter((a) =>
      !query || a.topic.toLowerCase().includes(query) || (a.notes || "").toLowerCase().includes(query) || m.title.toLowerCase().includes(query)) }))
    .filter(({ m, agenda }) => !query || agenda.length > 0 || m.title.toLowerCase().includes(query));

  return (
    <div>
      <h1 style={h1}>Agenda Hub</h1>
      <p style={intro}>Every meeting&apos;s agenda and running notes in one place. Search a topic to find where it was discussed.</p>
      {err && <div role="alert" style={banner}>{err}</div>}
      <input aria-label="Search agendas and notes" placeholder="Search topics and notes across all meetings"
        value={q} onChange={(e) => setQ(e.target.value)} style={search} />
      {loading ? <Box>Loading agendas…</Box> :
        visible.length === 0 ? <Box>No agenda topics match.</Box> :
        visible.map(({ m, agenda }) => (
          <section key={m.id} style={card}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
              <strong style={{ color: NAVY, fontSize: 15.5 }}>{m.title}</strong>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>{fmtDate(m.date)} · {m.type}</span>
            </div>
            {agenda.length === 0 ? <p style={emptyLine}>No agenda topics yet.</p> :
              agenda.map((a, i) => <Topic key={a.id} index={i + 1} a={a} onNotes={saveNotes} onRemove={removeTopic} />)}
            <AddTopic onAdd={(t) => addTopic(m.id, t)} />
          </section>
        ))}
    </div>
  );
}

function Topic({ index, a, onNotes, onRemove }) {
  const [open, setOpen] = useState(Boolean(a.notes));
  const [saved, setSaved] = useState(false);
  return (
    <div style={topicBox}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={num}>{index}</span>
        <button className="btn" onClick={() => setOpen(!open)} style={topicBtn} aria-expanded={open}>
          {a.topic}{a.notes && !open && <span style={hasNotes}>notes</span>}
        </button>
        <button className="btn" onClick={() => onRemove(a.id)} style={rm} aria-label="Remove topic">✕</button>
      </div>
      {open && (
        <div>
          <textarea defaultValue={a.notes || ""} rows={3} style={notesBox}
            aria-label={`Notes for ${a.topic}`}
            placeholder="Meeting notes for this topic… (saved when you click away)"
            onBlur={(e) => { onNotes(a.id, e.target.value); setSaved(true); setTimeout(() => setSaved(false), 1500); }} />
          {saved && <span style={{ fontSize: 11.5, color: "#0E7A4F", fontWeight: 700 }}>Saved ✓</span>}
        </div>
      )}
    </div>
  );
}

function AddTopic({ onAdd }) {
  const [t, setT] = useState("");
  const commit = () => { const v = t.trim(); if (!v) return; onAdd(v); setT(""); };
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
      <input value={t} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && commit()}
        placeholder="Add agenda topic" style={addInput} aria-label="Add agenda topic" />
      <button className="btn" onClick={commit} style={addBtn}>+</button>
    </div>
  );
}
function Box({ children }) { return <div style={box}>{children}</div>; }

const h1 = { fontSize: 24, fontWeight: 700, color: NAVY, margin: "0 0 4px" };
const intro = { color: "var(--muted)", fontSize: 14, margin: "0 0 16px", maxWidth: 620, lineHeight: 1.5 };
const banner = { background: "#fdecec", color: "#9a1c1c", border: "1px solid #f3c2c2", borderRadius: 10, padding: "10px 14px", fontSize: 13.5, marginBottom: 14 };
const search = { width: "100%", maxWidth: 460, border: "1px solid #d8e0e6", borderRadius: 10, padding: "11px 13px", fontSize: 14, marginBottom: 16, display: "block" };
const card = { background: "#fff", border: "1px solid var(--line)", borderRadius: 14, padding: 16, marginBottom: 12 };
const emptyLine = { fontSize: 13, color: "#9aa7b1", fontStyle: "italic", margin: 0 };
const topicBox = { background: "#f7fafb", border: "1px solid #ebf0f3", borderRadius: 10, padding: "8px 10px", marginBottom: 6 };
const num = { width: 20, height: 20, borderRadius: 999, background: "#e3f2f2", color: TEAL, fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
const topicBtn = { flex: 1, textAlign: "left", border: "none", background: "transparent", fontSize: 13.5, fontWeight: 600, padding: "4px 0", display: "flex", alignItems: "center", gap: 8 };
const hasNotes = { fontSize: 10, fontWeight: 700, color: "var(--muted)", background: "#edf1f4", padding: "1px 7px", borderRadius: 999, textTransform: "uppercase" };
const rm = { border: "none", background: "transparent", color: "#aab5bd", padding: 3 };
const notesBox = { width: "100%", boxSizing: "border-box", border: "1px solid var(--line)", borderRadius: 8, padding: "9px 11px", fontSize: 13, lineHeight: 1.55, marginTop: 7, resize: "vertical", background: "#fff" };
const addInput = { flex: 1, border: "1px solid #d8e0e6", borderRadius: 8, padding: "9px 11px", fontSize: 13.5, minWidth: 0 };
const addBtn = { background: TEAL, color: "#fff", border: "none", borderRadius: 8, padding: "0 14px", fontWeight: 700, minHeight: 40 };
const box = { background: "#fff", border: "1px solid var(--line)", borderRadius: 14, padding: "40px 24px", textAlign: "center", color: "var(--muted)" };
