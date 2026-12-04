import assert from "node:assert/strict";
import test from "node:test";

import { uploadSchema } from "@/lib/ai-payload";
import { mergeAiStats } from "@/lib/ai-story";
import { analyzeCommits, dedupeCommits } from "@/lib/commit-stats";
import { calendarStats, parseContributionHtml } from "@/lib/contributions";
import { personaName } from "@/lib/persona";

const HTML = `
<td class="ContributionCalendar-day" data-date="2026-01-04" id="contribution-day-component-0-1" data-level="1"></td>
<tool-tip for="contribution-day-component-0-1">7 contributions on January 4th.</tool-tip>
<td class="ContributionCalendar-day" data-date="2026-01-05" id="contribution-day-component-0-2"></td>
<tool-tip for="contribution-day-component-0-2">No contributions on January 5th.</tool-tip>
<td class="ContributionCalendar-day" data-date="2026-01-06" id="contribution-day-component-0-3"></td>
<tool-tip for="contribution-day-component-0-3">1 contribution on January 6th.</tool-tip>
`;

test("parses contribution days and streaks", () => {
  const days = parseContributionHtml(HTML);
  assert.deepEqual(days, [
    { date: "2026-01-04", count: 7 },
    { date: "2026-01-05", count: 0 },
    { date: "2026-01-06", count: 1 },
  ]);
  const stats = calendarStats(
    [
      { date: "2026-01-01", count: 2 },
      { date: "2026-01-02", count: 2 },
      { date: "2026-01-03", count: 0 },
      { date: "2026-01-04", count: 4 },
    ],
    "2026-01-01",
    "2026-01-04",
  );
  assert.equal(stats.total, 8);
  assert.equal(stats.longestStreak, 2);
  assert.equal(stats.currentStreak, 1);
  assert.equal(stats.busiestDate?.date, "2026-01-04");
});

test("dedupes mirrored commits and reads message stats", () => {
  const commits = dedupeCommits(
    [
      {
        sha: "abc",
        message: "fix the bro build\n\nCo-authored-by: Copilot <copilot@github.com>",
        date: "2026-03-02T23:10:00.000-08:00",
        repo: "mirrors/linux",
        repoUrl: "https://github.com/mirrors/linux",
      },
      {
        sha: "abc",
        message: "fix the bro build\n\nCo-authored-by: Copilot <copilot@github.com>",
        date: "2026-03-02T23:10:00.000-08:00",
        repo: "octocat/linux",
        repoUrl: "https://github.com/octocat/linux",
      },
      {
        sha: "def",
        message: "wip",
        date: "2026-03-03T23:04:00.000Z",
        repo: "octocat/web",
        repoUrl: "https://github.com/octocat/web",
      },
    ],
    "octocat",
  );
  assert.equal(commits.length, 2);
  assert.equal(commits.find((commit) => commit.sha === "abc")?.repo, "octocat/linux");
  const stats = analyzeCommits(commits);
  assert.equal(stats.messages.fix, 1);
  assert.equal(stats.messages.wip, 1);
  assert.equal(stats.messages.bro, 1);
  assert.equal(stats.messages.shortest, "wip");
  assert.equal(stats.ai.total, 1);
  assert.equal(stats.ai.byTool[0]?.tool, "Copilot");
  assert.equal(stats.persona?.name, personaName(23));
});

test("upload payload rejects prompt text", () => {
  const period = {
    from: "2026-01-01",
    to: "2026-12-03",
    sessions: 1,
    messages: 2,
    userMessages: 1,
    assistantMessages: 1,
    tokens: { input: 10, output: 4, cacheRead: 0, cacheWrite: 0 },
    topProjects: [{ name: "wrapped", sessions: 1, messages: 2 }],
    hourCounts: Array.from({ length: 24 }, () => 0),
    weekdayCounts: Array.from({ length: 7 }, () => 0),
    topWords: [{ word: "bro", count: 3 }],
    funWords: {
      bro: 3,
      please: 0,
      thanks: 0,
      fix: 1,
      help: 0,
      bug: 0,
      sorry: 0,
      lol: 0,
      wip: 0,
      pls: 0,
      dude: 0,
      asap: 0,
    },
  };
  const good = uploadSchema.safeParse({
    generatedAt: "2026-12-03T00:00:00.000Z",
    tools: [{ tool: "claude-code", year: period, days30: period }],
  });
  assert.equal(good.success, true);
  const sneaky = uploadSchema.safeParse({
    generatedAt: "2026-12-03T00:00:00.000Z",
    tools: [{ tool: "claude-code", year: period, days30: period }],
    prompt: "please refactor the auth middleware",
  });
  assert.equal(sneaky.success, false);
  if (good.success) {
    const story = mergeAiStats(
      [{ tool: "claude-code", stats: good.data.tools[0].year, isPublic: true }],
      false,
    );
    assert.equal(story?.bro, 3);
    assert.equal(story?.topProjects[0]?.name, "wrapped");
  }
});
