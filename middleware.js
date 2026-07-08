// Protect all /(portal) routes: unauthenticated users are redirected to /signin.
export { default } from "next-auth/middleware";

export const config = {
  matcher: ["/dashboard/:path*", "/meetings/:path*", "/agenda/:path*", "/projects/:path*", "/register/:path*", "/huddle/:path*", "/roster/:path*"],
};
