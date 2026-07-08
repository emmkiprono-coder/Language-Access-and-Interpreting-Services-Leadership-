import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { PortalNav } from "@/components/PortalNav";

export default async function PortalLayout({ children }) {
  const session = await getServerSession(authOptions);
  if (!session?.user) redirect("/signin");

  return (
    <div>
      <PortalNav user={session.user} />
      <main style={{ maxWidth: 960, margin: "0 auto", padding: "24px 16px 72px" }}>
        {children}
      </main>
    </div>
  );
}
