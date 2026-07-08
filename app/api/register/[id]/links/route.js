// /api/register/[id]/links — create or remove a link to another item.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json } from "@/lib/api";
import { canWrite } from "@/lib/domain";

const KINDS = ["RELATED", "DUPLICATE"];

export const POST = handler("links.create", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);
  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  if (!body.toId || body.toId === params.id) return badRequest("Pick a different item to link.");
  if (!KINDS.includes(body.kind)) return badRequest("Invalid link kind.");
  const target = await prisma.registerItem.findUnique({ where: { id: body.toId } });
  if (!target) return badRequest("Linked item not found.");
  const link = await prisma.itemLink.upsert({
    where: { fromId_toId_kind: { fromId: params.id, toId: body.toId, kind: body.kind } },
    update: {}, create: { fromId: params.id, toId: body.toId, kind: body.kind },
  });
  return json({ link }, 201);
});

export const DELETE = handler("links.delete", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);
  const linkId = new URL(req.url).searchParams.get("linkId");
  if (!linkId) return badRequest("linkId is required.");
  await prisma.itemLink.deleteMany({ where: { id: linkId, OR: [{ fromId: params.id }, { toId: params.id }] } });
  return json({ ok: true });
});
