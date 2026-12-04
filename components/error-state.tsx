import Link from "next/link";

import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";

const COPY = {
  invalid: {
    title: "That username doesn't look right.",
    body: "GitHub usernames use letters, numbers, and single hyphens.",
  },
  not_found: {
    title: "No GitHub user by that name.",
    body: "Check the spelling, or try someone famously public.",
  },
  organization: {
    title: "That's an organization.",
    body: "Wrapped is for people. Try a personal username instead.",
  },
  rate_limit: {
    title: "GitHub asked us to slow down.",
    body: "The public API limit is small without a token. Wait a minute and try again. A server-side GITHUB_TOKEN raises the ceiling.",
  },
  unavailable: {
    title: "GitHub didn't answer.",
    body: "The request failed before we could build a story. Try again in a moment.",
  },
} as const;

export function ErrorState({
  kind,
  login,
}: {
  kind: keyof typeof COPY;
  login?: string;
}) {
  const copy = COPY[kind];
  return (
    <main className="flex min-h-dvh flex-col bg-[#07080a] px-6 py-10 text-[#f4efe6]">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center">
        <p className="text-sm uppercase tracking-[0.2em] text-[#d6ff3f]">GitHub Wrapped</p>
        <h1 className="mt-4 font-serif text-5xl leading-none">{copy.title}</h1>
        <p className="mt-4 text-lg text-white/70">
          {login ? <span className="text-white">@{login}. </span> : null}
          {copy.body}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button
            nativeButton={false}
            render={<Link href="/" />}
            className="h-11 rounded-full bg-[#d6ff3f] px-5 text-[#10140a] hover:bg-[#e7ff86]"
          >
            Try another name
          </Button>
          {kind === "rate_limit" ? (
            <Button
              nativeButton={false}
              variant="outline"
              render={<Link href={login ? `/u/${login}` : "/"} />}
              className="h-11 rounded-full border-white/20 bg-transparent px-5 text-white"
            >
              Retry
            </Button>
          ) : null}
        </div>
      </div>
      <Footer />
    </main>
  );
}
