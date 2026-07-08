// /api/export/minutes?meetingId= — meeting minutes as a Word document.
import { prisma } from "@/lib/prisma";
import { requireSession, handler, badRequest, json } from "@/lib/api";
import { canSeeMeeting } from "@/lib/domain";
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";

const P = (text, opts = {}) => new Paragraph({ children: [new TextRun({ text, ...opts })] });

export const GET = handler("export.minutes", async (req) => {
  const { error, session } = await requireSession();
  if (error) return error;
  const meetingId = new URL(req.url).searchParams.get("meetingId");
  if (!meetingId) return badRequest("meetingId is required.");

  const m = await prisma.meeting.findUnique({
    where: { id: meetingId },
    include: {
      participants: true,
      agendaItems: { orderBy: [{ sortOrder: "asc" }] },
      decisions: { orderBy: { createdAt: "asc" }, include: { decidedBy: { select: { name: true } } } },
      raisedItems: true,
      huddle: true,
    },
  });
  if (!m || !canSeeMeeting(session.user, m)) return json({ error: "Meeting not found." }, 404);

  const children = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun("Meeting Minutes — LA&IS")] }),
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(m.title)] }),
    P(`${m.date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}${m.time ? " · " + m.time : ""} · ${m.type}`),
    P(`Leader: Emmanuel Chepkwony`),
    m.attendees.length ? P(`Attendees: ${m.attendees.join(", ")}`) : null,
    m.objective ? P(`Objective: ${m.objective}`) : null,
  ].filter(Boolean);

  if (m.huddle && (m.huddle.lookBack || m.huddle.lookAhead || m.huddle.reliabilityFocus)) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun("Huddle")] }));
    children.push(P(`Days since last serious safety event: ${m.huddle.daysSinceSafetyEvent}`));
    if (m.huddle.reliabilityFocus) children.push(P(`High-reliability focus: ${m.huddle.reliabilityFocus}`));
    if (m.huddle.lookBack) children.push(P(`Look Back: ${m.huddle.lookBack}`));
    if (m.huddle.lookAhead) children.push(P(`Look Ahead: ${m.huddle.lookAhead}`));
  }

  children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun("Agenda and notes")] }));
  if (m.agendaItems.length === 0) children.push(P("No agenda topics recorded."));
  m.agendaItems.forEach((a, i) => {
    children.push(P(`${i + 1}. ${a.topic}`, { bold: true }));
    if (a.notes) children.push(P(a.notes));
  });

  children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun("Decisions")] }));
  if (m.decisions.length === 0) children.push(P("No decisions recorded."));
  m.decisions.forEach((d) => children.push(P(`• ${d.text}${d.decidedBy?.name ? ` (${d.decidedBy.name})` : ""}`)));

  children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun("Items raised")] }));
  if (m.raisedItems.length === 0) children.push(P("No items raised."));
  m.raisedItems.forEach((i) => children.push(P(`• ${i.title} — ${i.ownerName || "unowned"}, ${i.status}${i.dueDate ? ", due " + i.dueDate.toISOString().slice(0, 10) : ""}`)));

  const doc = new Document({ sections: [{ children }] });
  const buffer = await Packer.toBuffer(doc);
  const safe = m.title.replace(/[^\w\- ]+/g, "").slice(0, 60).trim().replace(/ +/g, "-");
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="minutes-${safe}.docx"`,
    },
  });
});
