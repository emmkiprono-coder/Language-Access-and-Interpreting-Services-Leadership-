import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { AGING_ESCALATE, AGING_WARN, daysSince, fmtDate, NAVY, TEAL, AMBER, RED, GREEN, ITEM_TYPES } from "@/lib/domain";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const [openItems, recentMeetings, closedThisMonth, decisions30, ownerLoad] = await Promise.all([
    prisma.registerItem.findMany({
      where: { status: { not: "CLOSED" } },
      include: { owner: { select: { name: true } }, originMeeting: { select: { title: true } } },
      orderBy: { lastTouched: "asc" },
    }),
    prisma.meeting.findMany({ orderBy: { date: "desc" }, take: 5,
      include: { _count: { select: { decisions: true, raisedItems: true } } } }),
    prisma.registerItem.count({
      where: { status: "CLOSED", lastTouched: { gte: new Date(Date.now() - 30 * 86400000) } },
    }),
    prisma.decision.count({ where: { createdAt: { gte: new Date(Date.now() - 30 * 86400000) } } }),
    prisma.registerItem.groupBy({
      by: ["ownerName"],
      where: { status: { not: "CLOSED" } },
      _count: { _all: true },
      orderBy: { _count: { ownerName: "desc" } },
      take: 6,
    }),
  ]);

  const avgOpenAge = openItems.length
    ? Math.round(openItems.reduce((n, i) => n + daysSince(i.createdAt), 0) / openItems.length)
    : 0;

  const escalated = openItems.filter((i) => daysSince(i.lastTouched) >= AGING_ESCALATE);
  const aging = openItems.filter((i) => { const d = daysSince(i.lastTouched); return d >= AGING_WARN && d < AGING_ESCALATE; });
  const blocked = openItems.filter((i) => i.status === "BLOCKED");
  const unowned = openItems.filter((i) => !i.ownerName && !i.ownerId);

  const byType = Object.keys(ITEM_TYPES).map((k) => ({
    key: k, label: ITEM_TYPES[k].label, color: ITEM_TYPES[k].color,
    count: openItems.filter((i) => i.type === k).length,
  }));

  return (
    <div>
      <h1 style={{ fontSize: 24, fontWeight: 700, color: NAVY, margin: "0 0 4px" }}>Dashboard</h1>
      <p style={{ color: "var(--muted)", fontSize: 14, margin: "0 0 20px" }}>
        Governance snapshot across all LA&IS workgroups.
      </p>

      <div style={grid}>
        <Stat label="Open items" value={openItems.length} tone={NAVY} />
        <Stat label="Escalated (30d+)" value={escalated.length} tone={escalated.length ? RED : GREEN} />
        <Stat label="Aging (14d+)" value={aging.length} tone={aging.length ? AMBER : GREEN} />
        <Stat label="Blocked" value={blocked.length} tone={blocked.length ? RED : GREEN} />
        <Stat label="Unowned" value={unowned.length} tone={unowned.length ? AMBER : GREEN} />
        <Stat label="Closed (30d)" value={closedThisMonth} tone={GREEN} />
        <Stat label="Decisions (30d)" value={decisions30} tone={TEAL} />
        <Stat label="Avg open age" value={`${avgOpenAge}d`} tone={avgOpenAge > AGING_WARN ? AMBER : NAVY} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 20 }}>
        <section style={panel}>
          <h2 style={panelH}>Open items by type</h2>
          {byType.every((t) => t.count === 0) ? <p style={muted}>No open items.</p> :
            byType.map((t) => (
              <div key={t.key} style={barRow}>
                <span style={{ fontSize: 13, color: "var(--ink)" }}>{t.label}</span>
                <div style={barTrack}>
                  <div style={{ ...barFill, width: `${Math.min(100, openItems.length ? (t.count / openItems.length) * 100 : 0)}%`, background: t.color }} />
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, color: t.color, minWidth: 24, textAlign: "right" }}>{t.count}</span>
              </div>
            ))}
          <Link href="/register" style={link}>Open register →</Link>
        </section>

        <section style={panel}>
          <h2 style={panelH}>Needs attention</h2>
          {escalated.length === 0 && blocked.length === 0 ? <p style={muted}>Nothing escalated. Clean board.</p> :
            [...escalated, ...blocked.filter((b) => !escalated.includes(b))].slice(0, 6).map((i) => (
              <div key={i.id} style={attnRow}>
                <span style={{ ...dot, background: ITEM_TYPES[i.type].color }} />
                <span style={{ flex: 1, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{i.title}</span>
                <span style={{ fontSize: 11.5, color: RED, fontWeight: 600 }}>
                  {i.status === "BLOCKED" ? "blocked" : `${daysSince(i.lastTouched)}d`}
                </span>
              </div>
            ))}
        </section>
      </div>

      <section style={{ ...panel, marginTop: 16 }}>
        <h2 style={panelH}>Workload by owner (open items)</h2>
        {ownerLoad.length === 0 ? <p style={muted}>No open items.</p> :
          ownerLoad.map((row) => (
            <div key={row.ownerName || "unowned"} style={attnRow}>
              <span style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{row.ownerName || "Unowned"}</span>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: NAVY }}>{row._count._all}</span>
            </div>
          ))}
      </section>

      <section style={{ ...panel, marginTop: 16 }}>
        <h2 style={panelH}>Recent meetings</h2>
        {recentMeetings.length === 0 ? <p style={muted}>No meetings yet. <Link href="/meetings" style={link}>Create one →</Link></p> :
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {recentMeetings.map((m) => (
              <li key={m.id} style={meetingRow}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{m.title}</div>
                  <div style={{ fontSize: 12, color: "var(--muted)" }}>{fmtDate(m.date)} · {m.type}</div>
                </div>
                <div style={{ fontSize: 12, color: "var(--muted)" }}>
                  {m._count.raisedItems} items · {m._count.decisions} decisions
                </div>
              </li>
            ))}
          </ul>}
        <Link href="/meetings" style={link}>All meetings →</Link>
      </section>
    </div>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div style={statCard}>
      <div style={{ fontSize: 28, fontWeight: 800, color: tone, lineHeight: 1 }}>{value}</div>
      <div style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>{label}</div>
    </div>
  );
}

const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 };
const statCard = { background: "#fff", border: "1px solid var(--line)", borderRadius: 12, padding: "16px 18px" };
const panel = { background: "#fff", border: "1px solid var(--line)", borderRadius: 14, padding: 18 };
const panelH = { fontSize: 13, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".05em", color: NAVY, margin: "0 0 14px" };
const muted = { color: "var(--muted)", fontSize: 13.5 };
const barRow = { display: "flex", alignItems: "center", gap: 10, marginBottom: 10 };
const barTrack = { flex: 1, height: 8, background: "#eef2f5", borderRadius: 999, overflow: "hidden" };
const barFill = { height: "100%", borderRadius: 999 };
const attnRow = { display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: "1px solid #f2f5f7" };
const dot = { width: 8, height: 8, borderRadius: 999, flexShrink: 0 };
const meetingRow = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #f2f5f7" };
const link = { display: "inline-block", marginTop: 12, color: TEAL, fontSize: 13, fontWeight: 600 };
