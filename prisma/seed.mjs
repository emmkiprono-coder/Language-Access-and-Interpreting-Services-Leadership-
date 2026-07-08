// Seed the roster from the Weekly LA&IS Agenda and create the admin user.
// Run: npm run db:seed
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

const ROSTER = [
  { name: "Erika Rodriguez", region: "Enterprise" },
  { name: "Meg Adorno", region: "Midwest IL" },
  { name: "Hector Almeida", region: "SouthEast NC" },
  { name: "Jan Cranford", region: "SouthEast GA" },
  { name: "Grethel Dodge", region: "Midwest IL" },
  { name: "Liz Fernandez", region: "SouthEast NC" },
  { name: "Liliana Gismondi-Crook", region: "SouthEast NC" },
  { name: "Letisia Hernandez", region: "Midwest WI" },
  { name: "Agata Kmiec", region: "Midwest IL" },
  { name: "Brian Lezama", region: "SouthEast NC" },
  { name: "Gilbert Martinez", region: "SouthEast NC" },
  { name: "Mario Martinez", region: "Midwest WI" },
  { name: "Madison Rubio", region: "SouthEast NC" },
  { name: "Elizabeth Varo", region: "SouthEast GA" },
  { name: "Leandra Vernon", region: "SouthEast NC" },
  { name: "Alex Zambrano", region: "SouthEast NC" },
];

const STANDING_WORKGROUPS = [
  "Education", "QA", "AI", "Vendor", "VRI-OPI",
  "In-Person", "Operations-Finance", "Patient Experience-Safety",
];

async function main() {
  for (const name of STANDING_WORKGROUPS) {
    await prisma.workgroup.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log(`Workgroups seeded: ${STANDING_WORKGROUPS.length}.`);

  const adminEmail = process.env.ADMIN_EMAIL;
  if (adminEmail) {
    await prisma.user.upsert({
      where: { email: adminEmail },
      update: { role: "ADMIN", name: "Emmanuel Chepkwony" },
      create: { email: adminEmail, name: "Emmanuel Chepkwony", role: "ADMIN" },
    });
    console.log(`Admin ready: ${adminEmail}`);
  } else {
    console.warn("No ADMIN_EMAIL set; skipping admin seed.");
  }

  let i = 0;
  for (const m of ROSTER) {
    const existing = await prisma.rosterMember.findFirst({ where: { name: m.name } });
    if (!existing) {
      await prisma.rosterMember.create({ data: { ...m, sortOrder: i } });
    }
    i++;
  }
  console.log(`Roster seeded: ${ROSTER.length} coordinators.`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
