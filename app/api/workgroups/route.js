// /api/workgroups — list all workgroups; any leader can add one.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, str, ValidationError } from "@/lib/api";
import { canWrite } from "@/lib/domain";

export const GET = handler("workgroups.list", async () => {
  const { error } = await requireSession();
  if (error) return error;
  const workgroups = await prisma.workgroup.findMany({ orderBy: { name: "asc" } });
  return json({ workgroups });
});

export const POST = handler("workgroups.create", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canWrite(session.user.role)) return json({ error: "Read-only role." }, 403);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  try {
    const name = str(body.name, { label: "Workgroup name", max: 80 });
    // Case-insensitive duplicate check: return the existing group instead of erroring.
    const existing = await prisma.workgroup.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
    });
    if (existing) return json({ workgroup: existing, existed: true });
    const workgroup = await prisma.workgroup.create({ data: { name } });
    return json({ workgroup }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});
