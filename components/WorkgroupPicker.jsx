"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { TEAL } from "@/lib/domain";

/* Workgroup dropdown with an inline "add new" flow.
   New groups are created via /api/workgroups and available team-wide. */
export function WorkgroupPicker({ value, groups, onChange, onCreated, styles }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const NEW = "__new__";
  const S = styles;

  async function commit() {
    const v = name.trim();
    if (!v) { setErr("Enter a workgroup name."); return; }
    setBusy(true); setErr("");
    try {
      const data = await api("/api/workgroups", { method: "POST", body: JSON.stringify({ name: v }) });
      const created = data.workgroup?.name || v;
      onCreated?.(created);
      onChange(created);
      setName(""); setAdding(false);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  if (adding) {
    return (
      <label style={S.field}><span style={S.label ?? S.lbl}>New workgroup name</span>
        <div style={{ display: "flex", gap: 6 }}>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } if (e.key === "Escape") setAdding(false); }}
            placeholder="e.g. Translation Services" style={S.input} aria-label="New workgroup name" />
          <button type="button" className="btn" onClick={commit} disabled={busy}
            style={{ background: TEAL, color: "#fff", border: "none", borderRadius: 8, padding: "0 14px", fontSize: 13, fontWeight: 700, minHeight: 44 }}>
            {busy ? "…" : "Add"}</button>
          <button type="button" className="btn" onClick={() => { setName(""); setErr(""); setAdding(false); }}
            style={{ background: "#fff", color: "#5a6b78", border: "1px solid #cdd7df", borderRadius: 8, padding: "0 12px", fontSize: 13, minHeight: 44 }}>Cancel</button>
        </div>
        {err
          ? <span style={{ fontSize: 11.5, color: "#B42318" }}>{err}</span>
          : <span style={{ fontSize: 11.5, color: "#8a97a1" }}>The new workgroup becomes available across the portal immediately.</span>}
      </label>
    );
  }
  return (
    <label style={S.field}><span style={S.label ?? S.lbl}>Workgroup</span>
      <select value={value || ""} style={S.input}
        onChange={(e) => { if (e.target.value === NEW) setAdding(true); else onChange(e.target.value); }}>
        <option value="">None</option>
        {groups.map((w) => <option key={w}>{w}</option>)}
        <option value={NEW}>+ Add new workgroup…</option>
      </select>
    </label>
  );
}
