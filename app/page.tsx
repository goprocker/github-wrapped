import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import { Footer } from "@/components/footer";
import { LandingForm } from "@/components/landing-form";
import { Button } from "@/components/ui/button";
import { safeAuth, signIn } from "@/lib/auth";
import { oauthConfigured } from "@/lib/env";

const SQUARES = [
  1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0,
  1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 1, 0, 0, 1,
];

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#07080a] text-[#f4efe6]">
      <div
        className="pointer-events-none absolute top-0 right-0 hidden h-[460px] w-[460px] opacity-70 sm:block"
        style={{ maskImage: "linear-gradient(to left, black 20%, transparent)" }}
        aria-hidden="true"
      >
        <div className="absolute -top-16 right-[-8%] grid w-[420px] grid-cols-7 gap-2">
          {SQUARES.map((on, index) => (
            <span
              key={index}
              className="aspect-square rounded-[4px]"
              style={{ background: on ? "#d6ff3f" : "rgba(214,255,63,0.08)" }}
            />
          ))}
        </div>
      </div>
      <div className="relative mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-5 py-6">
        <Suspense fallback={<div className="h-10" />}>
          <TopBar />
        </Suspense>
        <div className="flex flex-1 flex-col justify-center py-12">
          <p className="text-sm tracking-[0.22em] text-[#d6ff3f] uppercase">2026</p>
          <h1 className="mt-3 max-w-xl font-serif text-[clamp(3.5rem,12vw,6.5rem)] leading-[0.88] tracking-tight">
            GitHub Wrapped
          </h1>
          <p className="mt-5 max-w-md text-lg text-white/75">
            A year of commits, pull requests, and the words you left in the log.
            Type a username. No account, no install.
          </p>
          <div className="mt-8">
            <Suspense fallback={null}>
              <Lookup searchParams={searchParams} />
            </Suspense>
          </div>
          <p className="mt-4 text-center text-sm text-white/50">
            Try{" "}
            <Link className="text-white underline decoration-white/30" href="/u/torvalds">
              torvalds
            </Link>{" "}
            or{" "}
            <Link className="text-white underline decoration-white/30" href="/u/gaearon">
              gaearon
            </Link>
          </p>
          <Suspense fallback={null}>
            <ConnectBlock />
          </Suspense>
        </div>
        <Footer />
      </div>
    </main>
  );
}

async function Lookup({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const query = await searchParams;
  return <LandingForm invalid={query.error === "username"} />;
}

async function TopBar() {
  await connection();
  const session = await safeAuth();
  return (
    <header className="flex items-center justify-between text-sm">
      <span className="tracking-[0.16em] uppercase text-white/60">Loop Found</span>
      {session?.user?.login ? (
        <Link href="/dashboard" className="rounded-full bg-white/10 px-3 py-1.5">
          @{session.user.login}
        </Link>
      ) : (
        <span className="text-white/40">No sign-in required</span>
      )}
    </header>
  );
}

async function ConnectBlock() {
  await connection();
  const ready = oauthConfigured();
  const session = await safeAuth();
  if (session?.user?.login) {
    return (
      <p className="mt-8 text-center text-sm text-white/70">
        Signed in as @{session.user.login}.{" "}
        <Link className="underline" href={`/u/${session.user.login}`}>
          Open your Wrapped
        </Link>
      </p>
    );
  }
  return (
    <div className="mt-10 rounded-3xl border border-white/10 bg-white/5 p-5">
      <p className="text-sm tracking-[0.16em] text-white/50 uppercase">Optional</p>
      <h2 className="mt-2 text-2xl">Connect with GitHub</h2>
      <p className="mt-2 text-sm leading-relaxed text-white/70">
        Sign in to count private contributions, save your Wrapped, and upload
        local Claude Code, Cursor, and Codex stats. The username lookup above
        stays open to everyone.
      </p>
      {ready ? (
        <form
          className="mt-4"
          action={async () => {
            "use server";
            await signIn("github", { redirectTo: "/dashboard" });
          }}
        >
          <Button
            type="submit"
            className="h-11 rounded-full bg-white px-5 text-black hover:bg-white/90"
          >
            Connect with GitHub
          </Button>
        </form>
      ) : (
        <p className="mt-4 text-sm text-[#ffe14a]">
          Sign-in isn&apos;t configured on this server yet. Add the GitHub OAuth
          app credentials and a database URL, then restart.
        </p>
      )}
    </div>
  );
}
