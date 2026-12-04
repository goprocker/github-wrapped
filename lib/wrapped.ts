import { cacheLife, cacheTag } from "next/cache";

import { mergeAiStats } from "@/lib/ai-story";
import { analyzeCommits, dedupeCommits } from "@/lib/commit-stats";
import { calendarStats } from "@/lib/contributions";
import type { ContributionDay } from "@/lib/contributions";
import { computeRange, type RangeKey } from "@/lib/dates";
import { dbConfigured } from "@/lib/db";
import {
  getAccessToken,
  listAiStatsByLogin,
  saveSnapshot,
} from "@/lib/db";
import { githubToken } from "@/lib/env";
import {
  fetchContributions,
  fetchOwnedRepos,
  fetchPrivateCalendar,
  fetchRepo,
  fetchUser,
  searchCommits,
  searchCount,
} from "@/lib/github";
import type { OwnedRepo, RepoDetails } from "@/lib/github";
import { languageColor } from "@/lib/languages";
import type { StoryModel, WrappedResult } from "@/lib/types";
import { isValidUsername, normalizeUsername } from "@/lib/username";

export async function getPublicWrapped(
  username: string,
  from: string,
  to: string,
  rangeKey: RangeKey,
  authed: boolean,
): Promise<WrappedResult> {
  "use cache";
  cacheTag(`wrapped:${username}:${rangeKey}`);
  try {
    const result = await assemblePublic(username, from, to, rangeKey, authed);
    if (!result.ok && (result.error === "rate_limit" || result.error === "unavailable")) {
      cacheLife("seconds");
    } else if (result.ok && result.story.partial) {
      cacheLife("minutes");
    } else {
      cacheLife("hours");
    }
    return result;
  } catch {
    cacheLife("seconds");
    return { ok: false, error: "unavailable", login: username };
  }
}

export async function loadStory(options: {
  username: string;
  rangeKey: RangeKey;
  today: string;
  viewer: { githubId: string; login: string } | null;
}): Promise<WrappedResult> {
  const username = normalizeUsername(options.username).toLowerCase();
  if (!isValidUsername(username)) return { ok: false, error: "invalid" };
  const range = computeRange(options.rangeKey, options.today);
  const tokenPresent = Boolean(githubToken());
  const result = await getPublicWrapped(
    username,
    range.from,
    range.to,
    options.rangeKey,
    tokenPresent,
  );
  if (!result.ok) return result;

  const viewer = options.viewer;
  const isOwner =
    viewer != null && viewer.login.toLowerCase() === result.story.login.toLowerCase();
  let story = result.story;

  if (isOwner && viewer && dbConfigured()) {
    try {
      const token = await getAccessToken(viewer.githubId);
      if (token) {
        const calendar = await fetchPrivateCalendar(
          story.login,
          token,
          range.from,
          range.to,
        );
        if (calendar) {
          const stats = calendarStats(calendar.days, range.from, range.to);
          story = {
            ...story,
            ownerView: true,
            contributions: {
              ...statsFrom(stats, calendar.total),
              privateIncluded: calendar.privateIncluded,
              commitContributions: calendar.commitContributions,
            },
          };
        } else {
          story = {
            ...story,
            ownerView: true,
            warnings: [
              ...story.warnings,
              "GitHub didn't return private contribution totals. Reconnect if this keeps happening.",
            ],
          };
        }
      }
    } catch {
      story = {
        ...story,
        ownerView: true,
        warnings: [
          ...story.warnings,
          "Private contribution counts are unavailable until the database is reachable.",
        ],
      };
    }
  }

  if (dbConfigured()) {
    try {
      const saved = await listAiStatsByLogin(story.login);
      if (saved) {
        const period = options.rangeKey === "30d" ? "days30" : "year";
        const aiTools = mergeAiStats(
          saved.stats.map((row) => ({
            tool: row.tool,
            stats: row[period],
            isPublic: row.isPublic,
          })),
          isOwner,
        );
        if (aiTools) story = { ...story, aiTools };
      }
    } catch {
      story = {
        ...story,
        warnings: [...story.warnings, "Saved AI stats could not be loaded."],
      };
    }
  }

  if (isOwner && viewer && dbConfigured()) {
    try {
      await saveSnapshot(viewer.githubId, options.rangeKey, {
        total: story.contributions.total,
        privateIncluded: story.contributions.privateIncluded,
        longestStreak: story.contributions.longestStreak,
        persona: story.persona?.name ?? story.aiTools?.persona ?? null,
        topLanguage: story.languages[0]?.name ?? null,
        pullsOpened: story.pulls.opened,
        pullsMerged: story.pulls.merged,
        aiSessions: story.aiTools?.sessions ?? null,
        bro: story.aiTools?.bro ?? story.messages.bro,
      });
    } catch {
      // The story still renders if saving the snapshot fails.
    }
  }

  return { ok: true, story };
}

