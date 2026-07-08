// Monday digest: escalated + blocked items, emailed to all admins.
import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/notify";
import { AGING_ESCALATE } from "@/lib/domain";

export async function GET(req) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const cutoff = new Date(Date.now() - AGING_ESCALATE * 86400000);
  const [escalated, blocked, admins] = await Promise.all([
    prisma.registerItem.findMany({ where: { status: { not: "CLOSED" }, lastTouched: { lte: cutoff } } }),
    prisma.registerItem.findMany({ where: { status: "BLOCKED" } }),
    prisma.user.findMany({ where: { role: "ADMIN" }, select: { email: true } }),
  ]);
  if (escalated.length === 0 && blocked.length === 0) return Response.json({ ok: true, sent: 0 });

  const line = (i) => `- ${i.title} (${i.ownerName || "unowned"})`;
  const text = [
    `LA&IS weekly escalation digest`,
    ``,
    escalated.length ? `ESCALATED — untouched ${AGING_ESCALATE}+ days (${escalated.length}):` : null,
    ...escalated.map(line),
    blocked.length ? `\nBLOCKED (${blocked.length}):` : null,
    ...blocked.map(line),
    ``,
    `${process.env.NEXTAUTH_URL || ""}/register`,
  ].filter((x) => x !== null).join("\n");

  await Promise.all(admins.map((a) => sendMail({ to: a.email, subject: `[LA&IS] ${escalated.length} escalated · ${blocked.length} blocked`, text })));
  return Response.json({ ok: true, sent: admins.length });
}
