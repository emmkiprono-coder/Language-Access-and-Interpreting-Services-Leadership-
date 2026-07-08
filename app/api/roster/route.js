// /api/roster — the named coordinator report-out roll (read for all, manage for admin).
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json, str, oneOf, ValidationError } from "@/lib/api";
import { canManage, REGIONS } from "@/lib/domain";

export const GET = handler("roster.list", async () => {
  const { error } = await requireSession();
  if (error) return error;
  const roster = await prisma.rosterMember.findMany({
    where: { active: true },
    orderBy: [{ region: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
  });
  return json({ roster });
});

export const POST = handler("roster.create", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  if (!canManage(session.user.role)) return json({ error: "Admin only." }, 403);

  let body;
  try { body = await req.json(); } catch { return badRequest("Invalid JSON body."); }
  try {
    const name = str(body.name, { label: "Name", max: 120 });
    const region = oneOf(body.region, REGIONS, "region");
    const member = await prisma.rosterMember.create({ data: { name, region } });
    return json({ member }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return badRequest(err.message);
    throw err;
  }
});