async function assemblePublic(
  username: string,
  from: string,
  to: string,
  rangeKey: RangeKey,
  authed: boolean,
): Promise<WrappedResult> {
  const token = authed ? githubToken() : null;
  const userResult = await fetchUser(username, token);
  if (!userResult.ok) {
    if (userResult.status === 404) return { ok: false, error: "not_found", login: username };
    if (userResult.message === "rate_limit") {
      return { ok: false, error: "rate_limit", login: username };
    }
    return { ok: false, error: "unavailable", login: username };
  }
  const user = userResult.data;
  if (user.type === "Organization") {
    return { ok: false, error: "organization", login: user.login };
  }

  const range = {
    key: rangeKey,
    from,
    to,
    year: to.slice(0, 4),
    label: "",
    shortLabel: "",
  };
  const computed = computeRange(range.key, to);
  range.label = computed.label;
  range.shortLabel = computed.shortLabel;

  const warnings: string[] = [];
  const [contributionResult, repoResult, commitResult, openedResult, mergedResult, issueResult] =
    await Promise.all([
      fetchContributions(user.login),
      fetchOwnedRepos(user.login, token),
      searchCommits(user.login, from, to, token),
      searchCount(`type:pr author:${user.login} created:${from}..${to}`, token),
      searchCount(
        `type:pr author:${user.login} is:merged merged:${from}..${to}`,
        token,
      ),
      searchCount(`type:issue author:${user.login} created:${from}..${to}`, token),
    ]);

  let days: ContributionDay[] = contributionResult.days;
  if (!contributionResult.ok || days.length === 0) {
    warnings.push("The contribution calendar didn't load, so streaks may be missing.");
  }
  const stats = calendarStats(days, from, to);
  let total = stats.total;
  if (days.length === 0 && contributionResult.heading != null && range.key === "year") {
    total = contributionResult.heading;
  }

  const repos = repoResult.ok ? repoResult.data : [];
  if (!repoResult.ok) warnings.push("Repository languages and stars are incomplete.");

  const commits = commitResult.ok
    ? dedupeCommits(commitResult.data, user.login)
    : [];
  if (!commitResult.ok) {
    warnings.push(
      commitResult.message === "rate_limit"
        ? "GitHub rate-limited commit search. Message and hour stats are missing."
        : "Commit search failed, so message stats are missing.",
    );
  }
  const analysis = analyzeCommits(commits);

  const details = new Map<string, RepoDetails>();
  const hydrate = analysis.repos
    .slice(0, 5)
    .filter((repo) => !repos.some((owned) => owned.fullName === repo.fullName));
  await Promise.all(
    hydrate.map(async (repo) => {
      const detail = await fetchRepo(repo.fullName, token);
      if (detail) details.set(repo.fullName, detail);
    }),
  );

  const pullsOpened = openedResult.ok ? openedResult.data.total : null;
  const pullsMerged = mergedResult.ok ? mergedResult.data.total : null;
  if (!openedResult.ok || !mergedResult.ok) {
    warnings.push("Pull request counts are missing because GitHub search was unavailable.");
  }

  const story: StoryModel = {
    login: user.login,
    name: user.name?.trim() || user.login,
    avatarUrl: user.avatarUrl,
    range,
    contributions: {
      ...statsFrom(stats, total),
      privateIncluded: null,
      commitContributions: null,
    },
    persona:
      analysis.persona && analysis.sampleSize >= 8
        ? {
            name: analysis.persona.name,
            hourLabel: analysis.persona.hourLabel,
            blurb: analysis.persona.blurb,
            sampleSize: analysis.sampleSize,
          }
        : null,
    languages: buildLanguages(repos, from, to, analysis.repos, details),
    repos: buildRepos(analysis.repos, repos, details),
    stars: repos.filter((repo) => !repo.fork).reduce((sum, repo) => sum + repo.stars, 0),
    starsPartial: user.publicRepos > repos.length,
    pulls: {
      opened: pullsOpened,
      merged: pullsMerged,
      sampleTitle: openedResult.ok ? (openedResult.data.titles[0] ?? null) : null,
    },
    issuesOpened: issueResult.ok ? issueResult.data.total : null,
    aiCommits: analysis.ai,
    messages: analysis.messages,
    aiTools: null,
    partial: warnings.length > 0,
    warnings,
    ownerView: false,
  };

  return { ok: true, story };
}

