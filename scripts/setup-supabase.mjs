// One-shot Supabase provisioning + verification for the LA&IS Portal.
// Run AFTER filling DATABASE_URL, DIRECT_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
// in .env.local:   npm run setup:supabase
//
// It will: (1) verify the DB connection, (2) create the private storage bucket
// "lais-attachments" if missing, (3) report what's ready and what's still blank.

import { config } from "dotenv";
config({ path: ".env.local" });

const need = ["DATABASE_URL", "DIRECT_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const missing = need.filter((k) => !process.env[k] || process.env[k].includes("<FROM"));
if (missing.length) {
  console.error("\n✗ Missing values in .env.local:\n  " + missing.join("\n  "));
  console.error("\nFill these from your Supabase dashboard, then re-run.\n");
  process.exit(1);
}

console.log("\n— Step 1: database connection —");
try {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  const rows = await prisma.$queryRawUnsafe("select now() as now");
  console.log("  ✓ Connected. Server time:", rows[0].now);
  const tables = await prisma.$queryRawUnsafe(
    "select count(*)::int as n from information_schema.tables where table_schema='public'"
  );
  console.log(`  i ${tables[0].n} tables in public schema` + (tables[0].n === 0 ? "  (run: npx prisma db push)" : ""));
  await prisma.$disconnect();
} catch (e) {
  console.error("  ✗ DB connection failed:", e.message);
  console.error("    Check DIRECT_URL (port 5432); a '#' or '@' in the password must be URL-encoded.");
  process.exit(1);
}

console.log("\n— Step 2: storage bucket —");
try {
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: buckets, error } = await sb.storage.listBuckets();
  if (error) throw error;
  if (buckets.find((b) => b.name === "lais-attachments")) {
    console.log("  ✓ Bucket 'lais-attachments' already exists");
  } else {
    const { error: cErr } = await sb.storage.createBucket("lais-attachments", { public: false, fileSizeLimit: 26214400 });
    if (cErr) throw cErr;
    console.log("  ✓ Created private bucket 'lais-attachments' (25 MB limit)");
  }
} catch (e) {
  console.error("  ✗ Storage setup failed:", e.message);
  process.exit(1);
}

console.log("\n— Step 3: sign-in email config —");
const emailReady = process.env.EMAIL_SERVER_PASSWORD && !process.env.EMAIL_SERVER_PASSWORD.includes("<YOUR");
console.log(emailReady ? "  ✓ SMTP password set" : "  ! EMAIL_SERVER_PASSWORD still blank (sign-in links won't send until set)");

console.log("\n✓ Supabase is ready. Next: npx prisma db push && npm run db:seed\n");
