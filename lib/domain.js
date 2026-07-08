// Shared domain constants + small pure helpers. Single source of truth (DRY).

export const NAVY = "#003B5C";
export const TEAL = "#018181";
export const AMBER = "#B5740A";
export const RED = "#B42318";
export const GREEN = "#0E7A4F";

export const WORKGROUPS = [
  "Education", "QA", "AI", "Vendor", "VRI-OPI",
  "In-Person", "Operations-Finance", "Patient Experience-Safety",
];

export const MEETING_TYPES = [
  "Workgroup Sync", "Vendor Review", "1:1", "Leadership", "Ops Standup", "Project Checkpoint",
];

export const REGIONS = ["Enterprise", "Midwest IL", "Midwest WI", "SouthEast NC", "SouthEast GA"];

export const ITEM_TYPES = {
  ISSUE:     { label: "Issue",     color: RED,   bg: "#fdecec", desc: "A problem to resolve" },
  PROJECT:   { label: "Project",   color: NAVY,  bg: "#e8eef3", desc: "Scoped work with an outcome" },
  WORKGROUP: { label: "Workgroup", color: TEAL,  bg: "#e3f2f2", desc: "Standing workgroup matter" },
  FOLLOWUP:  { label: "Follow-up", color: AMBER, bg: "#fbf2e3", desc: "An action to chase down" },
};

export const ITEM_STATUS = {
  OPEN:        { label: "Open",        color: "#5a6b78", bg: "#eef2f5" },
  IN_PROGRESS: { label: "In progress", color: TEAL,      bg: "#e3f2f2" },
  BLOCKED:     { label: "Blocked",     color: RED,       bg: "#fdecec" },
  CLOSED:      { label: "Closed",      color: GREEN,     bg: "#e4f3ec" },
};

export const AGING_WARN = 14;      // days stale -> amber
export const AGING_ESCALATE = 30;  // days stale -> red escalate

export function daysSince(dateish) {
  if (!dateish) return 0;
  const then = new Date(dateish).getTime();
  return Math.floor((Date.now() - then) / 86400000);
}

export function fmtDate(dateish) {
  if (!dateish) return "";
  return new Date(dateish).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

// Permission guard used by API routes. Keep authorization logic in one place.
// ADMIN: full control. LEADER: create + edit items they own/created + shared meeting data.
// VIEWER: read only.
export function canWrite(role) {
  return role === "ADMIN" || role === "LEADER";
}
export function canManage(role) {
  return role === "ADMIN";
}
export function canEditItem(user, item) {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (user.role === "VIEWER") return false;
  // LEADER may edit items they created or own
  return item.createdById === user.id || item.ownerId === user.id;
}

// ---- Meeting visibility ----
// A meeting is visible to: admins, its creator, and (if PRIVATE) its participants
// matched by userId or email. TEAM meetings are visible to all signed-in users.
export function canSeeMeeting(user, meeting) {
  if (!user) return false;
  if (user.role === "ADMIN") return true;
  if (meeting.visibility === "TEAM") return true;
  if (meeting.createdById === user.id) return true;
  const email = (user.email || "").toLowerCase();
  return (meeting.participants || []).some(
    (p) => p.userId === user.id || (p.email && p.email === email)
  );
}

// Prisma `where` clause that returns only meetings the user may see.
// Used on every meeting list/read so private notes never leave the server.
export function visibleMeetingsWhere(user) {
  if (user.role === "ADMIN") return {};
  const email = (user.email || "").toLowerCase();
  return {
    OR: [
      { visibility: "TEAM" },
      { createdById: user.id },
      { participants: { some: { OR: [{ userId: user.id }, { email }] } } },
    ],
  };
}


// A resolution note is required to close HIGH-priority or PROJECT items.
export function requiresResolutionNote(item) {
  return item.priority === "HIGH" || item.type === "PROJECT";
}

// Derive project health from its items. Any blocked or 30d-stale item => RED,
// any overdue item => YELLOW, otherwise GREEN.
export function deriveHealth(items, agingEscalate = 30) {
  const now = Date.now();
  const stale = (i) => i.lastTouched && (now - new Date(i.lastTouched)) / 86400000 >= agingEscalate;
  const open = items.filter((i) => i.status !== "CLOSED");
  if (open.some((i) => i.status === "BLOCKED" || stale(i))) return "RED";
  if (open.some((i) => i.dueDate && new Date(i.dueDate) < new Date())) return "YELLOW";
  return "GREEN";
}

export function healthReason(items, agingEscalate = 30) {
  const now = Date.now();
  const stale = (i) => i.lastTouched && (now - new Date(i.lastTouched)) / 86400000 >= agingEscalate;
  const open = items.filter((i) => i.status !== "CLOSED");
  const blocked = open.filter((i) => i.status === "BLOCKED").length;
  const staleN = open.filter((i) => stale(i) && i.status !== "BLOCKED").length;
  const overdue = open.filter((i) => i.dueDate && new Date(i.dueDate) < new Date()).length;
  if (blocked) return `${blocked} blocked item${blocked > 1 ? "s" : ""}`;
  if (staleN) return `${staleN} item${staleN > 1 ? "s" : ""} 30+ days stale`;
  if (overdue) return `${overdue} overdue item${overdue > 1 ? "s" : ""}`;
  return "on track";
}
