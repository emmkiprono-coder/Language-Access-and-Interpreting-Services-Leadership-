// /api/decisions — record a decision against a meeting (decision log).
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, str, ValidationError } from "@/lib/api";
import { canWrite } from "@/lib/domain";

export const POST = handler("decisions.create", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }

  try {
    const text = str(body.text, { label: "Decision", max: 2000 });
    if (!body.meetingId) throw new ValidationError("Meeting is required.");
    const decision = await prisma.decision.create({
      data: { text, meetingId: body.meetingId, decidedById: session.user.id },
      include: { decidedBy: { select: { name: true } } },
    });
    return json({ decision }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});
