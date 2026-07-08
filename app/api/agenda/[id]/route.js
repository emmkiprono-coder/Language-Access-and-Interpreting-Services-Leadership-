// /api/agenda/[id] — update notes/topic, or remove a topic.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json } from "@/lib/api";
import { canWrite, canSeeMeeting } from "@/lib/domain";

async function loadWithMeeting(id) {
  return prisma.agendaItem.findUnique({
    where: { id },
    include: { meeting: { include: { participants: true } } },
  });
}

export const PATCH = handler("agenda.update", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);
  const row = await loadWithMeeting(params.id);
  if (!row || !canSeeMeeting(session.user, row.meeting)) return json({ error: "Not found." }, 404);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  const data = {};
  if (body.notes !== undefined) data.notes = String(body.notes).slice(0, 20000);
  if (body.topic !== undefined) {
    const t = String(body.topic).trim();
    if (!t) return badRequest("Topic cannot be empty.");
    data.topic = t.slice(0, 300);
  }
  const agendaItem = await prisma.agendaItem.update({ where: { id: params.id }, data });
  return json({ agendaItem });
});

export const DELETE = handler("agenda.delete", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);
  const row = await loadWithMeeting(params.id);
  if (!row || !canSeeMeeting(session.user, row.meeting)) return json({ error: "Not found." }, 404);
  await prisma.agendaItem.delete({ where: { id: params.id } });
  return json({ ok: true });
});
