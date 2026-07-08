"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { REGIONS, NAVY, TEAL } from "@/lib/domain";

export default function RosterPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "ADMIN";
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [adding, setAdding] = useState({ name: "", region: REGIONS[0] });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setErr("");
    try { const data = await api("/api/roster"); setRoster(data.roster || []); }
    catch (e) { setErr(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const grouped = useMemo(() => {
    const g = {};
    for (const m of roster) { (g[m.region] ||= []).push(m); }
    return g;
  }, [roster]);

  async function add() {
    if (!adding.name.trim()) { setErr("Enter a name."); return; }
    setSaving(true); setErr("");
    try {
      const data = await api("/api/roster", { method: "POST", body: JSON.stringify(adding) });
      setRoster((p) => [...p, data.member]);
      setAdding({ name: "", region: adding.region });
    } catch (e) { setErr(e.message); } finally { setSaving(false); }
  }

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, color: NAVY, margin: "0 0 4px" }}>Report-Out Roster</h1>
      <p style={{ color: "var(--muted)", fontSize: 14, margin: "0 0 20px", maxWidth: 620, lineHeight: 1.5 }}>
        The coordinator roll call by region, used for the weekly report-out. {roster.length} active.
      </p>

      {err && <div role="alert" style={errBanner}>{err}</div>}

      {isAdmin && (
        <div style={addBox}>
          <input value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} placeholder="Coordinator name" style={input} aria-label="Name" />
          <select value={adding.region} onChange={(e) => setAdding((a) => ({ ...a, region: e.target.value }))} style={input} aria-label="Region">
            {REGIONS.map((r) => <option key={r}>{r}</option>)}
          </select>
          <button className="btn" onClick={add} disabled={saving} style={primaryBtn}>{saving ? "…" : "Add"}</button>
        </div>
      )}

      {loading ? <Box>Loading roster…</Box> :
        roster.length === 0 ? <Box>No roster members yet.</Box> :
        REGIONS.filter((r) => grouped[r]?.length).map((region) => (
          <section key={region} style={{ marginBottom: 20 }}>
            <h2 style={regionH}>{region} <span style={{ color: "var(--muted)", fontWeight: 500 }}>({grouped[region].length})</span></h2>
            <ul style={grid}>
              {grouped[region].map((m) => (
                <li key={m.id} style={memberCard}>
                  <span style={avatar}>{initials(m.name)}</span>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{m.name}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

function initials(name) {
  return name.split(/\s+/).slice(0, 2).map((s) => s[0]?.toUpperCase() || "").join("");
}
function Box({ children }) { return <div style={box}>{children}</div>; }

const errBanner = { background: "#fdecec", color: "#9a1c1c", border: "1px solid #f3c2c2", borderRadius: 10, padding: "10px 14px", fontSize: 13.5, marginBottom: 14 };
const addBox = { display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" };
const input = { border: "1px solid #d8e0e6", borderRadius: 9, padding: "9px 11px", fontSize: 14, flex: 1, minWidth: 140 };
const primaryBtn = { background: NAVY, color: "#fff", border: "none", borderRadius: 10, padding: "9px 18px", fontSize: 14, fontWeight: 600, minHeight: 44 };
const regionH = { fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: TEAL, margin: "0 0 10px" };
const grid = { listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 10 };
const memberCard = { display: "flex", alignItems: "center", gap: 10, background: "#fff", border: "1px solid var(--line)", borderRadius: 10, padding: "10px 12px" };
const avatar = { width: 32, height: 32, borderRadius: 999, background: "#e3f2f2", color: TEAL, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, flexShrink: 0 };
const box = { background: "#fff", border: "1px solid var(--line)", borderRadius: 14, padding: "40px 24px", textAlign: "center", color: "var(--muted)" };
