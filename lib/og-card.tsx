import { formatCompact, formatNumber } from "@/lib/format";
import type { StoryModel } from "@/lib/types";

export function StoryImage({
  story,
  width,
  height,
}: {
  story: StoryModel;
  width: number;
  height: number;
}) {
  const landscape = width > height;
  const aiLine = story.aiTools
    ? `bro × ${formatNumber(story.aiTools.bro)}`
    : story.aiCommits.total > 0
      ? `${formatNumber(story.aiCommits.total)} AI commits`
      : story.persona?.name ?? "Public GitHub";

  if (!landscape) {
    return (
      <div
        style={{
          width,
          height,
          display: "flex",
          flexDirection: "column",
          background: "#07080a",
          color: "#f4efe6",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", padding: "88px 72px 48px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 28 }}>
            <span style={{ color: "#d6ff3f", letterSpacing: 4 }}>GITHUB WRAPPED</span>
            <span>{story.range.year}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", marginTop: 64 }}>
            {story.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={story.avatarUrl}
                alt=""
                width={140}
                height={140}
                style={{ borderRadius: 999, marginRight: 28 }}
              />
            ) : null}
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 64 }}>{story.name}</span>
              <span style={{ fontSize: 32, color: "#f4efe6aa", marginTop: 8 }}>@{story.login}</span>
            </div>
          </div>
          <span style={{ fontSize: 34, marginTop: 48, color: "#f4efe6cc" }}>{story.range.label}</span>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#d6ff3f",
            color: "#10140a",
            margin: "24px 48px 48px",
            borderRadius: 48,
            padding: "64px 56px",
            flexGrow: 1,
          }}
        >
          <span style={{ fontSize: 168, lineHeight: 0.9, fontWeight: 700 }}>
            {formatNumber(story.contributions.total)}
          </span>
          <span style={{ fontSize: 40, marginTop: 8 }}>contributions</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 18, marginTop: 48, fontSize: 36 }}>
            <span>{story.contributions.longestStreak} day streak</span>
            <span>{story.languages[0]?.name ?? "Many languages"}</span>
            <span>{story.persona?.name ?? aiLine}</span>
            <span>
              {story.pulls.merged == null
                ? "Pull requests unavailable"
                : story.pulls.merged === 1
                  ? "1 pull request merged"
                  : `${formatCompact(story.pulls.merged)} pull requests merged`}
            </span>
          </div>
          <div style={{ display: "flex", flexGrow: 1 }} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26 }}>
            <span>/u/{story.login}</span>
            <span>Built by Loop Found</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        width,
        height,
        display: "flex",
        flexDirection: "column",
        background: "#07080a",
        color: "#f4efe6",
        padding: landscape ? 56 : 80,
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24 }}>
        <span style={{ color: "#d6ff3f", letterSpacing: 3 }}>
          GITHUB WRAPPED {story.range.year}
        </span>
        <span style={{ color: "#f4efe6aa" }}>{story.range.shortLabel}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", marginTop: landscape ? 28 : 56 }}>
        {story.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={story.avatarUrl}
            alt=""
            width={landscape ? 84 : 120}
            height={landscape ? 84 : 120}
            style={{ borderRadius: 999, marginRight: 24 }}
          />
        ) : null}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: landscape ? 42 : 56 }}>{story.name}</span>
          <span style={{ fontSize: 28, color: "#f4efe6aa" }}>@{story.login}</span>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          marginTop: landscape ? 28 : 72,
        }}
      >
        <span
          style={{
            fontSize: landscape ? 108 : 150,
            lineHeight: 0.9,
            color: "#d6ff3f",
            fontWeight: 700,
          }}
        >
          {formatNumber(story.contributions.total)}
        </span>
        <span style={{ fontSize: 32, marginTop: 8 }}>contributions</span>
      </div>
      <div style={{ display: "flex", gap: 18, marginTop: landscape ? 28 : 48, flexWrap: "wrap" }}>
        <Pill label={`${story.contributions.longestStreak} day streak`} />
        <Pill label={story.languages[0]?.name ?? "Many languages"} />
        <Pill label={aiLine} />
        <Pill
          label={
            story.pulls.merged == null
              ? "PRs —"
              : `${formatCompact(story.pulls.merged)} merged`
          }
        />
      </div>
      <div style={{ display: "flex", flexGrow: 1 }} />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 24 }}>
        <span>/u/{story.login}</span>
        <span>Built by Loop Found</span>
      </div>
    </div>
  );
}

function Pill({ label }: { label: string }) {
  return (
    <div
      style={{
        display: "flex",
        background: "#ffffff14",
        borderRadius: 999,
        padding: "12px 20px",
        fontSize: 26,
      }}
    >
      {label}
    </div>
  );
}

export function FallbackImage({
  username,
  width,
  height,
  message,
}: {
  username: string;
  width: number;
  height: number;
  message: string;
}) {
  return (
    <div
      style={{
        width,
        height,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        background: "#07080a",
        color: "#f4efe6",
        padding: 64,
      }}
    >
      <span style={{ color: "#d6ff3f", fontSize: 28, letterSpacing: 3 }}>GITHUB WRAPPED</span>
      <span style={{ fontSize: 72, marginTop: 24 }}>@{username}</span>
      <span style={{ fontSize: 32, marginTop: 16, color: "#f4efe6cc" }}>{message}</span>
    </div>
  );
}
