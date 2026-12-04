import { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      login: string;
      githubId: string;
    } & DefaultSession["user"];
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    login?: string;
    githubId?: string;
  }
}
