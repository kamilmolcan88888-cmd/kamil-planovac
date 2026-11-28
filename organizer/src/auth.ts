import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import NextAuth, { CredentialsSignin, type DefaultSession, type NextAuthConfig } from "next-auth";
import Apple from "next-auth/providers/apple";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Nodemailer from "next-auth/providers/nodemailer";
import { db } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";
import { env } from "@/lib/env";
import { loginSchema } from "@/lib/validation";
import { sendMagicLink } from "@/server/mail";
import { verifyPassword } from "@/server/password";
import { limiters } from "@/server/rate-limit";
import { clientIp } from "@/server/request";

declare module "next-auth" {
  interface Session {
    user: { id: string } & DefaultSession["user"];
  }
}

class RateLimited extends CredentialsSignin {
  code = "rate_limited";
}

/** Which login methods are switched on (used by the login page). */
export function enabledProviders() {
  const e = env();
  return {
    google: !!(e.AUTH_GOOGLE_ID && e.AUTH_GOOGLE_SECRET),
    apple: e.AUTH_APPLE_ENABLED && !!(e.AUTH_APPLE_ID && e.AUTH_APPLE_SECRET),
    // Magic link works with SMTP, or in development where the link goes to the console.
    email: !!e.EMAIL_SERVER || e.NODE_ENV !== "production",
  };
}

function buildConfig(): NextAuthConfig {
  const e = env();
  const on = enabledProviders();
  const providers: NextAuthConfig["providers"] = [];

  if (on.google) {
    // Google verifies e-mail ownership, so linking to an existing account with the same e-mail is safe.
    providers.push(Google({ allowDangerousEmailAccountLinking: true }));
  }
  if (on.apple) {
    providers.push(Apple({ clientId: e.AUTH_APPLE_ID, clientSecret: e.AUTH_APPLE_SECRET }));
  }
  if (on.email) {
    providers.push(
      Nodemailer({
        server: e.EMAIL_SERVER ?? "smtp://localhost:25",
        from: e.EMAIL_FROM,
        maxAge: 30 * 60,
        sendVerificationRequest: async ({ identifier, url, request }) => {
          const ip = clientIp(request.headers);
          if (!limiters.magicLink.hit(`${identifier}|${ip}`).allowed) throw new Error("rate_limited");
          await sendMagicLink({ to: identifier, url, cookieHeader: request.headers.get("cookie") });
        },
      }),
    );
  }
  providers.push(
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw, request) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        const key = `${email}|${clientIp(request.headers)}`;
        if (!limiters.login.hit(key).allowed) throw new RateLimited();

        const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
        if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) return null;
        limiters.login.reset(key);
        return { id: user.id, name: user.name, email: user.email, image: user.image };
      },
    }),
  );

  return {
    adapter: DrizzleAdapter(db, {
      usersTable: users,
      accountsTable: accounts,
      sessionsTable: sessions,
      verificationTokensTable: verificationTokens,
    }),
    // JWT sessions: required for the password provider and keeps the API stateless for a future mobile app.
    session: { strategy: "jwt", maxAge: 60 * 24 * 60 * 60 },
    trustHost: true, // behind Cloudflare Tunnel
    providers,
    pages: { signIn: "/login", verifyRequest: "/login/check-email", error: "/login" },
    callbacks: {
      async signIn({ user, account }) {
        // Someone may have registered this e-mail with a password without owning it.
        // When the real owner proves ownership (Google / magic link), drop that unverified password.
        if ((account?.provider === "google" || account?.provider === "nodemailer") && user.email) {
          const [existing] = await db.select().from(users).where(eq(users.email, user.email)).limit(1);
          if (existing && existing.passwordHash && !existing.emailVerified) {
            await db
              .update(users)
              .set({ passwordHash: null, emailVerified: new Date() })
              .where(eq(users.id, existing.id));
          }
        }
        return true;
      },
      jwt({ token, user }) {
        if (user?.id) token.sub = user.id;
        return token;
      },
      session({ session, token }) {
        if (token.sub) session.user.id = token.sub;
        return session;
      },
    },
  };
}

// Lazy config: env is read on first request, not at build time.
export const { handlers, auth, signIn, signOut } = NextAuth(() => buildConfig());
