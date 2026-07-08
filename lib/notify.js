// Email notifications. Reuses the same SMTP credentials as sign-in links.
// All sends are fire-and-forget with logging; a failed email never fails the request.
import nodemailer from "nodemailer";
import { prisma } from "./prisma";

let transport = null;
function getTransport() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.EMAIL_SERVER_HOST,
      port: Number(process.env.EMAIL_SERVER_PORT || 587),
      auth: { user: process.env.EMAIL_SERVER_USER, pass: process.env.EMAIL_SERVER_PASSWORD },
    });
  }
  return transport;
}

export async function sendMail({ to, subject, text }) {
  if (!to) return;
  try {
    await getTransport().sendMail({ from: process.env.EMAIL_FROM, to, subject, text });
  } catch (err) {
    console.error(JSON.stringify({ level: "error", context: "notify.sendMail", to, subject, message: err?.message }));
  }
}

// Resolve an owner to an email: linked user first, then name match against users.
export async function resolveOwnerEmail(item) {
  if (item.ownerId) {
    const u = await prisma.user.findUnique({ where: { id: item.ownerId }, select: { email: true } });
    if (u?.email) return u.email;
  }
  if (item.ownerName) {
    const u = await prisma.user.findFirst({
      where: { name: { equals: item.ownerName, mode: "insensitive" } },
      select: { email: true },
    });
    if (u?.email) return u.email;
  }
  return null;
}

const portalUrl = () => process.env.NEXTAUTH_URL || "";

export async function notifyAssignment(item, actorName, previousOwner) {
  const email = await resolveOwnerEmail(item);
  if (!email) return;
  const handoff = previousOwner ? `reassigned from ${previousOwner} to you` : "assigned to you";
  await sendMail({
    to: email,
    subject: `[LA&IS] Assigned to you: ${item.title}`,
    text: [
      `An item was ${handoff}${actorName ? ` by ${actorName}` : ""}.`,
      ``,
      `Item: ${item.title}`,
      item.dueDate ? `Due: ${new Date(item.dueDate).toLocaleDateString("en-US")}` : null,
      item.workgroup ? `Workgroup: ${item.workgroup}` : null,
      ``,
      `Open the portal: ${portalUrl()}/register`,
    ].filter(Boolean).join("\n"),
  });
}
