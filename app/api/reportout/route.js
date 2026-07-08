// /api/reportout — capture a roster member's report for a meeting.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json } from "@/lib/api";
import { canWrite } from "@/lib/domain";

export const POST = handler("reportout.upsert", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  if (!body.meetingId) return badRequest("Meeting is required.");

  const nothing = Boolean(body.nothingToReport);
  const summary = nothing ? "Nothing to report" : String(body.summary || "").trim().slice(0, 3000);
  if (!nothing && !summary) return badRequest("Enter a summary or mark nothing to report.");

  const reportOut = await prisma.reportOut.create({
    data: {
      meetingId: body.meetingId,
      rosterMemberId: body.rosterMemberId || null,
      reporterUserId: session.user.id,
      summary,
      nothingToReport: nothing,
    },
    include: { rosterMember: true },
  });
  return json({ reportOut }, 201);
});
