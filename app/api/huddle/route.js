// /api/huddle — update Look Back / Look Ahead + safety-event counter for a meeting.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json } from "@/lib/api";
import { canWrite } from "@/lib/domain";

export const PATCH = handler("huddle.update", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  if (!body.meetingId) return badRequest("Meeting is required.");

  const data = {};
  if (body.daysSinceSafetyEvent !== undefined) {
    const n = Number(body.daysSinceSafetyEvent);
    if (!Number.isFinite(n) || n < 0) return badRequest("Safety-event days must be zero or more.");
    data.daysSinceSafetyEvent = Math.floor(n);
  }
  if (body.reliabilityFocus !== undefined) data.reliabilityFocus = String(body.reliabilityFocus).slice(0, 2000);
  if (body.lookBack !== undefined) data.lookBack = String(body.lookBack).slice(0, 5000);
  if (body.lookAhead !== undefined) data.lookAhead = String(body.lookAhead).slice(0, 5000);

  const huddle = await prisma.huddle.upsert({
    where: { meetingId: body.meetingId },
    update: data,
    create: { meetingId: body.meetingId, ...data },
  });
  return json({ huddle });
});
