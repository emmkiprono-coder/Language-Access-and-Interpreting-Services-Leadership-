// /api/export/register — the visible register as CSV (opens directly in Excel).
import { prisma } from "@/lib/prisma";
import { requireSession, handler } from "@/lib/api";
import { visibleMeetingsWhere } from "@/lib/domain";

const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

export const GET = handler("export.register", async () => {
  const { error, session } = await requireSession();
  if (error) return error;
  const items = await prisma.registerItem.findMany({
    where: { OR: [{ originMeetingId: null }, { originMeeting: visibleMeetingsWhere(session.user) }] },
    include: { originMeeting: { select: { title: true } }, project: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });
  const header = ["Title", "Type", "Status", "Owner", "Due", "Workgroup", "Project", "Origin meeting", "Last touched", "Created", "Notes"];
  const rows = items.map((i) => [
    i.title, i.type, i.status, i.ownerName || "",
    i.dueDate ? i.dueDate.toISOString().slice(0, 10) : "",
    i.workgroup || "", i.project?.name || "", i.originMeeting?.title || "",
    i.lastTouched.toISOString().slice(0, 10), i.createdAt.toISOString().slice(0, 10), i.note || "",
  ]);
  const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lais-issues-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
});
