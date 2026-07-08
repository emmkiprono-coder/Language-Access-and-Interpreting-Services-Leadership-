// /api/register — the persistent item register (issues, projects, workgroups, follow-ups)
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, str, oneOf, ValidationError } from "@/lib/api";
import { canWrite, visibleMeetingsWhere } from "@/lib/domain";

const TYPES = ["ISSUE", "PROJECT", "WORKGROUP", "FOLLOWUP"];
const STATUSES = ["OPEN", "IN_PROGRESS", "BLOCKED", "CLOSED"];
const PRIORITIES = ["HIGH", "MEDIUM", "LOW"];

export const GET = handler("register.list", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");
  const status = searchParams.get("status");
  const includeClosed = searchParams.get("includeClosed") === "1";

  const where = {
    // Visibility boundary: an item is visible if it has no origin meeting
    // (standalone = team-visible) or its origin meeting is visible to this user.
    OR: [
      { originMeetingId: null },
      { originMeeting: visibleMeetingsWhere(session.user) },
    ],
  };
  if (type && TYPES.includes(type)) where.type = type;
  if (status && STATUSES.includes(status)) where.status = status;
  else if (!includeClosed) where.status = { not: "CLOSED" };

  const items = await prisma.registerItem.findMany({
    where,
    orderBy: [{ lastTouched: "asc" }],
    include: {
      owner: { select: { id: true, name: true, email: true } },
      originMeeting: { select: { id: true, title: true, date: true } },
      events: { orderBy: { createdAt: "desc" }, take: 5,
        include: { actor: { select: { name: true } } } },
      fieldChanges: { orderBy: { createdAt: "desc" }, take: 40,
        include: { changedBy: { select: { name: true } } } },
      linksFrom: { include: { to: { select: { id: true, title: true, status: true } } } },
      linksTo: { include: { from: { select: { id: true, title: true, status: true } } } },
    },
  });
  // Distinct owner names feed the assignment picker, so new names become reusable.
  const ownerRows = await prisma.registerItem.findMany({
    where: { ownerName: { not: null } },
    select: { ownerName: true },
    distinct: ["ownerName"],
  });
  const ownerNames = ownerRows.map((r) => r.ownerName).filter(Boolean);
  return json({ items, ownerNames });
});

export const POST = handler("register.create", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);

  let body;
  try { body = await req.json(); }
  catch { return badRequest("Invalid JSON body."); }

  try {
    const title = str(body.title, { label: "Title", max: 300 });
    const type = oneOf(body.type, TYPES, "type");
    const status = body.status ? oneOf(body.status, STATUSES, "status") : "OPEN";
    const priority = body.priority ? oneOf(body.priority, PRIORITIES, "priority") : "MEDIUM";
    // Guardrail 1: owner + due required for every tracked item.
    const ownerName = str(body.ownerName, { label: "Owner", max: 120 });
    if (!body.dueDate) throw new ValidationError("A due or review-by date is required.");
    const dueDate = new Date(body.dueDate);
    if (Number.isNaN(dueDate.getTime())) throw new ValidationError("Invalid due date.");

    const item = await prisma.registerItem.create({
      data: {
        title, type, status, priority,
        ownerName,
        ownerId: body.ownerId || null,
        workgroup: body.workgroup || null,
        note: body.note ? str(body.note, { label: "Note", required: false, max: 5000 }) : null,
        dueDate,
        createdById: session.user.id,
        originMeetingId: body.originMeetingId || null,
        lastTouched: new Date(),
        events: {
          create: {
            event: body.originMeetingId ? "Raised in meeting" : "Added to register",
            actorId: session.user.id,
          },
        },
      },
      include: { owner: true, originMeeting: true, events: true },
    });
    return json({ item }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});
