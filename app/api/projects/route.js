// /api/projects — list with roll-ups, create.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, str, ValidationError } from "@/lib/api";
import { canWrite, deriveHealth, healthReason } from "@/lib/domain";

export const GET = handler("projects.list", async () => {
  const { error } = await requireSession();
  if (error) return error;
  const projects = await prisma.project.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      milestones: { orderBy: [{ sortOrder: "asc" }, { due: "asc" }] },
      items: { select: { id: true, title: true, status: true, ownerName: true, dueDate: true } },
    },
  });
  // Roll-ups: percent complete = closed items / total items
  const withRollups = projects.map((p) => {
    const total = p.items.length;
    const closed = p.items.filter((i) => i.status === "CLOSED").length;
    const auto = deriveHealth(p.items);
    const effectiveHealth = p.healthMode === "MANUAL" ? p.health : auto;
    return { ...p, health: effectiveHealth,
      healthAuto: auto, healthReason: healthReason(p.items),
      rollup: { total, closed, percent: total ? Math.round((closed / total) * 100) : 0,
        blocked: p.items.filter((i) => i.status === "BLOCKED").length } };
  });
  return json({ projects: withRollups });
});

export const POST = handler("projects.create", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);
  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  try {
    const name = str(body.name, { label: "Project name", max: 200 });
    const project = await prisma.project.create({
      data: {
        name,
        description: body.description ? String(body.description).slice(0, 5000) : null,
        workgroup: body.workgroup || null,
        targetDate: body.targetDate ? new Date(body.targetDate) : null,
        createdById: session.user.id,
      },
      include: { milestones: true, items: true },
    });
    return json({ project }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});
