"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { api } from "@/lib/client";
import { WorkgroupPicker } from "@/components/WorkgroupPicker";
import { useSession } from "next-auth/react";
import {
  ITEM_TYPES, ITEM_STATUS, WORKGROUPS, AGING_WARN, AGING_ESCALATE,
  daysSince, fmtDate, NAVY, TEAL, AMBER, RED, GREEN,
} from "@/lib/domain";

export default function RegisterPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [groupFilter, setGroupFilter] = useState("All");
  const [showClosed, setShowClosed] = useState(false);
  const [groups, setGroups] = useState(WORKGROUPS);
  const [people, setPeople] = useState([]);
  const [mine, setMine] = useState(false);
  const { data: session } = useSession();
  const myName = session?.user?.name || "";
  const myId = session?.user?.id || "";

  useEffect(() => {
    api("/api/workgroups").then((d) => {
      if (d.workgroups?.length) setGroups(d.workgroups.map((w) => w.name));
    }).catch(() => { /* fall back to standing list */ });
    api("/api/roster").then((d) => {
      setPeople((d.roster || []).map((r) => r.name));
    }).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const data = await api(`/api/register?includeClosed=${showClosed ? "1" : "0"}`);
      setItems(data.items || []);
      if (data.ownerNames?.length) {
        setPeople((prev) => {
          const map = new Map(prev.map((n) => [n.toLowerCase(), n]));
          data.ownerNames.forEach((n) => map.set(n.toLowerCase(), n));
          return [...map.values()].sort();
        });
      }
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, [showClosed]);

  useEffect(() => { load(); }, [load]);

  const patch = useCallback(async (id, body) => {
    try {
      const data = await api(`/api/register/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      setItems((prev) => prev.map((it) => (it.id === id ? data.item : it)));
    } catch (e) { setErr(e.message); }
  }, []);

  const remove = useCallback(async (id) => {
    try {
      await api(`/api/register/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((it) => it.id !== id));
    } catch (e) { setErr(e.message); }
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((i) => showClosed || i.status !== "CLOSED")
      .filter((i) => typeFilter === "All" || i.type === typeFilter)
      .filter((i) => groupFilter === "All" || i.workgroup === groupFilter)
      .filter((i) => !mine || i.ownerId === myId || (myName && (i.ownerName || "").toLowerCase() === myName.toLowerCase()))
      .filter((i) => !q || i.title.toLowerCase().includes(q) ||
        (i.ownerName || "").toLowerCase().includes(q) || (i.note || "").toLowerCase().includes(q))
      .sort((a, b) => {
        const ac = a.status === "CLOSED", bc = b.status === "CLOSED";
        if (ac !== bc) return ac ? 1 : -1;
        return daysSince(b.lastTouched) - daysSince(a.lastTouched);
      });
  }, [items, query, typeFilter, groupFilter, showClosed, mine, myId, myName]);

  const summary = useMemo(() => {
    const open = items.filter((i) => i.status !== "CLOSED");
    return {
      escalated: open.filter((i) => daysSince(i.lastTouched) >= AGING_ESCALATE).length,
      aging: open.filter((i) => { const d = daysSince(i.lastTouched); return d >= AGING_WARN && d < AGING_ESCALATE; }).length,
      blocked: open.filter((i) => i.status === "BLOCKED").length,
      noOwner: open.filter((i) => !i.ownerName && !i.ownerId).length,
    };
  }, [items]);

  return (
    <div>
      <PageHead title="Issues"
        intro="Every issue, project, workgroup matter, and follow-up lives here until closed. Items carry across meetings so nothing is dropped."
        action={<span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a href="/api/export/register" style={{ ...ghostBtn, textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Export CSV</a>
          <button className="btn" onClick={() => setShowForm(true)} style={primaryBtn}>+ Add item</button>
        </span>} />

      {err && <div role="alert" style={errBanner}>{err} <button onClick={() => setErr("")} style={dismiss}>Dismiss</button></div>}

      {(summary.escalated || summary.aging || summary.blocked || summary.noOwner) > 0 && (
        <div style={healthRow}>
          {summary.escalated > 0 && <Pill color={RED} label={`${summary.escalated} escalated (30d+ stale)`} />}
          {summary.aging > 0 && <Pill color={AMBER} label={`${summary.aging} aging (14d+)`} />}
          {summary.blocked > 0 && <Pill color={RED} label={`${summary.blocked} blocked`} />}
          {summary.noOwner > 0 && <Pill color={AMBER} label={`${summary.noOwner} unowned`} />}
        </div>
      )}

      <div style={controls}>
        <input aria-label="Search items" placeholder="Search items, owners, notes"
          value={query} onChange={(e) => setQuery(e.target.value)} style={search} />
        <select aria-label="Filter type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={select}>
          <option>All</option>
          {Object.entries(ITEM_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select aria-label="Filter workgroup" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} style={select}>
          <option>All</option>
          {groups.map((w) => <option key={w}>{w}</option>)}
        </select>
        <button className="btn" onClick={() => setMine(!mine)} aria-pressed={mine}
          style={{ ...mineChip, ...(mine ? mineChipOn : {}) }}>Assigned to me</button>
        <label style={toggle}>
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Show closed
        </label>
        <datalist id="lais-people">{people.map((n) => <option key={n} value={n} />)}</datalist>
      </div>

      {loading ? <Skeleton /> :
        items.length === 0 ? <Empty title="The register is empty" text="Add the issues, projects, and follow-ups your team tracks." onAdd={() => setShowForm(true)} /> :
        filtered.length === 0 ? <Empty title="Nothing matches" text="No items fit your filters." /> :
        <ul style={list}>
          {filtered.map((it) => <ItemRow key={it.id} item={it} onPatch={patch} onRemove={remove} />)}
        </ul>}

      {showForm && <AddItemForm groups={groups} onGroupCreated={(g) => setGroups((p) => p.includes(g) ? p : [...p, g].sort())} onClose={() => setShowForm(false)} onCreated={(it) => { setItems((p) => [it, ...p]); setShowForm(false); }} onError={setErr} />}
    </div>
  );
}

function ItemRow({ item, onPatch, onRemove }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const t = ITEM_TYPES[item.type] || ITEM_TYPES.FOLLOWUP;
  const stale = daysSince(item.lastTouched);
  const closed = item.status === "CLOSED";
  const escalate = !closed && stale >= AGING_ESCALATE;
  const aging = !closed && stale >= AGING_WARN && stale < AGING_ESCALATE;
  const overdue = !closed && item.dueDate && new Date(item.dueDate) < new Date(new Date().toDateString());
  const border = escalate ? RED : aging ? AMBER : t.color;
  const owner = item.owner?.name || item.ownerName;

  return (
    <li style={{ ...card, borderLeft: `4px solid ${border}`, opacity: closed ? 0.65 : 1 }}>
      <div style={rowHead}>
        <button onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${item.title}`} style={chevron}>{open ? "▾" : "▸"}</button>
        <span style={{ ...typeBadge, color: t.color, background: t.bg }}>{t.label}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ ...itemTitle, textDecoration: closed ? "line-through" : "none" }}>{item.title}</h3>
          <div style={metaRow}>
            <span style={{ ...statusChip, color: ITEM_STATUS[item.status].color, background: ITEM_STATUS[item.status].bg }}>{ITEM_STATUS[item.status].label}</span>
            {owner ? <span style={meta}>{owner}</span> : <span style={{ ...meta, color: AMBER, fontWeight: 600 }}>No owner</span>}
            {item.dueDate && <span style={{ ...meta, ...(overdue ? { color: RED, fontWeight: 600 } : {}) }}>{overdue ? "Overdue " : "Due "}{fmtDate(item.dueDate)}</span>}
            {item.workgroup && <span style={meta}>{item.workgroup}</span>}
            {(escalate || aging) && <span style={{ ...meta, color: escalate ? RED : AMBER, fontWeight: 600 }}>{stale}d untouched</span>}
          </div>
        </div>
      </div>

      {open && (
        <div style={rowBody}>
          {escalate && <div style={escalateNote}>Escalate: untouched for {stale} days. Move it forward, reassign, or close it.</div>}
          {item.note && <p style={noteBox}>{item.note}</p>}

          <div style={{ ...ctrlLabel }}>Status</div>
          <div style={statusBtns}>
            {Object.entries(ITEM_STATUS).map(([k, v]) => (
              <button key={k} className="btn" onClick={() => onPatch(item.id, { status: k })}
                style={{ ...statusBtn, ...(item.status === k ? { background: v.bg, color: v.color, borderColor: v.color + "55", fontWeight: 600 } : {}) }}>{v.label}</button>
            ))}
          </div>

          <div style={inlineFields}>
            <label style={field}><span style={ctrlLabel}>Owner</span>
              <input list="lais-people" defaultValue={owner || ""} placeholder="Assign to…"
                onBlur={(e) => e.target.value !== (owner || "") && onPatch(item.id, { ownerName: e.target.value })} style={mini} /></label>
            <label style={field}><span style={ctrlLabel}>Due</span>
              <input type="date" defaultValue={item.dueDate ? item.dueDate.slice(0, 10) : ""}
                onChange={(e) => onPatch(item.id, { dueDate: e.target.value })} style={mini} /></label>
          </div>

          <button className="btn" onClick={() => onPatch(item.id, { reviewed: true })} style={touchBtn}>✓ Mark reviewed today</button>

          <div style={history}>
            {item.originMeeting && <p style={hist}>→ Raised in <strong>{item.originMeeting.title}</strong> ({fmtDate(item.originMeeting.date)})</p>}
            {(item.events || []).map((e) => <p key={e.id} style={hist}>• {e.event}{e.actor?.name ? ` · ${e.actor.name}` : ""} · {fmtDate(e.createdAt)}</p>)}
          </div>

          <div style={foot}>
            {confirm ? (
              <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ fontSize: 13, color: "var(--muted)" }}>Remove from register?</span>
                <button className="btn" onClick={() => onRemove(item.id)} style={dangerBtn}>Remove</button>
                <button className="btn" onClick={() => setConfirm(false)} style={ghostBtn}>Keep</button>
              </span>
            ) : <button className="btn" onClick={() => setConfirm(true)} style={removeLink}>Remove item</button>}
          </div>
        </div>
      )}
    </li>
  );
}

function AddItemForm({ onClose, onCreated, onError, groups = WORKGROUPS, onGroupCreated }) {
  const [draft, setDraft] = useState({ title: "", type: "FOLLOWUP", workgroup: "", ownerName: "", dueDate: "", status: "OPEN", note: "", priority: "MEDIUM" });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const validate = (d) => {
    const e = {};
    if (!d.title.trim()) e.title = "Describe the item.";
    if (!d.ownerName.trim()) e.ownerName = "Every tracked item needs an owner.";
    if (!d.dueDate) e.dueDate = "Set a due or review-by date.";
    return e;
  };

  async function submit() {
    const e = validate(draft); setErrors(e); setTouched(true);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      const data = await api("/api/register", { method: "POST", body: JSON.stringify(draft) });
      onCreated(data.item);
    } catch (er) { onError(er.message); setSaving(false); }
  }

  return (
    <div style={overlay} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Add tracked item" style={modal} onClick={(e) => e.stopPropagation()}>
        <div style={modalHead}><h2 style={{ margin: 0, fontSize: 18, color: NAVY }}>Add tracked item</h2>
          <button className="btn" onClick={onClose} style={closeX} aria-label="Close">✕</button></div>
        <div style={modalBody}>
          <Field label="What is it?" error={touched && errors.title}>
            <input autoFocus value={draft.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Language Line NC rates exceed benchmark" style={input} />
          </Field>
          <Field label="Type">
            <div style={typeGrid}>
              {Object.entries(ITEM_TYPES).map(([k, v]) => (
                <button key={k} className="btn" type="button" onClick={() => set("type", k)} aria-pressed={draft.type === k}
                  style={{ ...typeOpt, ...(draft.type === k ? { borderColor: v.color, background: v.bg, color: v.color } : {}) }}>{v.label}</button>
              ))}
            </div>
          </Field>
          <div style={grid2}>
            <Field label="Owner" hint="Required" error={touched && errors.ownerName}>
              <input list="lais-people" value={draft.ownerName} onChange={(e) => set("ownerName", e.target.value)} placeholder="Start typing a name…" style={input} /></Field>
            <Field label="Due / review by" hint="Required" error={touched && errors.dueDate}>
              <input type="date" value={draft.dueDate} onChange={(e) => set("dueDate", e.target.value)} style={input} /></Field>
          </div>
          <div style={grid2}>
            <WorkgroupPicker value={draft.workgroup} groups={groups} onChange={(v) => set("workgroup", v)}
              onCreated={onGroupCreated} styles={{ field, input, label: fieldLabel }} />
            <Field label="Priority">
              <select value={draft.priority} onChange={(e) => set("priority", e.target.value)} style={input}>
                <option value="HIGH">⚑ High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option>
              </select></Field>
            <Field label="Status">
              <select value={draft.status} onChange={(e) => set("status", e.target.value)} style={input}>
                {Object.entries(ITEM_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
          </div>
          <Field label="Notes" hint="Context, links, background">
            <textarea value={draft.note} onChange={(e) => set("note", e.target.value)} rows={2} style={{ ...input, resize: "vertical" }} /></Field>
        </div>
        <div style={modalFoot}>
          <button className="btn" onClick={onClose} style={ghostBtn}>Cancel</button>
          <button className="btn" onClick={submit} disabled={saving} style={primaryBtn}>{saving ? "Saving…" : "Add to register"}</button>
        </div>
      </div>
    </div>
  );
}

/* shared bits */
function PageHead({ title, intro, action }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: NAVY, margin: 0 }}>{title}</h1>
        {action}
      </div>
      {intro && <p style={{ fontSize: 13.5, color: "var(--muted)", margin: "8px 0 0", maxWidth: 640, lineHeight: 1.5 }}>{intro}</p>}
    </div>
  );
}
function Field({ label, hint, error, children }) {
  return <label style={field}><span style={fieldLabel}>{label}</span>{children}
    {hint && !error && <span style={{ fontSize: 11.5, color: "#8a97a1" }}>{hint}</span>}
    {error && <span style={{ fontSize: 11.5, color: RED }}>{error}</span>}</label>;
}
function Pill({ color, label }) { return <span style={{ ...pill, color, borderColor: color + "44" }}>{label}</span>; }
function Empty({ title, text, onAdd }) {
  return <div style={emptyBox}><h3 style={{ margin: 0, color: NAVY }}>{title}</h3><p style={{ color: "var(--muted)", fontSize: 14 }}>{text}</p>
    {onAdd && <button className="btn" onClick={onAdd} style={primaryBtn}>+ Add your first item</button>}</div>;
}
function Skeleton() { return <div style={emptyBox}><p style={{ color: "var(--muted)" }}>Loading register…</p></div>; }

/* styles */
const primaryBtn = { background: NAVY, color: "#fff", border: "none", borderRadius: 10, padding: "10px 16px", fontSize: 14, fontWeight: 600, minHeight: 44 };
const ghostBtn = { background: "#fff", color: NAVY, border: "1px solid #cdd7df", borderRadius: 10, padding: "9px 14px", fontSize: 14, fontWeight: 600, minHeight: 44 };
const dangerBtn = { background: RED, color: "#fff", border: "none", borderRadius: 8, padding: "7px 13px", fontSize: 13, fontWeight: 600 };
const errBanner = { background: "#fdecec", color: "#9a1c1c", border: "1px solid #f3c2c2", borderRadius: 10, padding: "10px 14px", fontSize: 13.5, marginBottom: 14, display: "flex", justifyContent: "space-between", gap: 12 };
const dismiss = { background: "transparent", border: "none", color: "#9a1c1c", fontWeight: 600, textDecoration: "underline" };
const healthRow = { display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 };
const pill = { fontSize: 12.5, fontWeight: 600, background: "#fff", border: "1px solid", borderRadius: 999, padding: "5px 11px" };
const controls = { display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap", alignItems: "center" };
const search = { flex: 1, minWidth: 200, border: "1px solid #d8e0e6", borderRadius: 10, padding: "10px 12px", fontSize: 14 };
const select = { border: "1px solid #d8e0e6", borderRadius: 10, padding: "10px 12px", fontSize: 14, background: "#fff" };
const toggle = { display: "inline-flex", alignItems: "center", gap: 6, color: "var(--muted)", fontSize: 13 };
const mineChip = { border: "1px solid #d8e0e6", background: "#fff", borderRadius: 999, padding: "9px 14px", fontSize: 12.5, fontWeight: 700, color: "var(--muted)", minHeight: 40 };
const mineChipOn = { borderColor: TEAL, background: "#e3f2f2", color: TEAL };
const list = { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 };
const card = { background: "#fff", border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden" };
const rowHead = { display: "flex", gap: 8, padding: "12px 14px 12px 6px", alignItems: "flex-start" };
const chevron = { border: "none", background: "transparent", color: NAVY, fontSize: 16, padding: 4, minHeight: 32 };
const typeBadge = { fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 6, whiteSpace: "nowrap", marginTop: 2 };
const itemTitle = { fontSize: 15, fontWeight: 600, margin: 0, lineHeight: 1.3 };
const metaRow = { display: "flex", flexWrap: "wrap", gap: 10, marginTop: 6, alignItems: "center" };
const meta = { fontSize: 12.5, color: "var(--muted)" };
const statusChip = { fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999 };
const rowBody = { padding: "0 14px 14px 14px", borderTop: "1px solid #eef2f5" };
const escalateNote = { background: "#fdecec", color: RED, border: "1px solid #f3c2c2", borderRadius: 10, padding: "9px 12px", fontSize: 13, margin: "12px 0", fontWeight: 500 };
const noteBox = { fontSize: 13.5, color: "#3a4a55", lineHeight: 1.5, background: "#f6f8fa", padding: "10px 12px", borderRadius: 8 };
const ctrlLabel = { fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: "#8a97a1", marginTop: 12, marginBottom: 6 };
const statusBtns = { display: "flex", gap: 6, flexWrap: "wrap" };
const statusBtn = { border: "1px solid #d8e0e6", background: "#fff", borderRadius: 8, padding: "6px 12px", fontSize: 13, color: "var(--muted)", minHeight: 40 };
const inlineFields = { display: "flex", gap: 12, flexWrap: "wrap", marginTop: 12 };
const field = { display: "flex", flexDirection: "column", gap: 5, flex: 1, minWidth: 130 };
const fieldLabel = { fontSize: 12.5, fontWeight: 600, color: "#3a4a55" };
const mini = { border: "1px solid #d8e0e6", borderRadius: 8, padding: "7px 10px", fontSize: 13.5, width: "100%" };
const touchBtn = { background: "#e3f2f2", color: TEAL, border: "none", borderRadius: 8, padding: "9px 14px", fontSize: 13.5, fontWeight: 600, marginTop: 12, minHeight: 44 };
const history = { marginTop: 14, paddingTop: 12, borderTop: "1px dashed var(--line)" };
const hist = { fontSize: 12, color: "#8a97a1", margin: "0 0 3px" };
const foot = { marginTop: 14, paddingTop: 12, borderTop: "1px solid #eef2f5" };
const removeLink = { border: "none", background: "transparent", color: "#a05050", fontSize: 12.5 };
const overlay = { position: "fixed", inset: 0, background: "rgba(15,30,40,.5)", display: "flex", justifyContent: "center", alignItems: "flex-start", padding: 16, zIndex: 50, overflowY: "auto" };
const modal = { background: "#fff", borderRadius: 16, width: "100%", maxWidth: 540, marginTop: 32, boxShadow: "0 20px 60px rgba(0,40,60,.3)" };
const modalHead = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 20px", borderBottom: "1px solid #eef2f5" };
const closeX = { border: "none", background: "transparent", fontSize: 16, color: "#7a8a96", minHeight: 32 };
const modalBody = { padding: 20, display: "flex", flexDirection: "column", gap: 16 };
const grid2 = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 };
const input = { border: "1px solid #d8e0e6", borderRadius: 9, padding: "9px 11px", fontSize: 14, width: "100%" };
const typeGrid = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 };
const typeOpt = { border: "1.5px solid #d8e0e6", background: "#fff", borderRadius: 9, padding: "9px 12px", fontSize: 13.5, fontWeight: 600, color: "var(--muted)", minHeight: 44 };
const modalFoot = { display: "flex", justifyContent: "flex-end", gap: 10, padding: "16px 20px", borderTop: "1px solid #eef2f5" };
const emptyBox = { display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center", padding: "56px 24px", background: "#fff", border: "1px solid var(--line)", borderRadius: 16 };
