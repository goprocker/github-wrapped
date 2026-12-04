import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";

import { upsertUser } from "@/lib/db";
import { authSecret, readEnv } from "@/lib/env";

const githubId = readEnv("AUTH_GITHUB_ID");
const githubSecret = readEnv("AUTH_GITHUB_SECRET");

export const { handlers, auth, signIn, signOut } = NextAuth({
  secret: authSecret(),
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/signin", error: "/signin" },
  providers:
    githubId && githubSecret
      ? [
          GitHub({
            clientId: githubId,
            clientSecret: githubSecret,
            authorization: {
              params: { scope: "read:user user:email repo" },
            },
          }),
        ]
      : [],
  callbacks: {
    async signIn({ account, profile }) {
      const github = profile as
        | {
            id?: number | string;
            login?: string;
            name?: string | null;
            email?: string | null;
            avatar_url?: string | null;
          }
        | undefined;
      if (!account?.access_token || !github?.login || github.id == null) return false;
      try {
        await upsertUser({
          githubId: String(github.id),
          login: github.login,
          name: github.name ?? null,
          email: github.email ?? null,
          avatarUrl: github.avatar_url ?? null,
          accessToken: account.access_token,
        });
        return true;
      } catch {
        return false;
      }
    },
    async jwt({ token, profile }) {
      const github = profile as { id?: number | string; login?: string } | undefined;
      if (github?.login && github.id != null) {
        token.login = github.login;
        token.githubId = String(github.id);
      }
      return token;
    },
    async session({ session, token }) {
      session.user.login = String(token.login ?? "");
      session.user.githubId = String(token.githubId ?? "");
      return session;
    },
  },
});

export async function safeAuth() {
  if (!authSecret()) return null;
  try {
    return await auth();
  } catch {
    return null;
  }
}
