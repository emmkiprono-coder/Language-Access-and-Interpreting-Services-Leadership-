"use client";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";

export default function SignIn() {
  const params = useSearchParams();
  const checkMail = params.get("check") === "1";
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState("");

  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  async function submit() {
    if (!valid) { setError("Enter a valid email address."); return; }
    setStatus("sending"); setError("");
    try {
      const res = await signIn("email", { email: email.trim(), redirect: false, callbackUrl: "/dashboard" });
      if (res?.error) { setStatus("error"); setError("That email is not authorized for this portal."); }
      else setStatus("sent");
    } catch {
      setStatus("error"); setError("Could not send the link. Please try again.");
    }
  }

  const sent = status === "sent" || checkMail;

  return (
    <main style={wrap}>
      <div style={card}>
        <div style={{ marginBottom: 24 }}>
          <div style={eyebrow}>Language Access and Interpreting Services</div>
          <h1 style={h1}>Leadership Portal</h1>
          <p style={sub}>Sign in with your work email. We&apos;ll send a secure sign-in link.</p>
        </div>

        {sent ? (
          <div role="status" style={sentBox}>
            <strong>Check your email.</strong>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: "var(--muted)" }}>
              A sign-in link is on its way to {email || "your inbox"}. It expires shortly for security.
            </p>
          </div>
        ) : (
          <>
            <label style={label} htmlFor="email">Work email</label>
            <input
              id="email" type="email" autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              placeholder="you@advocatehealth.org"
              style={input} aria-invalid={!!error}
            />
            {error && <p role="alert" style={errStyle}>{error}</p>}
            <button className="btn" onClick={submit} disabled={status === "sending"} style={btn}>
              {status === "sending" ? "Sending link…" : "Send sign-in link"}
            </button>
          </>
        )}
      </div>
      <p style={foot}>Access is limited to authorized LA&amp;IS leadership.</p>
    </main>
  );
}

const wrap = { minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 20, gap: 14 };
const card = { background: "var(--card)", border: "1px solid var(--line)", borderRadius: 18, padding: 32, width: "100%", maxWidth: 420, boxShadow: "0 10px 40px rgba(0,40,60,.08)" };
const eyebrow = { fontSize: 11, fontWeight: 700, letterSpacing: ".09em", textTransform: "uppercase", color: "var(--teal)" };
const h1 = { fontSize: 26, fontWeight: 700, color: "var(--navy)", margin: "4px 0 6px" };
const sub = { fontSize: 14, color: "var(--muted)", margin: 0, lineHeight: 1.5 };
const label = { display: "block", fontSize: 12.5, fontWeight: 600, color: "#3a4a55", marginBottom: 6 };
const input = { width: "100%", border: "1px solid #d8e0e6", borderRadius: 10, padding: "11px 13px", fontSize: 15, outline: "none" };
const btn = { width: "100%", marginTop: 14, background: "var(--navy)", color: "#fff", border: "none", borderRadius: 10, padding: "12px 16px", fontSize: 15, fontWeight: 600 };
const errStyle = { color: "var(--red)", fontSize: 13, margin: "8px 0 0" };
const sentBox = { background: "#e3f2f2", border: "1px solid #c2e4e4", borderRadius: 12, padding: 16, fontSize: 15, color: "var(--navy)" };
const foot = { fontSize: 12.5, color: "#8a97a1" };
