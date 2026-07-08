"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { api } from "@/lib/client";
import { parseAttendees } from "@/lib/participants";
import { WorkgroupPicker } from "@/components/WorkgroupPicker";
import {
  MEETING_TYPES, WORKGROUPS, ITEM_TYPES, ITEM_STATUS,
  AGING_WARN, AGING_ESCALATE, daysSince, fmtDate, NAVY, TEAL, AMBER, RED, GREEN,
} from "@/lib/domain";

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState([]);
  const [allItems, setAllItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [groups, setGroups] = useState(WORKGROUPS);

  useEffect(() => {
    api("/api/workgroups").then((d) => {
      if (d.workgroups?.length) setGroups(d.workgroups.map((w) => w.name));
    }).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const [m, r] = await Promise.all([api("/api/meetings"), api("/api/register?includeClosed=0")]);
      setMeetings(m.meetings || []);
      setAllItems(r.items || []);
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, marginBottom: 14, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, color: NAVY, margin: 0 }}>Meetings</h1>
          <p style={{ fontSize: 13.5, color: "var(--muted)", margin: "8px 0 0", maxWidth: 620, lineHeight: 1.5 }}>
            Each meeting reviews carried items, surfaces new ones, and logs decisions. Open items roll forward automatically.
          </p>
        </div>
        <button className="btn" onClick={() => setShowForm(true)} style={primaryBtn}>+ New meeting</button>
      </div>

      {err && <div role="alert" style={errBanner}>{err}<button onClick={() => setErr("")} style={dismiss}>Dismiss</button></div>}

      {loading ? <Box>Loading meetings…</Box> :
        meetings.length === 0 ? <Box>No meetings yet. Create one to run a disciplined agenda.</Box> :
        <ul style={list}>
          {meetings.map((m) => (
            <MeetingCard key={m.id} meeting={m} allItems={allItems}
              expanded={expanded === m.id} onToggle={() => setExpanded(expanded === m.id ? null : m.id)}
              onChange={load} onError={setErr} />
          ))}
        </ul>}

      {showForm && <MeetingForm groups={groups} onGroupCreated={(g) => setGroups((p) => p.includes(g) ? p : [...p, g].sort())} onClose={() => setShowForm(false)} onCreated={() => { setShowForm(false); load(); }} onError={setErr} />}
    </div>
  );
}

