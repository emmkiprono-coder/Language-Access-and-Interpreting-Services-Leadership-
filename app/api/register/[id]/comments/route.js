// Comments on a register item. Visibility follows the item's origin meeting.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, str, ValidationError } from "@/lib/api";
import { canWrite, canSeeMeeting } from "@/lib/domain";

async function loadItemWithMeeting(id) {
  return prisma.registerItem.findUnique({
    where: { id },
    include: { originMeeting: { include: { participants: true } } },
  });
}
function canSeeItem(user, item) {
  if (!item.originMeeting) return true; // standalone = team-visible
  return canSeeMeeting(user, item.originMeeting);
}

export const GET = handler("comments.list", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  const item = await loadItemWithMeeting(params.id);
  if (!item) return json({ error: "Item not found." }, 404);
  if (!canSeeItem(session.user, item)) return json({ error: "Item not found." }, 404);

  const comments = await prisma.itemComment.findMany({
    where: { itemId: params.id },
    orderBy: { createdAt: "asc" },
    include: { author: { select: { id: true, name: true, email: true } } },
  });
  return json({ comments });
});

export const POST = handler("comments.create", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);
  const item = await loadItemWithMeeting(params.id);
  if (!item) return json({ error: "Item not found." }, 404);
  if (!canSeeItem(session.user, item)) return json({ error: "Item not found." }, 404);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  try {
    const text = str(body.body, { label: "Comment", max: 5000 });
    const [comment] = await prisma.$transaction([
      prisma.itemComment.create({
        data: { itemId: params.id, authorId: session.user.id, body: text },
        include: { author: { select: { id: true, name: true } } },
      }),
      prisma.registerItem.update({ where: { id: params.id }, data: { lastTouched: new Date() } }),
    ]);
    return json({ comment }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});
