// /api/meetings — meeting list + creation, with per-meeting visibility.
// PRIVATE meetings (default) are returned only to participants, the creator, and admins.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, str, oneOf, ValidationError } from "@/lib/api";
import { canWrite, MEETING_TYPES, visibleMeetingsWhere } from "@/lib/domain";
import { parseAttendees } from "@/lib/participants";

export const GET = handler("meetings.list", async () => {
  const { error, session } = await requireSession();
  if (error) return error;

  // Recurring meetings: if a WEEKLY series' latest occurrence is in the past,
  // materialize the next one (carried items and a fresh huddle come along free).
  const series = await prisma.meeting.groupBy({
    by: ["seriesId"], where: { recurrence: "WEEKLY", seriesId: { not: null } }, _max: { date: true },
  });
  const now = new Date();
  for (const sRow of series) {
    if (sRow._max.date && sRow._max.date < now) {
      const last = await prisma.meeting.findFirst({
        where: { seriesId: sRow.seriesId }, orderBy: { date: "desc" }, include: { participants: true },
      });
      if (!last) continue;
      let nextDate = new Date(last.date);
      while (nextDate < now) nextDate = new Date(nextDate.getTime() + 7 * 86400000);
      await prisma.meeting.create({
        data: {
          title: last.title, type: last.type, workgroup: last.workgroup, date: nextDate,
          time: last.time, objective: last.objective, visibility: last.visibility,
          recurrence: "WEEKLY", seriesId: last.seriesId, attendees: last.attendees,
          createdById: last.createdById,
          huddle: { create: { daysSinceSafetyEvent: 0 } },
          participants: { create: last.participants.map((pt) => ({ name: pt.name, email: pt.email, userId: pt.userId })) },
        },
      });
    }
  }

  const meetings = await prisma.meeting.findMany({
    where: visibleMeetingsWhere(session.user),
    orderBy: { date: "desc" },
    include: {
      createdBy: { select: { name: true } },
      participants: true,
      agendaItems: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      decisions: { orderBy: { createdAt: "asc" }, include: { decidedBy: { select: { name: true } } } },
      raisedItems: { include: { owner: { select: { name: true } } } },
      reportOuts: { include: { rosterMember: true, reporter: { select: { name: true } } } },
      huddle: true,
    },
  });
  return json({ meetings });
});

export const POST = handler("meetings.create", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);

  let body;
  try { body = await req.json(); }
  catch { return badRequest("Invalid JSON body."); }

  try {
    const title = str(body.title, { label: "Title", max: 300 });
    const type = oneOf(body.type, MEETING_TYPES, "meeting type");
    const visibility = body.visibility === "TEAM" ? "TEAM" : "PRIVATE";
    if (!body.date) throw new ValidationError("A date is required.");
    const date = new Date(body.date);
    if (Number.isNaN(date.getTime())) throw new ValidationError("Invalid date.");

    // Parse the raw Outlook/Teams paste server-side. The client parses too for
    // preview, but the server result is authoritative (never trust client parsing).
    const parsed = parseAttendees(body.attendeesRaw || "");
    if (visibility === "PRIVATE" && parsed.length === 0) {
      throw new ValidationError("A private meeting needs at least one invited participant, or set visibility to Team.");
    }

    // Link participants to existing portal users by email so visibility works immediately.
    const emails = parsed.map((p) => p.email).filter(Boolean);
    const users = emails.length
      ? await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } })
      : [];
    const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u.id]));

    const meeting = await prisma.meeting.create({
      data: {
        title, type, date, visibility,
        time: body.time || null,
        workgroup: body.workgroup || null,
        objective: body.objective ? String(body.objective).slice(0, 5000) : null,
        attendees: parsed.map((p) => p.name),
        recurrence: body.recurrence === "WEEKLY" ? "WEEKLY" : "NONE",
        seriesId: body.recurrence === "WEEKLY" ? crypto.randomUUID() : null,
        createdById: session.user.id,
        huddle: { create: { daysSinceSafetyEvent: 0 } },
        participants: {
          create: parsed.map((p) => ({
            name: p.name,
            email: p.email || null,
            userId: p.email ? userByEmail.get(p.email) || null : null,
          })),
        },
      },
      include: { huddle: true, decisions: true, raisedItems: true, reportOuts: true, participants: true },
    });
    return json({ meeting }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});