function MeetingCard({ meeting, allItems, expanded, onToggle, onChange, onError }) {
  const [decision, setDecision] = useState("");
  const carried = useMemo(
    () => allItems.filter((i) => i.status !== "CLOSED" && i.originMeeting && i.originMeeting.id !== meeting.id)
      .sort((a, b) => daysSince(b.lastTouched) - daysSince(a.lastTouched)),
    [allItems, meeting.id]);
  const raisedHere = meeting.raisedItems || [];

  async function patchItem(id, body) {
    try { await api(`/api/register/${id}`, { method: "PATCH", body: JSON.stringify(body) }); onChange(); }
    catch (e) { onError(e.message); }
  }
  async function addDecision() {
    const text = decision.trim(); if (!text) return;
    try { await api("/api/decisions", { method: "POST", body: JSON.stringify({ meetingId: meeting.id, text }) }); setDecision(""); onChange(); }
    catch (e) { onError(e.message); }
  }

  return (
    <li style={card}>
      <div style={cardHead}>
        <button onClick={onToggle} aria-expanded={expanded} style={chevron} aria-label="Toggle meeting">{expanded ? "▾" : "▸"}</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <h3 style={{ fontSize: 16, fontWeight: 650, color: NAVY, margin: 0 }}>{meeting.title}</h3>
            {meeting.recurrence === "WEEKLY" && <span style={{ fontSize: 11, fontWeight: 700, color: "#5a6b78", background: "#eef2f5", padding: "2px 8px", borderRadius: 999 }}>↻ Weekly</span>}
            {meeting.visibility === "PRIVATE" && <span style={lockTag} title="Visible to invited participants only">🔒 Invited only</span>}
            {meeting.workgroup && <span style={tag}>{meeting.workgroup}</span>}
          </div>
          <div style={metaRow}>
            <span style={meta}>{fmtDate(meeting.date)}</span>
            {meeting.time && <span style={meta}>{meeting.time}</span>}
            <span style={meta}>{meeting.type}</span>
            {carried.length > 0 && <span style={{ ...meta, color: AMBER, fontWeight: 600 }}>{carried.length} carried</span>}
            {(meeting.decisions?.length > 0) && <span style={{ ...meta, color: GREEN }}>{meeting.decisions.length} decisions</span>}
          </div>
        </div>
      </div>

      {expanded && (
        <div style={cardBody}>
          {meeting.objective && <div style={objective}>{meeting.objective}</div>}
          <a href={`/api/export/minutes?meetingId=${meeting.id}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 700, color: NAVY, textDecoration: "none", border: "1px solid #cdd7df", borderRadius: 8, padding: "7px 12px", marginTop: 12 }}>
            ⤓ Minutes (.docx)</a>

          <Section title={`Carried-over items (${carried.length})`}>
            {carried.length === 0 ? <Empty>Nothing outstanding. Clean slate.</Empty> :
              carried.map((it) => {
                const stale = daysSince(it.lastTouched);
                return (
                  <div key={it.id} style={miniItem}>
                    <span style={{ ...miniDot, background: ITEM_TYPES[it.type].color }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={miniTitle}>{it.title}</div>
                      <div style={miniMeta}>{it.ownerName || it.owner?.name || "unowned"} · {ITEM_STATUS[it.status].label}
                        {stale >= AGING_WARN && <span style={{ color: stale >= AGING_ESCALATE ? RED : AMBER, fontWeight: 600 }}> · {stale}d stale</span>}</div>
                    </div>
                    <button className="btn" onClick={() => patchItem(it.id, { reviewed: true })} style={miniBtn}>Reviewed</button>
                    <button className="btn" onClick={() => patchItem(it.id, { status: "CLOSED" })} style={{ ...miniBtn, color: GREEN, borderColor: GREEN + "55" }}>Close</button>
                  </div>
                );
              })}
          </Section>

          <Section title={`Raised in this meeting (${raisedHere.length})`}
            action={<AddRaised meetingId={meeting.id} onChange={onChange} onError={onError} />}>
            {raisedHere.length === 0 ? <Empty>No new items raised yet.</Empty> :
              raisedHere.map((it) => (
                <div key={it.id} style={miniItem}>
                  <span style={{ ...miniDot, background: ITEM_TYPES[it.type].color }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ ...miniTitle, textDecoration: it.status === "CLOSED" ? "line-through" : "none" }}>{it.title}</div>
                    <div style={miniMeta}>{ITEM_TYPES[it.type].label} · {it.ownerName || it.owner?.name || "unowned"} · {ITEM_STATUS[it.status].label}</div>
                  </div>
                  {it.status !== "CLOSED" && <button className="btn" onClick={() => patchItem(it.id, { status: "CLOSED" })} style={{ ...miniBtn, color: GREEN, borderColor: GREEN + "55" }}>Close</button>}
                </div>
              ))}
          </Section>

          <Section title={`Decision log (${meeting.decisions?.length || 0})`}>
            {(meeting.decisions || []).map((d) => (
              <div key={d.id} style={decisionItem}>⚖ {d.text}{d.decidedBy?.name ? <span style={{ color: "var(--muted)" }}> · {d.decidedBy.name}</span> : null}</div>
            ))}
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <input value={decision} onChange={(e) => setDecision(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addDecision()}
                placeholder="Record a decision made" style={addInput} aria-label="Record decision" />
              <button className="btn" onClick={addDecision} style={addBtn}>+</button>
            </div>
          </Section>
        </div>
      )}
    </li>
  );
}

function AddRaised({ meetingId, onChange, onError }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState({ title: "", type: "ISSUE", ownerName: "", dueDate: "" });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setD((p) => ({ ...p, [k]: v }));

  async function save() {
    if (!d.title.trim() || !d.ownerName.trim() || !d.dueDate) { onError("Title, owner, and due date are required."); return; }
    setSaving(true);
    try { await api("/api/register", { method: "POST", body: JSON.stringify({ ...d, originMeetingId: meetingId }) });
      setD({ title: "", type: "ISSUE", ownerName: "", dueDate: "" }); setOpen(false); onChange(); }
    catch (e) { onError(e.message); } finally { setSaving(false); }
  }

  if (!open) return <button className="btn" onClick={() => setOpen(true)} style={smallBtn}>+ Raise item</button>;
  return (
    <div style={raiseBox}>
      <input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="What came up?" style={{ ...addInput, gridColumn: "1 / -1" }} autoFocus />
      <select value={d.type} onChange={(e) => set("type", e.target.value)} style={addInput}>
        {Object.entries(ITEM_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
      <input value={d.ownerName} onChange={(e) => set("ownerName", e.target.value)} placeholder="Owner" style={addInput} />
      <input type="date" value={d.dueDate} onChange={(e) => set("dueDate", e.target.value)} style={addInput} />
      <div style={{ display: "flex", gap: 6 }}>
        <button className="btn" onClick={save} disabled={saving} style={{ ...addBtn, flex: 1 }}>{saving ? "…" : "Add"}</button>
        <button className="btn" onClick={() => setOpen(false)} style={ghostBtn}>Cancel</button>
      </div>
    </div>
  );
}

function MeetingForm({ onClose, onCreated, onError, groups = WORKGROUPS, onGroupCreated }) {
  const [d, setD] = useState({ title: "", type: MEETING_TYPES[0], workgroup: "", date: new Date().toISOString().slice(0, 10), time: "", attendeesRaw: "", objective: "", visibility: "PRIVATE", recurrence: "NONE" });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setD((p) => ({ ...p, [k]: v }));
  const parsed = useMemo(() => parseAttendees(d.attendeesRaw), [d.attendeesRaw]);

  useEffect(() => { const k = (e) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);

  async function submit() {
    const e = {};
    if (!d.title.trim()) e.title = "Give the meeting a title.";
    if (!d.date) e.date = "Pick a date.";
    if (d.visibility === "PRIVATE" && parsed.length === 0) e.attendeesRaw = "A private meeting needs at least one invited participant.";
    setErrors(e); setTouched(true);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await api("/api/meetings", { method: "POST", body: JSON.stringify(d) });
      onCreated();
    } catch (er) { onError(er.message); setSaving(false); }
  }

  return (
    <div style={overlay} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="New meeting" style={modal} onClick={(e) => e.stopPropagation()}>
        <div style={modalHead}><h2 style={{ margin: 0, fontSize: 18, color: NAVY }}>New meeting</h2>
          <button className="btn" onClick={onClose} style={closeX} aria-label="Close">✕</button></div>
        <div style={modalBody}>
          <Field label="Title" error={touched && errors.title}>
            <input autoFocus value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Vendor Review: Language Line NC" style={input} /></Field>
          <div style={grid2}>
            <Field label="Type"><select value={d.type} onChange={(e) => set("type", e.target.value)} style={input}>{MEETING_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <WorkgroupPicker value={d.workgroup} groups={groups} onChange={(v) => set("workgroup", v)}
              onCreated={onGroupCreated} styles={{ field, input, label: fieldLabel }} />
          </div>
          <div style={grid2}>
            <Field label="Date" error={touched && errors.date}><input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} style={input} /></Field>
            <Field label="Time"><input type="time" value={d.time} onChange={(e) => set("time", e.target.value)} style={input} /></Field>
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13.5, color: "#3a4a55" }}>
            <input type="checkbox" checked={d.recurrence === "WEEKLY"}
              onChange={(e) => set("recurrence", e.target.checked ? "WEEKLY" : "NONE")} />
            Repeats weekly — the next occurrence is created automatically with carried items and a fresh agenda
          </label>

          <Field label="Who can see this meeting?">
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn" onClick={() => set("visibility", "PRIVATE")} aria-pressed={d.visibility === "PRIVATE"}
                style={{ ...visBtn, ...(d.visibility === "PRIVATE" ? visActive : {}) }}>🔒 Invited only</button>
              <button type="button" className="btn" onClick={() => set("visibility", "TEAM")} aria-pressed={d.visibility === "TEAM"}
                style={{ ...visBtn, ...(d.visibility === "TEAM" ? visActive : {}) }}>👥 Whole team</button>
            </div>
            <span style={{ fontSize: 11.5, color: "#8a97a1" }}>
              Invited only: notes, decisions, and items are visible just to participants and admins.
            </span>
          </Field>

          <Field label="Invitees (paste from Outlook or Teams)" error={touched && errors.attendeesRaw}
            hint="Paste the To: line as-is. Handles Last, First <email>; formats automatically.">
            <textarea value={d.attendeesRaw} onChange={(e) => set("attendeesRaw", e.target.value)} rows={3}
              placeholder={"Cranford, Jan <jan.cranford@advocatehealth.org>; Almeida, Hector <hector.almeida@advocatehealth.org>"}
              style={{ ...input, resize: "vertical", fontFamily: "inherit" }} />
          </Field>

          {parsed.length > 0 && (
            <div style={parsePreview} aria-live="polite">
              <span style={{ fontSize: 11.5, fontWeight: 700, color: TEAL, textTransform: "uppercase", letterSpacing: ".04em" }}>
                {parsed.length} participant{parsed.length === 1 ? "" : "s"} recognized
              </span>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                {parsed.map((p, i) => (
                  <span key={i} style={parseChip} title={p.email || "no email"}>
                    {p.name}{p.email ? "" : " ⚠"}
                  </span>
                ))}
              </div>
              {parsed.some((p) => !p.email) && (
                <span style={{ fontSize: 11.5, color: AMBER, marginTop: 6, display: "block" }}>
                  ⚠ Names without an email are listed on the meeting but cannot unlock access until an email is added.
                </span>
              )}
            </div>
          )}

          <Field label="Objective" hint="What does this meeting need to decide or move?"><textarea value={d.objective} onChange={(e) => set("objective", e.target.value)} rows={2} style={{ ...input, resize: "vertical" }} /></Field>
        </div>
        <div style={modalFoot}>
          <button className="btn" onClick={onClose} style={ghostBtn}>Cancel</button>
          <button className="btn" onClick={submit} disabled={saving} style={primaryBtn}>{saving ? "Creating…" : "Create meeting"}</button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, action, children }) {
  return <section style={{ marginTop: 18 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
      <h4 style={sectionH}>{title}</h4>{action}</div>
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>{children}</div>
  </section>;
}
function Field({ label, hint, error, children }) {
  return <label style={field}><span style={fieldLabel}>{label}</span>{children}
    {hint && !error && <span style={{ fontSize: 11.5, color: "#8a97a1" }}>{hint}</span>}
    {error && <span style={{ fontSize: 11.5, color: RED }}>{error}</span>}</label>;
}
function Empty({ children }) { return <p style={{ fontSize: 13, color: "#9aa7b1", margin: 0, fontStyle: "italic" }}>{children}</p>; }
function Box({ children }) { return <div style={box}>{children}</div>; }

const primaryBtn = { background: NAVY, color: "#fff", border: "none", borderRadius: 10, padding: "10px 16px", fontSize: 14, fontWeight: 600, minHeight: 44 };
const ghostBtn = { background: "#fff", color: NAVY, border: "1px solid #cdd7df", borderRadius: 10, padding: "9px 14px", fontSize: 14, fontWeight: 600, minHeight: 44 };
const smallBtn = { background: "#fff", color: NAVY, border: "1px solid #cdd7df", borderRadius: 8, padding: "6px 11px", fontSize: 13, fontWeight: 600, minHeight: 36 };
const errBanner = { background: "#fdecec", color: "#9a1c1c", border: "1px solid #f3c2c2", borderRadius: 10, padding: "10px 14px", fontSize: 13.5, marginBottom: 14, display: "flex", justifyContent: "space-between", gap: 12 };
const dismiss = { background: "transparent", border: "none", color: "#9a1c1c", fontWeight: 600, textDecoration: "underline" };
const list = { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 };
const card = { background: "#fff", border: "1px solid var(--line)", borderRadius: 14, overflow: "hidden" };
const cardHead = { display: "flex", gap: 6, padding: "14px 14px 14px 6px", alignItems: "flex-start" };
const chevron = { border: "none", background: "transparent", color: NAVY, fontSize: 16, padding: 6, minHeight: 32 };
const tag = { fontSize: 11, fontWeight: 700, color: TEAL, background: "#e3f2f2", padding: "2px 8px", borderRadius: 999 };
const metaRow = { display: "flex", flexWrap: "wrap", gap: 12, marginTop: 6 };
const meta = { fontSize: 12.5, color: "var(--muted)" };
const cardBody = { padding: "4px 16px 16px", borderTop: "1px solid #eef2f5" };
const objective = { background: "#f3f8f8", border: "1px solid #d8ecec", borderRadius: 10, padding: "10px 12px", fontSize: 13.5, color: "#2a3a44", margin: "12px 0" };
const sectionH = { fontSize: 12.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: NAVY, margin: 0 };
const miniItem = { display: "flex", alignItems: "flex-start", gap: 9, padding: "8px 10px", background: "#f8fafb", borderRadius: 8 };
const miniDot = { width: 8, height: 8, borderRadius: 999, flexShrink: 0, marginTop: 5 };
const miniTitle = { fontSize: 13.5, fontWeight: 500 };
const miniMeta = { fontSize: 11.5, color: "#8a97a1", marginTop: 2 };
const miniBtn = { border: "1px solid #d8e0e6", background: "#fff", borderRadius: 6, padding: "4px 9px", fontSize: 12, fontWeight: 600, color: "var(--muted)", minHeight: 32 };
const decisionItem = { display: "flex", gap: 8, fontSize: 13.5, background: "#f1f9f4", border: "1px solid #d4ecdd", borderRadius: 8, padding: "8px 10px" };
const addInput = { border: "1px solid #d8e0e6", borderRadius: 8, padding: "8px 10px", fontSize: 13.5, minWidth: 0, width: "100%" };
const addBtn = { background: TEAL, color: "#fff", border: "none", borderRadius: 8, padding: "0 14px", fontSize: 14, fontWeight: 600, minHeight: 40 };
const raiseBox = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, background: "#f8fafb", padding: 10, borderRadius: 8, width: "100%" };
const box = { background: "#fff", border: "1px solid var(--line)", borderRadius: 14, padding: "40px 24px", textAlign: "center", color: "var(--muted)" };
const overlay = { position: "fixed", inset: 0, background: "rgba(15,30,40,.5)", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: 16, zIndex: 50, overflowY: "auto" };
const modal = { background: "#fff", borderRadius: 16, width: "100%", maxWidth: 540, marginTop: 32, boxShadow: "0 20px 60px rgba(0,40,60,.3)" };
const modalHead = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 20px", borderBottom: "1px solid #eef2f5" };
const closeX = { border: "none", background: "transparent", fontSize: 16, color: "#7a8a96", minHeight: 32 };
const modalBody = { padding: 20, display: "flex", flexDirection: "column", gap: 16 };
const modalFoot = { display: "flex", justifyContent: "flex-end", gap: 10, padding: "16px 20px", borderTop: "1px solid #eef2f5" };
const grid2 = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 };
const field = { display: "flex", flexDirection: "column", gap: 5 };
const fieldLabel = { fontSize: 12.5, fontWeight: 600, color: "#3a4a55" };
const input = { border: "1px solid #d8e0e6", borderRadius: 9, padding: "9px 11px", fontSize: 14, width: "100%" };
const visBtn = { flex: 1, border: "1.5px solid #d8e0e6", background: "#fff", borderRadius: 9, padding: "9px 12px", fontSize: 13.5, fontWeight: 600, color: "var(--muted)", minHeight: 44 };
const visActive = { borderColor: TEAL, background: "#e3f2f2", color: TEAL };
const lockTag = { fontSize: 11, fontWeight: 700, color: "#6b5a1e", background: "#fbf2d5", padding: "2px 8px", borderRadius: 999 };
const parsePreview = { background: "#f3f8f8", border: "1px solid #d8ecec", borderRadius: 10, padding: "10px 12px" };
const parseChip = { fontSize: 12, background: "#fff", border: "1px solid #c9e2e2", color: "#2a3a44", padding: "3px 9px", borderRadius: 999 };