function statsFrom(
  stats: ReturnType<typeof calendarStats>,
  total: number,
): StoryModel["contributions"] {
  return {
    total,
    privateIncluded: null,
    longestStreak: stats.longestStreak,
    currentStreak: stats.currentStreak,
    activeDays: stats.activeDays,
    busiestWeekday: stats.busiestWeekday,
    busiestDate: stats.busiestDate,
    commitContributions: null,
  };
}

function buildLanguages(
  repos: OwnedRepo[],
  from: string,
  to: string,
  commitRepos: { fullName: string; commits: number }[],
  details: Map<string, RepoDetails>,
) {
  const weights = new Map<string, number>();
  for (const repo of repos) {
    if (repo.fork || !repo.language) continue;
    const pushed = repo.pushedAt?.slice(0, 10);
    if (pushed && (pushed < from || pushed > to)) continue;
    const weight = Math.log10(repo.size + 10);
    weights.set(repo.language, (weights.get(repo.language) ?? 0) + weight);
  }
  for (const repo of commitRepos) {
    const owned = repos.find((item) => item.fullName === repo.fullName);
    const language = owned?.language ?? details.get(repo.fullName)?.language ?? null;
    if (!language) continue;
    weights.set(language, (weights.get(language) ?? 0) + repo.commits);
  }
  const sum = [...weights.values()].reduce((total, value) => total + value, 0);
  if (sum <= 0) return [];
  return [...weights.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, weight]) => ({
      name,
      percent: Math.max(1, Math.round((weight / sum) * 100)),
      color: languageColor(name),
    }));
}

function buildRepos(
  commitRepos: { name: string; fullName: string; commits: number; url: string }[],
  owned: OwnedRepo[],
  details: Map<string, RepoDetails>,
): StoryModel["repos"] {
  const ownedRepos = owned.filter((repo) => !repo.fork);
  const entries = new Map<string, StoryModel["repos"][number]>();

  function ownedEntry(repo: OwnedRepo, commits = 0) {
    const current = entries.get(repo.fullName);
    if (current) {
      current.commits += commits;
      return;
    }
    entries.set(repo.fullName, {
      name: repo.name,
      fullName: repo.fullName,
      stars: repo.stars,
      commits,
      language: repo.language,
      url: repo.url,
    });
  }

  for (const repo of commitRepos) {
    const direct = ownedRepos.find((item) => item.fullName === repo.fullName);
    const mirrored = direct
      ? undefined
      : ownedRepos.find(
          (item) =>
            item.name.length >= 4 &&
            (repo.name === item.name ||
              repo.name.startsWith(`${item.name}_`) ||
              repo.name.startsWith(`${item.name}-`)),
        );
    const target = direct ?? mirrored;
    if (target) {
      ownedEntry(target, repo.commits);
      continue;
    }
    const detail = details.get(repo.fullName);
    entries.set(repo.fullName, {
      name: repo.name,
      fullName: repo.fullName,
      stars: detail?.stars ?? 0,
      commits: repo.commits,
      language: detail?.language ?? null,
      url: detail?.url ?? repo.url,
    });
  }

  for (const repo of ownedRepos.sort((a, b) => b.stars - a.stars).slice(0, 4)) {
    if (!entries.has(repo.fullName)) ownedEntry(repo);
  }

  return [...entries.values()]
    .sort((a, b) => b.commits - a.commits || b.stars - a.stars)
    .slice(0, 4);
}
