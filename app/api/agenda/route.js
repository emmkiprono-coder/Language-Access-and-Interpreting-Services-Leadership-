// /api/agenda — add an agenda topic to a meeting (visibility follows the meeting).
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, str, ValidationError } from "@/lib/api";
import { canWrite, canSeeMeeting } from "@/lib/domain";

export const POST = handler("agenda.create", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  try {
    if (!body.meetingId) throw new ValidationError("Meeting is required.");
    const topic = str(body.topic, { label: "Topic", max: 300 });
    const meeting = await prisma.meeting.findUnique({
      where: { id: body.meetingId }, include: { participants: true },
    });
    if (!meeting || !canSeeMeeting(session.user, meeting)) return json({ error: "Meeting not found." }, 404);
    const count = await prisma.agendaItem.count({ where: { meetingId: meeting.id } });
    const agendaItem = await prisma.agendaItem.create({
      data: { meetingId: meeting.id, topic, sortOrder: count },
    });
    return json({ agendaItem }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});
