import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { rotateCliToken, setToolVisibility } from "@/app/dashboard/actions";
import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { TOOL_LABELS } from "@/lib/ai-payload";
import { safeAuth, signOut } from "@/lib/auth";
import {
  dbConfigured,
  listAiStats,
  listSnapshots,
  revealCliToken,
} from "@/lib/db";
import { siteUrl } from "@/lib/env";
import { formatNumber } from "@/lib/format";

export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <DashboardBody />
    </Suspense>
  );
}

async function DashboardBody() {
  await connection();
  const session = await safeAuth();
  if (!session?.user?.githubId) redirect("/signin");
  if (!dbConfigured()) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 py-10">
        <h1 className="font-serif text-5xl">Database required</h1>
        <p className="mt-4 text-white/70">
          Sign-in reached this page, but no database is configured. Set
          DATABASE_URL to a Postgres connection string and reload.
        </p>
      </main>
    );
  }

  const user = session.user;
  let token: Awaited<ReturnType<typeof revealCliToken>> = null;
  let stats: Awaited<ReturnType<typeof listAiStats>> = [];
  let snapshots: Awaited<ReturnType<typeof listSnapshots>> = [];
  let failed = false;
  try {
    [token, stats, snapshots] = await Promise.all([
      revealCliToken(user.githubId),
      listAiStats(user.githubId),
      listSnapshots(user.githubId),
    ]);
  } catch {
    failed = true;
  }
  const origin = siteUrl();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-5 py-8">
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm tracking-[0.18em] text-[#d6ff3f] uppercase">Dashboard</p>
          <h1 className="mt-2 font-serif text-5xl">@{user.login}</h1>
        </div>
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/" });
          }}
        >
          <Button type="submit" variant="outline" className="rounded-full border-white/20">
            Sign out
          </Button>
        </form>
      </header>

      {failed ? (
        <p className="mt-8 rounded-2xl bg-[#ff4d1c]/15 px-4 py-3 text-sm">
          The database didn&apos;t respond. Check DATABASE_URL and try again.
        </p>
      ) : null}

      <section className="mt-8 grid gap-3 sm:grid-cols-2">
        <Link
          href={`/u/${user.login}`}
          className="rounded-3xl bg-[#d6ff3f] p-5 text-[#10140a]"
        >
          <p className="text-sm uppercase tracking-[0.16em]">This year</p>
          <p className="mt-2 text-2xl font-semibold">Open your Wrapped</p>
        </Link>
        <Link
          href={`/u/${user.login}?range=30d`}
          className="rounded-3xl border border-white/15 p-5"
        >
          <p className="text-sm uppercase tracking-[0.16em] text-white/50">Last 30 days</p>
          <p className="mt-2 text-2xl">A shorter story</p>
        </Link>
      </section>

      <section className="mt-8">
        <h2 className="text-xl">Saved on your account</h2>
        {snapshots.length === 0 ? (
          <p className="mt-2 text-sm text-white/60">
            Open your Wrapped once and we&apos;ll keep the latest totals here.
            Private contribution counts are included when GitHub returns them.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {snapshots.map((snapshot) => (
              <li key={snapshot.rangeKey} className="rounded-2xl bg-white/6 px-4 py-3 text-sm">
                <p className="text-white/50">
                  {snapshot.rangeKey === "30d" ? "Last 30 days" : "This year"}
                </p>
                <p className="mt-1 text-lg">
                  {formatNumber(snapshot.total)} contributions
                  {snapshot.privateIncluded
                    ? ` · ${formatNumber(snapshot.privateIncluded)} private`
                    : ""}
                  {snapshot.longestStreak
                    ? ` · ${snapshot.longestStreak}-day streak`
                    : ""}
                </p>
                <p className="text-white/60">
                  {[snapshot.persona, snapshot.topLanguage].filter(Boolean).join(" · ") ||
                    "Saved"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10 rounded-3xl border border-white/10 p-5">
        <h2 className="text-xl">AI coding tools</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/70">
          Logs stay on your computer. The CLI counts sessions, tokens, and words,
          shows a preview, and uploads those totals with the token below. Prompt
          text never leaves the machine.
        </p>
        {token ? (
          <label className="mt-4 block text-sm">
            <span className="text-white/50">Your upload token</span>
            <input
              readOnly
              value={token.token}
              className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs"
            />
          </label>
        ) : (
          <p className="mt-4 text-sm text-white/60">No token yet.</p>
        )}
        <form action={rotateCliToken} className="mt-3">
          <Button type="submit" className="rounded-full bg-white text-black hover:bg-white/90">
            {token ? "Rotate token" : "Create token"}
          </Button>
        </form>
        <pre className="mt-4 overflow-x-auto rounded-2xl bg-black/50 p-4 text-xs leading-relaxed text-[#d6ff3f]">
{`npx gh-wrapped --token ${token?.token ?? "YOUR_TOKEN"} --url ${origin}

# from a checkout of this repo, before the package is published
node cli/bin.mjs --token ${token?.token ?? "YOUR_TOKEN"} --url ${origin}`}
        </pre>
        <p className="mt-3 text-xs text-white/45">
          Reads ~/.claude, Cursor&apos;s local state, and ~/.codex. Use --dry-run
          to preview without uploading.
        </p>
      </section>

      <section className="mt-8">
        <h2 className="text-xl">Uploaded stats</h2>
        {stats.length === 0 ? (
          <p className="mt-2 text-sm text-white/60">Nothing uploaded yet.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {stats.map((row) => (
              <li key={row.tool} className="rounded-2xl bg-white/6 px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-lg">
                      {TOOL_LABELS[row.tool as keyof typeof TOOL_LABELS] ?? row.tool}
                    </p>
                    <p className="text-sm text-white/60">
                      {formatNumber(row.year.sessions)} sessions · bro ×{" "}
                      {formatNumber(row.year.funWords.bro)} ·{" "}
                      {row.isPublic ? "on your public story" : "only you can see this"}
                    </p>
                  </div>
                  <form action={setToolVisibility}>
                    <input type="hidden" name="tool" value={row.tool} />
                    <input type="hidden" name="isPublic" value={row.isPublic ? "false" : "true"} />
                    <Button type="submit" variant="outline" className="rounded-full border-white/20">
                      {row.isPublic ? "Hide" : "Show"}
                    </Button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-10">
        <Footer />
      </div>
    </main>
  );
}
