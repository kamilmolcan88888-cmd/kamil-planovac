import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Only locale detection/rewrites here. Authorization is checked on the server
// in the protected layout and in every server action (proxy is not a security boundary).
export default createMiddleware(routing);

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
