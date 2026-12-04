"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { formatCompact, formatNumber, plural } from "@/lib/format";
import type { StoryModel } from "@/lib/types";

const DURATION = 7000;

export function StoryPlayer({ data }: { data: StoryModel }) {
  const slides = useMemo(() => buildSlides(data), [data]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const reduced = useReducedMotion();
  const elapsed = useRef(0);
  const down = useRef<{ x: number; y: number; t: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  useEffect(() => {
    elapsed.current = 0;
    setProgress(index === slides.length - 1 ? 1 : 0);
  }, [index, slides.length]);

  useEffect(() => {
    if (paused || reduced || index === slides.length - 1) return;
    const start = performance.now();
    const base = elapsed.current;
    let frame = 0;
    const tick = (now: number) => {
      const value = Math.min(1, (base + (now - start)) / DURATION);
      setProgress(value);
      if (value >= 1) {
        setIndex((current) => Math.min(slides.length - 1, current + 1));
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      elapsed.current = Math.min(DURATION, base + (performance.now() - start));
      cancelAnimationFrame(frame);
    };
  }, [paused, reduced, index, slides.length]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === " ") {
        event.preventDefault();
        setPaused((value) => !value);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function go(direction: number) {
    setPaused(false);
    setIndex((current) => {
      const next = current + direction;
      if (next < 0) return 0;
      if (next >= slides.length) return 0;
      return next;
    });
  }

  function onPointerDown(event: React.PointerEvent) {
    if ((event.target as HTMLElement).closest("[data-no-nav]")) return;
    down.current = { x: event.clientX, y: event.clientY, t: performance.now() };
    setPaused(true);
  }

  function onPointerUp(event: React.PointerEvent) {
    const start = down.current;
    down.current = null;
    if (!start) {
      setPaused(false);
      return;
    }
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const dt = performance.now() - start.t;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      go(dx < 0 ? 1 : -1);
      return;
    }
    if (dt < 280 && Math.abs(dx) < 14 && Math.abs(dy) < 14) {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      go(event.clientX - rect.left < rect.width * 0.3 ? -1 : 1);
      return;
    }
    setPaused(false);
  }

  const slide = slides[index];
  const sharePath = `/u/${data.login}${data.range.key === "30d" ? "?range=30d" : ""}`;

  async function copyLink() {
    const url = `${window.location.origin}${sharePath}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  function shareOnX() {
    const url = `${window.location.origin}${sharePath}`;
    const bits = [
      `My GitHub Wrapped ${data.range.year}: ${formatNumber(data.contributions.total)} contributions`,
      data.contributions.longestStreak
        ? `${data.contributions.longestStreak}-day streak`
        : null,
      data.persona?.name ?? data.aiTools?.persona ?? null,
    ].filter(Boolean);
    const text = `${bits.join(", ")}.`;
    const intent = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
    window.open(intent, "_blank", "noopener,noreferrer");
  }

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      className="relative h-dvh overflow-hidden outline-none"
      style={{ background: slide.bg, color: slide.fg }}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setPaused(false)}
    >
      <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-3 pt-[max(0.7rem,env(safe-area-inset-top))]">
        {slides.map((item, itemIndex) => {
          const value = itemIndex < index ? 1 : itemIndex === index ? progress || (reduced ? 1 : 0) : 0;
          return (
            <div
              key={item.id}
              className="h-1 flex-1 overflow-hidden rounded-full"
              style={{ background: slide.track }}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(value * 100)}
              aria-label={`Slide ${itemIndex + 1} of ${slides.length}`}
            >
              <div
                className="story-progress h-full rounded-full"
                style={{ width: `${value * 100}%`, background: slide.fg }}
              />
            </div>
          );
        })}
      </div>

      <div key={slide.id} className="rise h-full">
        {slide.render({
          copied,
          sharePath,
          onCopy: copyLink,
          onShare: shareOnX,
        })}
      </div>

      <div
        data-no-nav
        className="absolute inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 px-4 pb-[max(0.8rem,env(safe-area-inset-bottom))]"
      >
        <Button
          type="button"
          variant="outline"
          onClick={() => go(-1)}
          className="h-10 rounded-full border-current/20 bg-black/10 px-4 text-current hover:bg-black/20"
        >
          Back
        </Button>
        <p className="text-xs tracking-wide opacity-70">
          {index + 1} / {slides.length}
          {paused ? " · paused" : ""}
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={() => go(1)}
          className="h-10 rounded-full border-current/20 bg-black/10 px-4 text-current hover:bg-black/20"
        >
          {index === slides.length - 1 ? "Replay" : "Next"}
        </Button>
      </div>
    </div>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  return reduced;
}

function Count({ value }: { value: number }) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? value : 0);
  useEffect(() => {
    if (reduced) {
      setDisplay(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 800);
      const eased = 1 - (1 - t) ** 3;
      setDisplay(Math.round(value * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduced, value]);
  return <>{formatNumber(display)}</>;
}

type SlideActions = {
  copied: boolean;
  sharePath: string;
  onCopy: () => void;
  onShare: () => void;
};

type Slide = {
  id: string;
  bg: string;
  fg: string;
  track: string;
  render: (actions: SlideActions) => React.ReactNode;
};

function buildSlides(data: StoryModel): Slide[] {
  const slides: Slide[] = [
    frame("intro", "#07080a", "#f4efe6", () => <Intro data={data} />),
    frame("contributions", "#d6ff3f", "#10140a", () => <Contributions data={data} />),
    frame("streak", "#ff4d1c", "#1a0703", () => <Streak data={data} />),
    frame("rhythm", "#160b3a", "#f6f1ff", () => <Rhythm data={data} />),
    frame("languages", "#07110e", "#f3fff6", () => <Languages data={data} />),
    frame("repos", "#ffe14a", "#1a1400", () => <Repos data={data} />),
    frame("pulls", "#ff3d8a", "#fff7fb", () => <Pulls data={data} />),
    frame("ai", "#101210", "#f4efe6", () => <AiCommits data={data} />),
  ];
  if (data.aiTools) {
    slides.push(frame("assistant", "#1b1030", "#f6f1ff", () => <Assistant data={data} />));
  }
  slides.push(frame("words", "#f3ecdf", "#1c140c", () => <Words data={data} />));
  slides.push(
    frame("finale", "#07080a", "#f4efe6", (actions) => (
      <>
        <FinaleCard data={data} />
        <ShareActions data={data} actions={actions} />
      </>
    )),
  );
  return slides;
}

function frame(
  id: string,
  bg: string,
  fg: string,
  render: (actions: SlideActions) => React.ReactNode,
): Slide {
  return {
    id,
    bg,
    fg,
    track: "color-mix(in srgb, currentColor 22%, transparent)",
    render: (actions) => (
      <article className="flex h-full flex-col overflow-y-auto px-6 pt-14 pb-24 sm:px-12">
        <div className="my-auto">{render(actions)}</div>
      </article>
    ),
  };
}

function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-medium tracking-[0.22em] uppercase opacity-70">{children}</p>
  );
}

function Intro({ data }: { data: StoryModel }) {
  return (
    <div>
      <Kicker>GitHub Wrapped · {data.range.shortLabel}</Kicker>
      <div className="mt-8 flex items-center gap-4">
        {data.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={data.avatarUrl}
            alt=""
            className="size-16 rounded-full border border-white/20 object-cover"
          />
        ) : null}
        <div>
          <p className="text-sm opacity-70">@{data.login}</p>
          <p className="text-xl">{data.name}</p>
        </div>
      </div>
      <h1 className="mt-8 max-w-xl font-serif text-[clamp(3.4rem,11vw,7.5rem)] leading-[0.9] tracking-tight">
        Your year, out loud.
      </h1>
      <p className="mt-6 max-w-md text-lg opacity-80">
        {data.range.label}. Tap the right side to move. Hold to pause.
      </p>
    </div>
  );
}

function Contributions({ data }: { data: StoryModel }) {
  const quiet = data.contributions.total === 0;
  return (
    <div>
      <Kicker>{data.range.shortLabel}</Kicker>
      <p className="mt-6 text-[clamp(4.5rem,18vw,9rem)] leading-none font-semibold tracking-tight">
        <Count value={data.contributions.total} />
      </p>
      <h2 className="mt-2 text-3xl font-medium">contributions</h2>
      <p className="mt-6 max-w-md text-xl leading-snug">
        {quiet
          ? "A quiet stretch. The green squares took the time off."
          : `Spread across ${plural(data.contributions.activeDays, "active day")}. The calendar noticed.`}
      </p>
      {data.contributions.privateIncluded ? (
        <p className="mt-4 text-base opacity-80">
          Includes {formatNumber(data.contributions.privateIncluded)} private.
        </p>
      ) : null}
    </div>
  );
}

function Streak({ data }: { data: StoryModel }) {
  const streak = data.contributions.longestStreak;
  return (
    <div>
      <Kicker>Longest streak</Kicker>
      <p className="mt-6 text-[clamp(4.5rem,18vw,9rem)] leading-none font-semibold tracking-tight">
        <Count value={streak} />
      </p>
      <h2 className="mt-2 text-3xl font-medium">{streak === 1 ? "day" : "days"}</h2>
      <p className="mt-6 max-w-md text-xl leading-snug">
        {streak === 0
          ? "No run of back-to-back days. Consistency can start after coffee."
          : `You showed up ${plural(streak, "day")} in a row. Current streak: ${plural(data.contributions.currentStreak, "day")}.`}
      </p>
    </div>
  );
}

function Rhythm({ data }: { data: StoryModel }) {
  const day = data.contributions.busiestWeekday;
  return (
    <div>
      <Kicker>When you show up</Kicker>
      <h2 className="mt-6 font-serif text-[clamp(3.2rem,10vw,6.5rem)] leading-[0.9]">
        {day ? day.day : "No favorite day"}
      </h2>
      <p className="mt-5 max-w-md text-xl leading-snug">
        {day
          ? `${formatNumber(day.count)} contributions landed on a ${day.day}${
              data.contributions.busiestDate
                ? `. The single busiest date was ${data.contributions.busiestDate.date}.`
                : "."
            }`
          : "The calendar is empty for this stretch."}
      </p>
      {data.persona ? (
        <div className="mt-8">
          <p className="text-sm tracking-[0.18em] uppercase opacity-70">
            {data.persona.name} · around {data.persona.hourLabel}
          </p>
          <p className="mt-2 max-w-md text-lg opacity-90">
            {data.persona.blurb} Timed from {plural(data.persona.sampleSize, "commit")} in the
            timezone stamped on them.
          </p>
        </div>
      ) : (
        <p className="mt-8 max-w-md text-lg opacity-80">
          Not enough commit timestamps to call you an early bird or a night owl.
        </p>
      )}
    </div>
  );
}

function Languages({ data }: { data: StoryModel }) {
  const [first, second] = data.languages;
  return (
    <div>
      <Kicker>Languages</Kicker>
      <h2 className="mt-6 max-w-xl font-serif text-[clamp(2.8rem,8vw,5.4rem)] leading-[0.95]">
        {first
          ? second
            ? `You speak ${first.name}, with a ${second.name} accent.`
            : `You speak ${first.name}.`
          : "No language showed its face."}
      </h2>
      <ul className="mt-8 space-y-3">
        {data.languages.map((language) => (
          <li key={language.name}>
            <div className="mb-1 flex justify-between text-sm">
              <span>{language.name}</span>
              <span>{language.percent}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full"
                style={{ width: `${language.percent}%`, background: language.color }}
              />
            </div>
          </li>
        ))}
      </ul>
      {data.languages.length === 0 ? (
        <p className="mt-4 max-w-md text-lg opacity-80">
          Public repos in this stretch didn&apos;t advertise a primary language.
        </p>
      ) : null}
    </div>
  );
}

function Repos({ data }: { data: StoryModel }) {
  return (
    <div>
      <Kicker>Top repos</Kicker>
      <ul className="mt-6 space-y-4">
        {data.repos.map((repo) => (
          <li key={repo.fullName} className="border-t border-current/15 pt-3">
            <p className="text-2xl font-semibold tracking-tight">{repo.name}</p>
            <p className="mt-1 text-sm opacity-75">
              {repo.commits > 0 ? `${plural(repo.commits, "commit")} in the sample · ` : ""}
              {formatNumber(repo.stars)} stars
              {repo.language ? ` · ${repo.language}` : ""}
            </p>
          </li>
        ))}
      </ul>
      {data.repos.length === 0 ? (
        <p className="mt-6 text-xl">No public repos stepped forward.</p>
      ) : null}
      <p className="mt-6 text-sm opacity-70">
        {formatCompact(data.stars)} stars across public repos we could see
        {data.starsPartial ? " (the most recently updated ones)" : ""}.
      </p>
    </div>
  );
}

function Pulls({ data }: { data: StoryModel }) {
  const opened = data.pulls.opened;
  const merged = data.pulls.merged;
  return (
    <div>
      <Kicker>Pull requests</Kicker>
      {opened == null || merged == null ? (
        <p className="mt-6 text-2xl">GitHub search didn&apos;t return pull request counts.</p>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-6">
            <div>
              <p className="text-[clamp(3rem,12vw,6rem)] leading-none font-semibold">
                <Count value={opened} />
              </p>
              <p className="mt-2 text-lg">opened</p>
            </div>
            <div>
              <p className="text-[clamp(3rem,12vw,6rem)] leading-none font-semibold">
                <Count value={merged} />
              </p>
              <p className="mt-2 text-lg">merged</p>
            </div>
          </div>
          <p className="mt-6 max-w-md text-lg leading-snug">
            {opened === 0
              ? "Zero pull requests. You push straight ahead, or the work lives somewhere else."
              : "The rest are in a waiting room called review."}
          </p>
          {data.pulls.sampleTitle ? (
            <p className="mt-4 max-w-md text-sm opacity-80">Latest: {data.pulls.sampleTitle}</p>
          ) : null}
          {data.issuesOpened != null ? (
            <p className="mt-2 text-sm opacity-80">
              Issues opened: {formatNumber(data.issuesOpened)}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function AiCommits({ data }: { data: StoryModel }) {
  const total = data.aiCommits.total;
  return (
    <div>
      <Kicker>AI pair programmer</Kicker>
      <p className="mt-6 text-[clamp(4rem,16vw,8rem)] leading-none font-semibold">
        <Count value={total} />
      </p>
      <h2 className="mt-2 max-w-md text-2xl">
        {total === 1 ? "commit mentions a coding agent" : "commits mention a coding agent"}
      </h2>
      <p className="mt-4 max-w-md text-lg opacity-85">
        {total === 0
          ? "No Copilot, Claude, Cursor, ChatGPT, or similar trailers in the commits we could read."
          : "Co-authored-by trailers and commit notes. You still get the author line."}
      </p>
      <ul className="mt-6 flex flex-wrap gap-2">
        {data.aiCommits.byTool.map((tool) => (
          <li key={tool.tool} className="rounded-full bg-white/10 px-3 py-1 text-sm">
            {tool.tool} {tool.count}
          </li>
        ))}
      </ul>
      {data.aiCommits.sampleSize > 0 ? (
        <p className="mt-4 text-sm opacity-60">
          From {plural(data.aiCommits.sampleSize, "unique public commit")}.
        </p>
      ) : null}
    </div>
  );
}

function Assistant({ data }: { data: StoryModel }) {
  const ai = data.aiTools;
  if (!ai) return null;
  const project = ai.topProjects[0];
  return (
    <div>
      <Kicker>What you told the AI</Kicker>
      <p className="mt-6 font-serif text-[clamp(3rem,10vw,6rem)] leading-[0.9]">
        bro × <Count value={ai.bro} />
      </p>
      <p className="mt-4 max-w-md text-lg">
        {ai.bro === 0
          ? "Not once, in the prompts we counted. Very professional."
          : `You said bro to an AI ${plural(ai.bro, "time")}.`}
      </p>
      <dl className="mt-8 grid grid-cols-3 gap-3 text-sm">
        <div>
          <dt className="opacity-60">Sessions</dt>
          <dd className="text-2xl font-semibold">{formatCompact(ai.sessions)}</dd>
        </div>
        <div>
          <dt className="opacity-60">Messages</dt>
          <dd className="text-2xl font-semibold">{formatCompact(ai.messages)}</dd>
        </div>
        <div>
          <dt className="opacity-60">Tokens</dt>
          <dd className="text-2xl font-semibold">{formatCompact(ai.tokens)}</dd>
        </div>
      </dl>
      <p className="mt-6 text-base opacity-85">
        {project ? `Top project: ${project.name}. ` : ""}
        {ai.persona && ai.hourLabel
          ? `${ai.persona}, around ${ai.hourLabel} UTC. `
          : ""}
        {ai.tools.map((tool) => tool.label).join(" · ")}
      </p>
    </div>
  );
}

function Words({ data }: { data: StoryModel }) {
  const word = data.messages.topWord;
  return (
    <div>
      <Kicker>Commit messages</Kicker>
      <p className="mt-6 text-sm tracking-[0.18em] uppercase opacity-60">Most-used word</p>
      <h2 className="mt-2 font-serif text-[clamp(3rem,10vw,6.2rem)] leading-[0.9]">
        {word ? word.word : "—"}
      </h2>
      <p className="mt-3 text-lg opacity-80">
        {word
          ? `${formatNumber(word.count)} times, in the subject line.`
          : "Not enough repeated words in the sample."}
      </p>
      <p className="mt-6 text-2xl">
        fix × {data.messages.fix} · wip × {data.messages.wip} · bro × {data.messages.bro}
      </p>
      <div className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
        <p>
          <span className="block opacity-60">Shortest</span>
          <span className="text-base">{data.messages.shortest ?? "—"}</span>
        </p>
        <p>
          <span className="block opacity-60">Longest</span>
          <span className="text-base">{data.messages.longest ?? "—"}</span>
        </p>
      </div>
    </div>
  );
}

function FinaleCard({ data }: { data: StoryModel }) {
  const aiLine = data.aiTools
    ? `bro × ${formatNumber(data.aiTools.bro)} to the AI`
    : data.aiCommits.total > 0
      ? `${formatNumber(data.aiCommits.total)} AI-assisted commits`
      : null;
  return (
    <div>
      <Kicker>That&apos;s a wrap</Kicker>
      <div className="mt-5 rounded-[28px] border border-white/15 bg-[#101114] p-5 text-[#f4efe6] shadow-[0_20px_80px_rgba(0,0,0,0.35)]">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs tracking-[0.18em] uppercase text-[#d6ff3f]">
            GitHub Wrapped {data.range.year}
          </p>
          <p className="text-xs text-white/50">{data.range.shortLabel}</p>
        </div>
        <div className="mt-4 flex items-center gap-3">
          {data.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.avatarUrl} alt="" className="size-12 rounded-full object-cover" />
          ) : null}
          <div>
            <p className="text-xl font-semibold">{data.name}</p>
            <p className="text-sm text-white/60">@{data.login}</p>
          </div>
        </div>
        <p className="mt-5 text-5xl font-semibold tracking-tight text-[#d6ff3f]">
          {formatNumber(data.contributions.total)}
        </p>
        <p className="text-sm text-white/70">contributions</p>
        <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <Stat label="Longest streak" value={`${data.contributions.longestStreak}d`} />
          <Stat label="Persona" value={data.persona?.name ?? data.aiTools?.persona ?? "—"} />
          <Stat label="Top language" value={data.languages[0]?.name ?? "—"} />
          <Stat
            label="PRs merged"
            value={data.pulls.merged == null ? "—" : formatNumber(data.pulls.merged)}
          />
        </div>
        {aiLine ? <p className="mt-4 text-sm text-white/80">{aiLine}</p> : null}
        <p className="mt-4 text-xs text-white/45">/u/{data.login}</p>
        <p className="mt-1 text-xs text-white/45">
          Built by{" "}
          <a href="https://loopfound.in" className="underline" data-no-nav>
            Loop Found
          </a>
        </p>
        {data.warnings[0] ? (
          <p className="mt-3 text-xs text-white/40">{data.warnings[0]}</p>
        ) : null}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-white/6 px-3 py-2">
      <p className="text-[11px] tracking-wide text-white/45 uppercase">{label}</p>
      <p className="truncate text-base">{value}</p>
    </div>
  );
}

function ShareActions({
  data,
  actions,
}: {
  data: StoryModel;
  actions: SlideActions;
}) {
  const download = `/api/card/${data.login}?size=story${
    data.range.key === "30d" ? "&range=30d" : ""
  }&download=1`;
  return (
    <div data-no-nav className="mt-4 grid grid-cols-3 gap-2">
      <Button
        nativeButton={false}
        render={<a href={download} />}
        className="h-11 rounded-full bg-[#d6ff3f] px-2 text-xs text-[#10140a] hover:bg-[#e7ff86]"
      >
        Save image
      </Button>
      <Button
        type="button"
        onClick={actions.onShare}
        className="h-11 rounded-full bg-white px-2 text-xs text-black hover:bg-white/90"
      >
        Share on X
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={actions.onCopy}
        className="h-11 rounded-full border-white/20 bg-transparent px-2 text-xs text-white"
      >
        {actions.copied ? "Copied" : "Copy link"}
      </Button>
    </div>
  );
}
