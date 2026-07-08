// NextAuth configuration — email magic link, Prisma adapter, role-aware session.
import { PrismaAdapter } from "@auth/prisma-adapter";
import EmailProvider from "next-auth/providers/email";
import { prisma } from "./prisma";

// Allowlist: only pre-provisioned leadership emails can sign in.
// Set ALLOWED_EMAILS as a comma-separated list in env. Empty = allow any (dev only).
function isAllowed(email) {
  const raw = process.env.ALLOWED_EMAILS?.trim();
  if (!raw) return true;
  const list = raw.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return list.includes(email.toLowerCase());
}

export const authOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    EmailProvider({
      server: {
        host: process.env.EMAIL_SERVER_HOST,
        port: Number(process.env.EMAIL_SERVER_PORT || 587),
        auth: {
          user: process.env.EMAIL_SERVER_USER,
          pass: process.env.EMAIL_SERVER_PASSWORD,
        },
      },
      from: process.env.EMAIL_FROM,
    }),
  ],
  pages: {
    signIn: "/signin",
    verifyRequest: "/signin?check=1",
  },
  session: { strategy: "database" },
  callbacks: {
    async signIn({ user }) {
      if (!user?.email) return false;
      return isAllowed(user.email);
    },
    async session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
        session.user.role = user.role;
        session.user.region = user.region;
      }
      return session;
    },
  },
  events: {
    // When someone signs in, claim any participant rows that were created for
    // their email before they had an account (invited via Outlook paste).
    async signIn({ user }) {
      if (!user?.email || !user?.id) return;
      try {
        await prisma.meetingParticipant.updateMany({
          where: { email: user.email.toLowerCase(), userId: null },
          data: { userId: user.id },
        });
      } catch (err) {
        console.error(JSON.stringify({ level: "error", context: "auth.linkParticipants", message: err?.message }));
      }
    },
  },
};
