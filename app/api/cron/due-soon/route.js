// Daily: email each owner whose items are due tomorrow or overdue.
import { prisma } from "@/lib/prisma";
import { sendMail, resolveOwnerEmail } from "@/lib/notify";

export async function GET(req) {
  const auth = req.headers.get("authorization");
  if (process.env.CRON_SECRET && auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const soon = new Date(Date.now() + 2 * 86400000);
  const items = await prisma.registerItem.findMany({
    where: { status: { not: "CLOSED" }, dueDate: { lte: soon } },
  });
  const byEmail = new Map();
  for (const item of items) {
    const email = await resolveOwnerEmail(item);
    if (!email) continue;
    if (!byEmail.has(email)) byEmail.set(email, []);
    byEmail.get(email).push(item);
  }
  let sent = 0;
  for (const [email, list] of byEmail) {
    const overdue = list.filter((i) => new Date(i.dueDate) < new Date());
    const dueSoon = list.filter((i) => !overdue.includes(i));
    await sendMail({
      to: email,
      subject: `[LA&IS] ${overdue.length ? `${overdue.length} overdue · ` : ""}${dueSoon.length} due soon`,
      text: [
        overdue.length ? `OVERDUE:` : null,
        ...overdue.map((i) => `- ${i.title} (was due ${new Date(i.dueDate).toLocaleDateString("en-US")})`),
        dueSoon.length ? `\nDUE SOON:` : null,
        ...dueSoon.map((i) => `- ${i.title} (due ${new Date(i.dueDate).toLocaleDateString("en-US")})`),
        ``, `${process.env.NEXTAUTH_URL || ""}/register`,
      ].filter((x) => x !== null).join("\n"),
    });
    sent++;
  }
  return Response.json({ ok: true, sent });
}
