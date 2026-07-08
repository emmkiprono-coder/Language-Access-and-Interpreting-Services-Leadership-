// /api/huddles?date=YYYY-MM-DD — get (auto-creating) the daily huddle.
// PATCH — update counter/focus, add/edit/remove entries, upsert leader reports.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json } from "@/lib/api";
import { canWrite } from "@/lib/domain";

const includeAll = {
  entries: { orderBy: { createdAt: "asc" } },
  reports: { include: { rosterMember: true } },
};

async function getOrCreate(dateStr) {
  const date = new Date(dateStr + "T00:00:00.000Z");
  if (Number.isNaN(date.getTime())) return null;
  let h = await prisma.dailyHuddle.findUnique({ where: { date }, include: includeAll });
  if (!h) h = await prisma.dailyHuddle.create({ data: { date }, include: includeAll });
  return h;
}

export const GET = handler("huddles.get", async (req) => {
  const { error } = await requireSession();
  if (error) return error;
  const date = new URL(req.url).searchParams.get("date");
  if (!date) return badRequest("date is required (YYYY-MM-DD).");
  const huddle = await getOrCreate(date);
  if (!huddle) return badRequest("Invalid date.");
  return json({ huddle });
});

export const PATCH = handler("huddles.update", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  if (!body.date) return badRequest("date is required.");
  const huddle = await getOrCreate(body.date);
  if (!huddle) return badRequest("Invalid date.");

  switch (body.action) {
    case "addEntry": {
      const text = String(body.text || "").trim();
      if (!text) return badRequest("Entry text is required.");
      if (!["LOOK_BACK", "LOOK_AHEAD"].includes(body.kind)) return badRequest("Invalid kind.");
      await prisma.huddleEntry.create({
        data: { huddleId: huddle.id, kind: body.kind, text: text.slice(0, 2000),
          reportedBy: body.reportedBy ? String(body.reportedBy).slice(0, 120) : null },
      });
      break;
    }
    case "editEntry": {
      const text = String(body.text || "").trim();
      if (!text) return badRequest("Entry text is required.");
      await prisma.huddleEntry.updateMany({
        where: { id: body.entryId, huddleId: huddle.id }, data: { text: text.slice(0, 2000) },
      });
      break;
    }
    case "removeEntry":
      await prisma.huddleEntry.deleteMany({ where: { id: body.entryId, huddleId: huddle.id } });
      break;
    case "report": {
      if (!body.rosterMemberId) return badRequest("rosterMemberId is required.");
      const data = {};
      if (body.present !== undefined) data.present = Boolean(body.present);
      if (body.nothingToReport !== undefined) data.nothingToReport = Boolean(body.nothingToReport);
      if (body.summary !== undefined) data.summary = String(body.summary).slice(0, 3000);
      await prisma.huddleReport.upsert({
        where: { huddleId_rosterMemberId: { huddleId: huddle.id, rosterMemberId: body.rosterMemberId } },
        update: data,
        create: { huddleId: huddle.id, rosterMemberId: body.rosterMemberId, ...data },
      });
      break;
    }
    default: {
      const data = {};
      if (body.daysSinceSafetyEvent !== undefined) {
        const n = Math.floor(Number(body.daysSinceSafetyEvent));
        if (!Number.isFinite(n) || n < 0) return badRequest("Safety-event days must be zero or more.");
        data.daysSinceSafetyEvent = n;
      }
      if (body.reliabilityFocus !== undefined) data.reliabilityFocus = String(body.reliabilityFocus).slice(0, 2000);
      if (Object.keys(data).length) await prisma.dailyHuddle.update({ where: { id: huddle.id }, data });
    }
  }
  const updated = await prisma.dailyHuddle.findUnique({ where: { id: huddle.id }, include: includeAll });
  return json({ huddle: updated });
});
