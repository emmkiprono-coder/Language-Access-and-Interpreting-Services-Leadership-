// /api/register/[id] — update or remove a single tracked item, with audit trail.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, oneOf, ValidationError } from "@/lib/api";
import { canEditItem, requiresResolutionNote } from "@/lib/domain";
import { notifyAssignment } from "@/lib/notify";

const STATUSES = ["OPEN", "IN_PROGRESS", "BLOCKED", "CLOSED"];
const PRIORITIES = ["HIGH", "MEDIUM", "LOW"];

async function loadItem(id) {
  return prisma.registerItem.findUnique({ where: { id } });
}

export const PATCH = handler("register.update", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;

  const item = await loadItem(params.id);
  if (!item) return json({ error: "Item not found." }, 404);
  if (!canEditItem(session.user, item)) return json({ error: "You cannot edit this item." }, 403);

  let body;
  try { body = await req.json(); }
  catch { return badRequest("Invalid JSON body."); }

  const data = { lastTouched: new Date() };
  const events = [];

  try {
    if (body.title !== undefined) {
      const t = String(body.title).trim();
      if (!t) throw new ValidationError("Title cannot be empty.");
      data.title = t.slice(0, 300);
      events.push("Title edited");
    }
    if (body.priority !== undefined) {
      data.priority = oneOf(body.priority, PRIORITIES, "priority");
      if (data.priority !== item.priority) { events.push(`Priority → ${data.priority.toLowerCase()}`); fieldChanges.push({ field: "priority", oldValue: item.priority, newValue: data.priority }); }
    }
    // Closing a HIGH/PROJECT item requires a resolution note (server-enforced).
    if (body.status === "CLOSED" && item.status !== "CLOSED" && requiresResolutionNote(item)) {
      const note = String(body.resolutionNote || item.resolutionNote || "").trim();
      if (!note) return badRequest("A resolution note is required to close a high-priority or project item.");
      data.resolutionNote = note.slice(0, 5000);
    } else if (body.resolutionNote !== undefined) {
      data.resolutionNote = String(body.resolutionNote).slice(0, 5000);
    }
    if (body.status !== undefined) {
      data.status = oneOf(body.status, STATUSES, "status");
      events.push(`Status → ${data.status.replace("_", " ").toLowerCase()}`);
    }
    if (body.ownerName !== undefined) {
      const next = String(body.ownerName).trim().slice(0, 120);
      const prev = (item.ownerName || "").trim();
      data.ownerName = next;
      if (next !== prev) {
        fieldChanges.push({ field: "ownerName", oldValue: prev || null, newValue: next || null });
        events.push(
          !next ? `Unassigned (was ${prev})`
          : prev ? `Reassigned: ${prev} → ${next}`
          : `Assigned to ${next}`
        );
      }
    }
    if (body.ownerId !== undefined) data.ownerId = body.ownerId || null;
    if (body.dueDate !== undefined) {
      if (body.dueDate) {
        const d = new Date(body.dueDate);
        if (Number.isNaN(d.getTime())) throw new ValidationError("Invalid due date.");
        data.dueDate = d;
        events.push("Due date updated");
      } else {
        data.dueDate = null;
      }
    }
    if (body.note !== undefined) data.note = String(body.note).slice(0, 5000);
    if (body.projectId !== undefined) data.projectId = body.projectId || null;
    if (body.workgroup !== undefined) data.workgroup = body.workgroup || null;
    if (body.reviewed) events.push("Reviewed");

    const updated = await prisma.registerItem.update({
      where: { id: params.id },
      data: {
        ...data,
        events: events.length
          ? { create: events.map((e) => ({ event: e, actorId: session.user.id })) }
          : undefined,
      },
      include: {
        owner: { select: { id: true, name: true } },
        originMeeting: { select: { id: true, title: true, date: true } },
        events: { orderBy: { createdAt: "desc" }, take: 5, include: { actor: { select: { name: true } } } },
      },
    });
    if (fieldChanges.length) {
      await prisma.fieldChange.createMany({
        data: fieldChanges.map((fc) => ({ ...fc, itemId: item.id, changedById: session.user.id })),
      });
    }
    // Fire-and-forget assignment email on handoff (never blocks the response).
    if (body.ownerName !== undefined && data.ownerName && data.ownerName !== (item.ownerName || "")) {
      notifyAssignment(updated, session.user.name, item.ownerName || null).catch(() => {});
    }
    return json({ item: updated });
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});

export const DELETE = handler("register.delete", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;

  const item = await loadItem(params.id);
  if (!item) return json({ error: "Item not found." }, 404);
  if (!canEditItem(session.user, item)) return json({ error: "You cannot remove this item." }, 403);

  await prisma.registerItem.delete({ where: { id: params.id } });
  return json({ ok: true });
});
