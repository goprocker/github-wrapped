import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { signIn } from "@/lib/auth";
import { oauthConfigured } from "@/lib/env";

export default function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <Suspense fallback={null}>
      <SignInBody searchParams={searchParams} />
    </Suspense>
  );
}

async function SignInBody({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  await connection();
  const query = await searchParams;
  const ready = oauthConfigured();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-5 py-10">
      <div className="flex flex-1 flex-col justify-center">
        <p className="text-sm tracking-[0.2em] text-[#d6ff3f] uppercase">GitHub Wrapped</p>
        <h1 className="mt-3 font-serif text-5xl">Connect with GitHub</h1>
        <p className="mt-4 text-white/70">
          We ask for <span className="text-white">read:user</span>,{" "}
          <span className="text-white">user:email</span>, and{" "}
          <span className="text-white">repo</span> so GitHub will include private
          contribution totals. The token stays on the server. We don&apos;t read
          your source.
        </p>
        {query.error ? (
          <p className="mt-4 rounded-2xl bg-[#ff4d1c]/15 px-4 py-3 text-sm text-[#ffd0c2]">
            GitHub sign-in didn&apos;t finish ({query.error}). Check the OAuth
            callback URL and database connection, then try again.
          </p>
        ) : null}
        {ready ? (
          <form
            className="mt-6"
            action={async () => {
              "use server";
              await signIn("github", { redirectTo: "/dashboard" });
            }}
          >
            <Button
              type="submit"
              className="h-12 rounded-full bg-[#d6ff3f] px-5 text-[#10140a] hover:bg-[#e7ff86]"
            >
              Continue with GitHub
            </Button>
          </form>
        ) : (
          <p className="mt-6 text-sm text-[#ffe14a]">
            This server needs AUTH_GITHUB_ID, AUTH_GITHUB_SECRET, AUTH_SECRET,
            and a database before sign-in can start.
          </p>
        )}
        <Link href="/" className="mt-6 text-sm text-white/60 underline">
          Back to the username lookup
        </Link>
      </div>
      <Footer />
    </main>
  );
}
