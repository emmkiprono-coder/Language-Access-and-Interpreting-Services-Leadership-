// /api/projects/[id] — update health/details, manage milestones, delete.
// Milestone ops ride on PATCH via an "action" field to keep the API compact:
//   { action: "addMilestone", title, due } | { action: "toggleMilestone", milestoneId }
//   | { action: "removeMilestone", milestoneId } | plain field updates
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json } from "@/lib/api";
import { canWrite } from "@/lib/domain";

const HEALTH = ["GREEN", "YELLOW", "RED"];

export const PATCH = handler("projects.update", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);
  const project = await prisma.project.findUnique({ where: { id: params.id } });
  if (!project) return json({ error: "Project not found." }, 404);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }

  if (body.action === "addMilestone") {
    const title = String(body.title || "").trim();
    if (!title) return badRequest("Milestone title is required.");
    const count = await prisma.milestone.count({ where: { projectId: params.id } });
    await prisma.milestone.create({
      data: { projectId: params.id, title: title.slice(0, 200),
        due: body.due ? new Date(body.due) : null, sortOrder: count },
    });
  } else if (body.action === "toggleMilestone") {
    const m = await prisma.milestone.findUnique({ where: { id: body.milestoneId } });
    if (!m || m.projectId !== params.id) return badRequest("Milestone not found.");
    await prisma.milestone.update({ where: { id: m.id }, data: { done: !m.done } });
  } else if (body.action === "resetHealth") {
    await prisma.project.update({ where: { id: params.id }, data: { healthMode: "AUTO", healthOverrideBy: null } });
  } else if (body.action === "removeMilestone") {
    await prisma.milestone.deleteMany({ where: { id: body.milestoneId, projectId: params.id } });
  } else {
    const data = {};
    if (body.name !== undefined) {
      const n = String(body.name).trim();
      if (!n) return badRequest("Project name cannot be empty.");
      data.name = n.slice(0, 200);
    }
    if (body.health !== undefined) {
      if (!HEALTH.includes(body.health)) return badRequest("Invalid health.");
      data.health = body.health;
      data.healthMode = "MANUAL";
      data.healthOverrideBy = session.user.name || session.user.email;
    }
    if (body.description !== undefined) data.description = String(body.description).slice(0, 5000);
    if (body.targetDate !== undefined) data.targetDate = body.targetDate ? new Date(body.targetDate) : null;
    if (body.workgroup !== undefined) data.workgroup = body.workgroup || null;
    if (Object.keys(data).length) await prisma.project.update({ where: { id: params.id }, data });
  }

  const updated = await prisma.project.findUnique({
    where: { id: params.id },
    include: { milestones: { orderBy: [{ sortOrder: "asc" }] },
      items: { select: { id: true, title: true, status: true, ownerName: true, dueDate: true } } },
  });
  return json({ project: updated });
});

export const DELETE = handler("projects.delete", async (req, { params }) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (session.user.role !== "ADMIN") return json({ error: "Admin only." }, 403);
  await prisma.project.delete({ where: { id: params.id } });
  return json({ ok: true });
});
