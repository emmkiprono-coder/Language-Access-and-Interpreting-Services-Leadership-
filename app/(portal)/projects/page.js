"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/client";
import { fmtDate, NAVY, TEAL, AMBER, RED, GREEN, WORKGROUPS } from "@/lib/domain";

const HEALTH = { GREEN: { label: "On track", color: GREEN, bg: "#e5f2ec" },
  YELLOW: { label: "At risk", color: AMBER, bg: "#faf1df" }, RED: { label: "Off track", color: RED, bg: "#fbebea" } };

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try { const d = await api("/api/projects"); setProjects(d.projects || []); }
    catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const patch = async (id, body) => {
    try {
      const d = await api(`/api/projects/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      setProjects((prev) => prev.map((p) => (p.id === id ? { ...d.project, rollup: rollup(d.project) } : p)));
    } catch (e) { setErr(e.message); }
  };
  const rollup = (p) => {
    const total = p.items.length, closed = p.items.filter((i) => i.status === "CLOSED").length;
    return { total, closed, percent: total ? Math.round((closed / total) * 100) : 0,
      blocked: p.items.filter((i) => i.status === "BLOCKED").length };
  };

  return (
    <div>
      <div style={head}>
        <div>
          <h1 style={h1}>Projects</h1>
          <p style={intro}>Real containers: each project holds register items, milestones, and a health status that rolls up here.</p>
        </div>
        <button className="btn" onClick={() => setCreating(true)} style={primary}>+ New project</button>
      </div>
      {err && <div role="alert" style={banner}>{err}</div>}
      {loading ? <Box>Loading projects…</Box> :
        projects.length === 0 ? <Box>No projects yet. Create one, then link register items to it.</Box> :
        projects.map((p) => <ProjectCard key={p.id} p={p} patch={patch} />)}
      {creating && <NewProject onClose={() => setCreating(false)} onCreated={() => { setCreating(false); load(); }} onError={setErr} />}
    </div>
  );
}

function ProjectCard({ p, patch }) {
  const [msTitle, setMsTitle] = useState("");
  const h = HEALTH[p.health] || HEALTH.GREEN;
  const r = p.rollup || { total: 0, closed: 0, percent: 0, blocked: 0 };
  return (
    <section style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <strong style={{ fontSize: 16, color: NAVY }}>{p.name}</strong>
          {p.workgroup && <span style={tag}>{p.workgroup}</span>}
          {p.targetDate && <span style={{ fontSize: 12, color: "var(--muted)" }}>Target {fmtDate(p.targetDate)}</span>}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          {Object.entries(HEALTH).map(([k, v]) => (
            <button key={k} className="btn" onClick={() => patch(p.id, { health: k })}
              style={{ ...healthBtn, ...(p.health === k ? { background: v.bg, color: v.color, borderColor: v.color + "66", fontWeight: 700 } : {}) }}>{v.label}</button>
          ))}
        </div>
      </div>
      {p.description && <p style={{ fontSize: 13.5, color: "#33454f", lineHeight: 1.5, margin: "10px 0 0" }}>{p.description}</p>}

      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12 }}>
        <div style={track}><div style={{ ...fill, width: `${r.percent}%`, background: r.blocked ? RED : TEAL }} /></div>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: NAVY, whiteSpace: "nowrap" }}>{r.percent}% · {r.closed}/{r.total} closed{r.blocked ? ` · ${r.blocked} blocked` : ""}</span>
      </div>

      <h3 style={secH}>Milestones</h3>
      {(p.milestones || []).length === 0 && <p style={emptyLine}>No milestones yet.</p>}
      {(p.milestones || []).map((m) => (
        <div key={m.id} style={msRow}>
          <button className="btn" role="checkbox" aria-checked={m.done}
            onClick={() => patch(p.id, { action: "toggleMilestone", milestoneId: m.id })}
            style={{ ...msCheck, ...(m.done ? { background: GREEN, borderColor: GREEN, color: "#fff" } : {}) }}>{m.done ? "✓" : ""}</button>
          <span style={{ flex: 1, fontSize: 13.5, textDecoration: m.done ? "line-through" : "none", color: m.done ? "#9aa7b1" : "inherit" }}>{m.title}</span>
          {m.due && <span style={{ fontSize: 12, color: !m.done && new Date(m.due) < new Date() ? RED : "var(--muted)" }}>{fmtDate(m.due)}</span>}
          <button className="btn" onClick={() => patch(p.id, { action: "removeMilestone", milestoneId: m.id })} style={rm} aria-label="Remove milestone">✕</button>
        </div>
      ))}
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <input value={msTitle} onChange={(e) => setMsTitle(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && msTitle.trim()) { patch(p.id, { action: "addMilestone", title: msTitle.trim() }); setMsTitle(""); } }}
          placeholder="Add milestone" style={addInput} aria-label="Add milestone" />
        <button className="btn" onClick={() => { if (msTitle.trim()) { patch(p.id, { action: "addMilestone", title: msTitle.trim() }); setMsTitle(""); } }} style={addBtn}>+</button>
      </div>

      <h3 style={secH}>Items in this project ({p.items.length})</h3>
      {p.items.length === 0
        ? <p style={emptyLine}>Link items from the register: open an item&apos;s case file and set its project.</p>
        : p.items.map((i) => (
          <div key={i.id} style={itemRow}>
            <span style={{ flex: 1, fontSize: 13, textDecoration: i.status === "CLOSED" ? "line-through" : "none" }}>{i.title}</span>
            <span style={{ fontSize: 11.5, color: "var(--muted)" }}>{i.ownerName || "unowned"}</span>
          </div>))}
    </section>
  );
}

function NewProject({ onClose, onCreated, onError }) {
  const [d, setD] = useState({ name: "", description: "", workgroup: "", targetDate: "" });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setD((p) => ({ ...p, [k]: v }));
  const submit = async () => {
    if (!d.name.trim()) { onError("Give the project a name."); return; }
    setSaving(true);
    try { await api("/api/projects", { method: "POST", body: JSON.stringify(d) }); onCreated(); }
    catch (e) { onError(e.message); setSaving(false); }
  };
  return (
    <div style={overlay} onClick={onClose}>
      <div role="dialog" aria-modal="true" style={modal} onClick={(e) => e.stopPropagation()}>
        <div style={modalHead}><strong style={{ color: NAVY, fontSize: 17 }}>New project</strong>
          <button className="btn" onClick={onClose} style={rm} aria-label="Close">✕</button></div>
        <div style={modalBody}>
          <label style={field}><span style={lbl}>Name</span>
            <input autoFocus value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. VRI-to-OPI Conversion — Phase 2" style={input} /></label>
          <label style={field}><span style={lbl}>Description</span>
            <textarea value={d.description} onChange={(e) => set("description", e.target.value)} rows={2} style={{ ...input, resize: "vertical" }} /></label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label style={field}><span style={lbl}>Workgroup</span>
              <select value={d.workgroup} onChange={(e) => set("workgroup", e.target.value)} style={input}>
                <option value="">None</option>{WORKGROUPS.map((w) => <option key={w}>{w}</option>)}</select></label>
            <label style={field}><span style={lbl}>Target date</span>
              <input type="date" value={d.targetDate} onChange={(e) => set("targetDate", e.target.value)} style={input} /></label>
          </div>
        </div>
        <div style={modalFoot}>
          <button className="btn" onClick={onClose} style={ghost}>Cancel</button>
          <button className="btn" onClick={submit} disabled={saving} style={primary}>{saving ? "Creating…" : "Create project"}</button>
        </div>
      </div>
    </div>
  );
}
function Box({ children }) { return <div style={box}>{children}</div>; }

const head = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14, flexWrap: "wrap", marginBottom: 6 };
const h1 = { fontSize: 24, fontWeight: 700, color: NAVY, margin: 0 };
const intro = { color: "var(--muted)", fontSize: 14, margin: "8px 0 14px", maxWidth: 620, lineHeight: 1.5 };
const banner = { background: "#fdecec", color: "#9a1c1c", border: "1px solid #f3c2c2", borderRadius: 10, padding: "10px 14px", fontSize: 13.5, marginBottom: 14 };
const card = { background: "#fff", border: "1px solid var(--line)", borderRadius: 14, padding: 18, marginBottom: 14 };
const tag = { fontSize: 11, fontWeight: 700, color: TEAL, background: "#e3f2f2", padding: "2px 9px", borderRadius: 999 };
const healthBtn = { border: "1px solid #d8e0e6", background: "#fff", borderRadius: 8, padding: "6px 11px", fontSize: 12, color: "var(--muted)", minHeight: 36 };
const track = { flex: 1, height: 9, background: "#eef2f5", borderRadius: 999, overflow: "hidden" };
const fill = { height: "100%", borderRadius: 999, transition: "width .4s ease" };
const secH = { fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: NAVY, margin: "16px 0 7px" };
const emptyLine = { fontSize: 13, color: "#9aa7b1", fontStyle: "italic", margin: 0 };
const msRow = { display: "flex", alignItems: "center", gap: 9, padding: "5px 0" };
const msCheck = { width: 20, height: 20, borderRadius: 6, border: "2px solid #c2cdd5", background: "#fff", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
const rm = { border: "none", background: "transparent", color: "#aab5bd", padding: 3 };
const addInput = { flex: 1, border: "1px solid #d8e0e6", borderRadius: 8, padding: "8px 10px", fontSize: 13, minWidth: 0 };
const addBtn = { background: TEAL, color: "#fff", border: "none", borderRadius: 8, padding: "0 13px", fontWeight: 700, minHeight: 38 };
const itemRow = { display: "flex", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: "1px solid #f2f5f7" };
const overlay = { position: "fixed", inset: 0, background: "rgba(15,30,40,.5)", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: 16, zIndex: 50, overflowY: "auto" };
const modal = { background: "#fff", borderRadius: 16, width: "100%", maxWidth: 500, marginTop: 32, boxShadow: "0 20px 60px rgba(0,40,60,.3)" };
const modalHead = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 19px", borderBottom: "1px solid #eef2f5" };
const modalBody = { padding: 19, display: "flex", flexDirection: "column", gap: 13 };
const modalFoot = { display: "flex", justifyContent: "flex-end", gap: 9, padding: "14px 19px", borderTop: "1px solid #eef2f5" };
const field = { display: "flex", flexDirection: "column", gap: 5 };
const lbl = { fontSize: 12, fontWeight: 600, color: "#3a4a55" };
const input = { border: "1px solid #d8e0e6", borderRadius: 9, padding: "9px 11px", fontSize: 13.5, width: "100%", boxSizing: "border-box" };
const primary = { background: NAVY, color: "#fff", border: "none", borderRadius: 10, padding: "10px 16px", fontSize: 14, fontWeight: 600, minHeight: 44 };
const ghost = { background: "#fff", color: NAVY, border: "1px solid #cdd7df", borderRadius: 10, padding: "9px 14px", fontSize: 14, fontWeight: 600, minHeight: 44 };
const box = { background: "#fff", border: "1px solid var(--line)", borderRadius: 14, padding: "40px 24px", textAlign: "center", color: "var(--muted)" };
