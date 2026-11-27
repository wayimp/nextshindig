import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { clientIp, loginAllowed, loginSucceeded } from "@/lib/ratelimit";

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      async authorize(raw, request) {
        const parsed = z.object({ email: z.string().email(), password: z.string().min(8) }).safeParse(raw);
        if (!parsed.success) return null;
        if (!(await loginAllowed(parsed.data.email, clientIp(request.headers)))) return null;
        const user = await db.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
        if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return null;
        if (user.status !== "ACTIVE") return null; // awaiting or refused approval
        await loginSucceeded(parsed.data.email);
        return { id: user.id, email: user.email, name: user.alias };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
