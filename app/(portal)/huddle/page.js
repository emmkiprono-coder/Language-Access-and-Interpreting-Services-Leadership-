"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/client";
import { REGIONS, NAVY, TEAL, GREEN } from "@/lib/domain";

export default function DailyHuddlePage() {
  const [dateKey, setDateKey] = useState(new Date().toISOString().slice(0, 10));
  const [huddle, setHuddle] = useState(null);
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try {
      const [h, r] = await Promise.all([
        api(`/api/huddles?date=${dateKey}`),
        api("/api/roster"),
      ]);
      setHuddle(h.huddle); setRoster(r.roster || []);
    } catch (e) { setErr(e.message); }
    finally { setLoading(false); }
  }, [dateKey]);
  useEffect(() => { load(); }, [load]);

  const patch = useCallback(async (body) => {
    try {
      const d = await api("/api/huddles", { method: "PATCH", body: JSON.stringify({ date: dateKey, ...body }) });
      setHuddle(d.huddle);
    } catch (e) { setErr(e.message); }
  }, [dateKey]);

  const shift = (n) => {
    const d = new Date(dateKey + "T00:00:00");
    d.setDate(d.getDate() + n);
    setDateKey(d.toISOString().slice(0, 10));
  };

  const reportFor = (memberId) => (huddle?.reports || []).find((r) => r.rosterMemberId === memberId);
  const presentCount = (huddle?.reports || []).filter((r) => r.present).length;
  const lookBack = (huddle?.entries || []).filter((e) => e.kind === "LOOK_BACK");
  const lookAhead = (huddle?.entries || []).filter((e) => e.kind === "LOOK_AHEAD");

  return (
    <div>
      <div style={head}>
        <div>
          <h1 style={h1}>Daily Huddle</h1>
          <p style={intro}>Roll call, per-leader report-outs, and the Look Back / Look Ahead board for the day.</p>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button className="btn" onClick={() => shift(-1)} style={navBtn} aria-label="Previous day">‹</button>
          <input type="date" value={dateKey} onChange={(e) => e.target.value && setDateKey(e.target.value)} style={dateInput} aria-label="Huddle date" />
          <button className="btn" onClick={() => shift(1)} style={navBtn} aria-label="Next day">›</button>
        </div>
      </div>
      {err && <div role="alert" style={banner}>{err}</div>}
      {loading || !huddle ? <Box>Loading huddle…</Box> : (
        <>
          <div style={topRow}>
            <div style={counterCard}>
              <div>
                <div style={{ fontSize: 12, color: "var(--muted)", fontWeight: 600 }}>Days since last serious safety event</div>
                <div style={{ fontSize: 44, fontWeight: 800, color: GREEN, lineHeight: 1 }}>{huddle.daysSinceSafetyEvent}</div>
              </div>
              <div style={{ display: "flex", gap: 7 }}>
                <button className="btn" onClick={() => patch({ daysSinceSafetyEvent: Math.max(0, huddle.daysSinceSafetyEvent - 1) })} style={step} aria-label="Decrease">−</button>
                <button className="btn" onClick={() => patch({ daysSinceSafetyEvent: huddle.daysSinceSafetyEvent + 1 })} style={step} aria-label="Increase">+</button>
                <button className="btn" onClick={() => patch({ daysSinceSafetyEvent: 0 })} style={reset}>Reset</button>
              </div>
            </div>
            <label style={focusCard}>
              <span style={cardLbl}>This week&apos;s high-reliability focus</span>
              <input defaultValue={huddle.reliabilityFocus || ""} onBlur={(e) => patch({ reliabilityFocus: e.target.value })}
                placeholder="Focus topic and short message" style={input} />
            </label>
          </div>

          <div style={twoCol}>
            <EntryList title="Look Back — past 24 hours" tone={NAVY} items={lookBack}
              onAdd={(text, by) => patch({ action: "addEntry", kind: "LOOK_BACK", text, reportedBy: by })}
              onEdit={(id, text) => patch({ action: "editEntry", entryId: id, text })}
              onRemove={(id) => patch({ action: "removeEntry", entryId: id })} />
            <EntryList title="Look Ahead — next 24 hours" tone={TEAL} items={lookAhead}
              onAdd={(text, by) => patch({ action: "addEntry", kind: "LOOK_AHEAD", text, reportedBy: by })}
              onEdit={(id, text) => patch({ action: "editEntry", entryId: id, text })}
              onRemove={(id) => patch({ action: "removeEntry", entryId: id })} />
          </div>

          <section style={reportSection}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
              <h2 style={secTitle}>Report-outs by leader</h2>
              <span style={{ fontSize: 12.5, color: "var(--muted)", fontWeight: 600 }}>{presentCount} of {roster.length} present</span>
            </div>
            {REGIONS.map((region) => {
              const members = roster.filter((r) => r.region === region);
              if (!members.length) return null;
              return (
                <div key={region} style={{ marginTop: 14 }}>
                  <h3 style={regionH}>{region}</h3>
                  {members.map((m) => {
                    const rep = reportFor(m.id) || { present: false, nothingToReport: false, summary: "" };
                    return (
                      <div key={m.id} style={repRow}>
                        <button className="btn" role="checkbox" aria-checked={rep.present}
                          onClick={() => patch({ action: "report", rosterMemberId: m.id, present: !rep.present })}
                          style={{ ...presentBtn, ...(rep.present ? presentOn : {}) }} aria-label={`${m.name} present`}>
                          {rep.present ? "✓" : ""}</button>
                        <span style={repName}>{m.name}</span>
                        {rep.nothingToReport ? (
                          <span style={ntrChip}>Nothing to report
                            <button className="btn" onClick={() => patch({ action: "report", rosterMemberId: m.id, nothingToReport: false })} style={ntrX} aria-label="Undo">✕</button></span>
                        ) : (
                          <>
                            <input defaultValue={rep.summary || ""} placeholder="What did this leader report?"
                              onBlur={(e) => e.target.value !== (rep.summary || "") && patch({ action: "report", rosterMemberId: m.id, summary: e.target.value, present: true })}
                              style={repInput} aria-label={`Report from ${m.name}`} />
                            <button className="btn" onClick={() => patch({ action: "report", rosterMemberId: m.id, nothingToReport: true, present: true, summary: "" })}
                              style={ntrBtn} title="Nothing to report">NTR</button>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}

function EntryList({ title, tone, items, onAdd, onEdit, onRemove }) {
  const [text, setText] = useState("");
  const [by, setBy] = useState("");
  const commit = () => { const t = text.trim(); if (!t) return; onAdd(t, by.trim()); setText(""); setBy(""); };
  return (
    <section style={listCard}>
      <h2 style={{ ...secTitle, color: tone, fontSize: 14 }}>{title} <span style={{ color: "var(--muted)", fontWeight: 600 }}>({items.length})</span></h2>
      {items.length === 0 && <p style={emptyLine}>Nothing reported yet.</p>}
      {items.map((it) => (
        <div key={it.id} style={entryRow}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: tone, flexShrink: 0, marginTop: 8 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <input defaultValue={it.text} onBlur={(e) => e.target.value.trim() && e.target.value !== it.text && onEdit(it.id, e.target.value.trim())}
              style={entryInput} aria-label="Edit entry" />
            {it.reportedBy && <span style={{ fontSize: 11, color: "var(--muted)" }}>reported by {it.reportedBy}</span>}
          </div>
          <button className="btn" onClick={() => onRemove(it.id)} style={rmBtn} aria-label="Remove entry">✕</button>
        </div>
      ))}
      <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && commit()}
        placeholder="Add a reported item" style={{ ...input, marginTop: 9 }} aria-label="New entry" />
      <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
        <input value={by} onChange={(e) => setBy(e.target.value)} placeholder="Reported by (optional)" style={{ ...input, flex: 1 }} aria-label="Reported by" />
        <button className="btn" onClick={commit} style={addBtn}>+</button>
      </div>
    </section>
  );
}
function Box({ children }) { return <div style={box}>{children}</div>; }

const head = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14, flexWrap: "wrap", marginBottom: 8 };
const h1 = { fontSize: 24, fontWeight: 700, color: NAVY, margin: 0 };
const intro = { color: "var(--muted)", fontSize: 14, margin: "8px 0 0", maxWidth: 600, lineHeight: 1.5 };
const banner = { background: "#fdecec", color: "#9a1c1c", border: "1px solid #f3c2c2", borderRadius: 10, padding: "10px 14px", fontSize: 13.5, margin: "12px 0" };
const navBtn = { width: 40, height: 40, border: "1px solid var(--line)", background: "#fff", borderRadius: 10, fontSize: 17, color: NAVY, fontWeight: 700 };
const dateInput = { border: "1px solid var(--line)", borderRadius: 10, padding: "10px 11px", fontSize: 13.5, background: "#fff" };
const topRow = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12, margin: "14px 0" };
const counterCard = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, background: "#fff", border: "1px solid var(--line)", borderRadius: 15, padding: "16px 18px", flexWrap: "wrap" };
const focusCard = { background: "#fff", border: "1px solid var(--line)", borderRadius: 15, padding: "14px 18px", display: "flex", flexDirection: "column", gap: 8, justifyContent: "center" };
const cardLbl = { fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: "#8a97a1" };
const input = { border: "1px solid var(--line)", borderRadius: 9, padding: "10px 12px", fontSize: 13.5, width: "100%", boxSizing: "border-box", background: "#fff" };
const step = { width: 42, height: 42, border: "1px solid #c9d6de", background: "#fff", borderRadius: 10, fontSize: 19, color: NAVY, fontWeight: 700 };
const reset = { border: "1px solid #c9d6de", background: "#fff", borderRadius: 10, padding: "0 13px", fontSize: 12, fontWeight: 700, color: "var(--muted)", minHeight: 42 };
const twoCol = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 12 };
const listCard = { background: "#fff", border: "1px solid var(--line)", borderRadius: 15, padding: 16 };
const secTitle = { fontSize: 15, fontWeight: 700, color: NAVY, margin: 0 };
const emptyLine = { fontSize: 13, color: "#9aa7b1", fontStyle: "italic", margin: "8px 0 0" };
const entryRow = { display: "flex", gap: 9, alignItems: "flex-start", padding: "6px 0", borderBottom: "1px solid #f0f4f6" };
const entryInput = { width: "100%", border: "1px solid transparent", background: "transparent", fontSize: 13.5, padding: "3px 6px", borderRadius: 7, boxSizing: "border-box" };
const rmBtn = { border: "none", background: "transparent", color: "#aab5bd", padding: 3 };
const addBtn = { background: TEAL, color: "#fff", border: "none", borderRadius: 9, padding: "0 15px", fontWeight: 700, minHeight: 42 };
const reportSection = { background: "#fff", border: "1px solid var(--line)", borderRadius: 15, padding: 18, marginTop: 14 };
const regionH = { fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".06em", color: TEAL, margin: "0 0 6px" };
const repRow = { display: "flex", gap: 9, alignItems: "center", padding: "6px 0", borderBottom: "1px solid #f2f5f7", flexWrap: "wrap" };
const presentBtn = { width: 22, height: 22, borderRadius: 999, border: "2px solid #c2cdd5", background: "#fff", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: "#fff" };
const presentOn = { background: GREEN, borderColor: GREEN };
const repName = { width: 170, fontSize: 13.5, fontWeight: 600, flexShrink: 0 };
const repInput = { flex: 1, minWidth: 160, border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px", fontSize: 13 };
const ntrBtn = { border: "1px solid var(--line)", background: "#fff", borderRadius: 8, padding: "7px 10px", fontSize: 11, fontWeight: 800, color: "var(--muted)", flexShrink: 0 };
const ntrChip = { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: "var(--muted)", background: "#edf1f4", borderRadius: 999, padding: "5px 6px 5px 12px" };
const ntrX = { border: "none", background: "transparent", color: "#8a97a1", padding: 2, fontSize: 11 };
const box = { background: "#fff", border: "1px solid var(--line)", borderRadius: 14, padding: "40px 24px", textAlign: "center", color: "var(--muted)" };
