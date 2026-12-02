import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { compare } from "bcryptjs";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { loginSchema } from "@/lib/validation/auth";
import { getStudentSignupEnabled } from "@/lib/settings";
import { canonicalEmail, normalizeEmail } from "@/lib/email-utils";

const providers: NextAuthConfig["providers"] = [
  Credentials({
    name: "E-posta ve şifre",
    credentials: {
      email: { label: "E-posta", type: "email" },
      password: { label: "Şifre", type: "password" },
    },
    async authorize(credentials) {
      const parsed = loginSchema.safeParse(credentials);
      if (!parsed.success) return null;

      const user = await prisma.user.findUnique({
        where: { email: parsed.data.email },
      });
      if (!user?.passwordHash || !user.isActive) return null;

      const valid = await compare(parsed.data.password, user.passwordHash);
      if (!valid) return null;

      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      return {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      };
    },
  }),
];

if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  providers.push(
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma) as NextAuthConfig["adapter"],
  providers,
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/giris" },
  trustHost: true,
  secret: process.env.AUTH_SECRET,
  events: {
    async createUser({ user }) {
      if (user.email) {
        await prisma.user.update({
          where: { id: user.id },
          data: { email: canonicalEmail(user.email), normalizedEmail: normalizeEmail(user.email) },
        }).catch(() => undefined);
      }
    },
    async signIn({ user }) {
      if (user.id) {
        await prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        }).catch(() => undefined);
      }
    },
  },
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider !== "google") return true;
      if (!user.email) return false;
      const existing = await prisma.user.findUnique({ where: { email: canonicalEmail(user.email) }, select: { isActive: true } });
      if (existing) return existing.isActive;
      const normalizedClash = await prisma.user.findFirst({ where: { normalizedEmail: normalizeEmail(user.email), id: { not: user.id } }, select: { id: true } });
      if (normalizedClash) return false;
      return getStudentSignupEnabled();
    },
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.id as string) || token.sub || "";
        session.user.role = (token.role as UserRole) || "STUDENT";
      }
      return session;
    },
  },
});
