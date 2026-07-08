// Attachments and voice notes on a register item.
// Flow: POST here with metadata -> receive a signed upload URL -> client PUTs the
// binary straight to Supabase Storage -> row is already recorded.
// GET returns attachment rows with short-lived signed download URLs.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, str, ValidationError } from "@/lib/api";
import { canWrite, canSeeMeeting } from "@/lib/domain";
import { signedUploadUrl, signedDownloadUrl, MAX_UPLOAD_BYTES, ALLOWED_MIME } from "@/lib/storage";

async function loadItemWithMeeting(id) {
  return prisma.registerItem.findUnique({
    where: { id },
    include: { originMeeting: { include: { participants: true } } },
  });
}
function canSeeItem(user, item) {
  if (!item.originMeeting) return true;
  return canSeeMeeting(user, item.originMeeting);
}
function safeName(name) {
  return String(name).replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "file";
}

export const GET = handler("attachments.list", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  const item = await loadItemWithMeeting(params.id);
  if (!item) return json({ error: "Item not found." }, 404);
  if (!canSeeItem(session.user, item)) return json({ error: "Item not found." }, 404);

  const rows = await prisma.itemAttachment.findMany({
    where: { itemId: params.id },
    orderBy: { createdAt: "asc" },
    include: { uploadedBy: { select: { name: true } } },
  });
  const attachments = await Promise.all(rows.map(async (a) => ({
    ...a,
    url: await signedDownloadUrl(a.storagePath).catch(() => null),
  })));
  return json({ attachments });
});

export const POST = handler("attachments.create", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);
  const item = await loadItemWithMeeting(params.id);
  if (!item) return json({ error: "Item not found." }, 404);
  if (!canSeeItem(session.user, item)) return json({ error: "Item not found." }, 404);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  try {
    const fileName = safeName(str(body.fileName, { label: "File name", max: 200 }));
    const mimeType = str(body.mimeType, { label: "File type", max: 120 });
    const sizeBytes = Number(body.sizeBytes);
    const kind = body.kind === "AUDIO" ? "AUDIO" : "FILE";

    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) throw new ValidationError("Invalid file size.");
    if (sizeBytes > MAX_UPLOAD_BYTES) throw new ValidationError("File exceeds the 25 MB limit.");
    if (!ALLOWED_MIME.includes(mimeType)) throw new ValidationError("This file type is not allowed.");

    const storagePath = `${params.id}/${Date.now()}-${fileName}`;
    const upload = await signedUploadUrl(storagePath);

    const [attachment] = await prisma.$transaction([
      prisma.itemAttachment.create({
        data: { itemId: params.id, kind, fileName, storagePath, mimeType, sizeBytes, uploadedById: session.user.id },
        include: { uploadedBy: { select: { name: true } } },
      }),
      prisma.registerItem.update({ where: { id: params.id }, data: { lastTouched: new Date() } }),
      prisma.itemEvent.create({
        data: { itemId: params.id, event: kind === "AUDIO" ? "Voice note added" : `File attached: ${fileName}`, actorId: session.user.id },
      }),
    ]);
    return json({ attachment, upload }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});
