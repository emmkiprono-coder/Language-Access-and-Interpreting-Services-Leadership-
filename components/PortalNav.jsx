"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/register", label: "Issues" },
  { href: "/projects", label: "Projects" },
  { href: "/meetings", label: "Meetings" },
  { href: "/agenda", label: "Agenda Hub" },
  { href: "/huddle", label: "Huddle" },
  { href: "/roster", label: "Roster" },
];

export function PortalNav({ user }) {
  const path = usePathname();
  return (
    <header style={bar}>
      <div style={inner}>
        <div style={brand}>
          <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: ".08em", color: "var(--teal)", textTransform: "uppercase" }}>LA&amp;IS</span>
          <span style={{ fontWeight: 700, color: "var(--navy)", fontSize: 16 }}>Leadership Portal</span>
        </div>
        <nav style={nav} aria-label="Primary">
          {LINKS.map((l) => {
            const active = path === l.href || path.startsWith(l.href + "/");
            return (
              <Link key={l.href} href={l.href}
                style={{ ...navLink, ...(active ? navActive : {}) }}
                aria-current={active ? "page" : undefined}>
                {l.label}
              </Link>
            );
          })}
        </nav>
        <div style={userWrap}>
          <span style={userBadge} title={user.email}>
            {user.name || user.email}{user.role === "ADMIN" ? " · Admin" : ""}
          </span>
          <button className="btn" onClick={() => signOut({ callbackUrl: "/signin" })} style={signOutBtn}>
            Sign out
          </button>
        </div>
      </div>
    </header>
  );
}

const bar = { background: "#fff", borderBottom: "1px solid var(--line)", position: "sticky", top: 0, zIndex: 30 };
const inner = { maxWidth: 960, margin: "0 auto", padding: "10px 16px", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" };
const brand = { display: "flex", flexDirection: "column", lineHeight: 1.1, marginRight: 8 };
const nav = { display: "flex", gap: 4, flex: 1, flexWrap: "wrap" };
const navLink = { padding: "8px 12px", borderRadius: 8, fontSize: 14, fontWeight: 600, color: "var(--muted)", minHeight: 40, display: "inline-flex", alignItems: "center" };
const navActive = { background: "#eef4f7", color: "var(--navy)" };
const userWrap = { display: "flex", alignItems: "center", gap: 10 };
const userBadge = { fontSize: 12.5, color: "var(--muted)", maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const signOutBtn = { border: "1px solid #cdd7df", background: "#fff", color: "var(--navy)", padding: "7px 12px", fontSize: 13, fontWeight: 600, minHeight: 40 };
