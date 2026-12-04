import { headingTotal, parseContributionHtml } from "@/lib/contributions";
import type { ContributionDay } from "@/lib/contributions";
import type { CommitRecord } from "@/lib/commit-stats";
import { addDays } from "@/lib/dates";

const USER_AGENT = "github-wrapped";

export class GithubError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type GhResult<T> =
  | { ok: true; data: T; remaining: number | null }
  | { ok: false; status: number; message: string };

export type GithubUser = {
  login: string;
  name: string | null;
  avatarUrl: string;
  bio: string | null;
  type: string;
  publicRepos: number;
  followers: number;
};

export type OwnedRepo = {
  fullName: string;
  name: string;
  stars: number;
  language: string | null;
  size: number;
  pushedAt: string | null;
  url: string;
  fork: boolean;
};

export type RepoDetails = {
  fullName: string;
  stars: number;
  language: string | null;
  url: string;
};

function headers(token: string | null, accept = "application/vnd.github+json"): HeadersInit {
  const result: Record<string, string> = {
    Accept: accept,
    "User-Agent": USER_AGENT,
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (token) result.Authorization = `Bearer ${token}`;
  return result;
}

async function request(
  url: string,
  token: string | null,
  accept?: string,
): Promise<GhResult<unknown>> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: headers(token, accept),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    return { ok: false, status: 0, message: "unavailable" };
  }
  const remaining = Number(response.headers.get("x-ratelimit-remaining"));
  if (response.status === 404) {
    return { ok: false, status: 404, message: "not_found" };
  }
  if (response.status === 403 || response.status === 429) {
    return { ok: false, status: response.status, message: "rate_limit" };
  }
  if (!response.ok) {
    return { ok: false, status: response.status, message: "unavailable" };
  }
  try {
    const data = await response.json();
    return {
      ok: true,
      data,
      remaining: Number.isFinite(remaining) ? remaining : null,
    };
  } catch {
    return { ok: false, status: response.status, message: "unavailable" };
  }
}

export async function fetchUser(
  login: string,
  token: string | null,
): Promise<GhResult<GithubUser>> {
  const result = await request(
    `https://api.github.com/users/${encodeURIComponent(login)}`,
    token,
  );
  if (!result.ok) return result;
  const user = result.data as {
    login?: string;
    name?: string | null;
    avatar_url?: string;
    bio?: string | null;
    type?: string;
    public_repos?: number;
    followers?: number;
    message?: string;
  };
  if (!user.login) return { ok: false, status: 404, message: "not_found" };
  return {
    ok: true,
    remaining: result.remaining,
    data: {
      login: user.login,
      name: user.name ?? null,
      avatarUrl: user.avatar_url ?? "",
      bio: user.bio ?? null,
      type: user.type ?? "User",
      publicRepos: user.public_repos ?? 0,
      followers: user.followers ?? 0,
    },
  };
}

export async function fetchOwnedRepos(
  login: string,
  token: string | null,
): Promise<GhResult<OwnedRepo[]>> {
  const result = await request(
    `https://api.github.com/users/${encodeURIComponent(login)}/repos?per_page=100&sort=updated&type=owner`,
    token,
  );
  if (!result.ok) return result;
  const repos = Array.isArray(result.data) ? result.data : [];
  return {
    ok: true,
    remaining: result.remaining,
    data: repos.map((repo) => {
      const item = repo as {
        full_name?: string;
        name?: string;
        stargazers_count?: number;
        language?: string | null;
        size?: number;
        pushed_at?: string | null;
        html_url?: string;
        fork?: boolean;
      };
      return {
        fullName: item.full_name ?? item.name ?? "repository",
        name: item.name ?? "repository",
        stars: item.stargazers_count ?? 0,
        language: item.language ?? null,
        size: item.size ?? 0,
        pushedAt: item.pushed_at ?? null,
        url: item.html_url ?? `https://github.com/${item.full_name ?? ""}`,
        fork: Boolean(item.fork),
      };
    }),
  };
}

export async function fetchRepo(
  fullName: string,
  token: string | null,
): Promise<RepoDetails | null> {
  const result = await request(
    `https://api.github.com/repos/${fullName}`,
    token,
  );
  if (!result.ok) return null;
  const repo = result.data as {
    full_name?: string;
    stargazers_count?: number;
    language?: string | null;
    html_url?: string;
  };
  return {
    fullName: repo.full_name ?? fullName,
    stars: repo.stargazers_count ?? 0,
    language: repo.language ?? null,
    url: repo.html_url ?? `https://github.com/${fullName}`,
  };
}

export async function fetchContributions(
  login: string,
): Promise<{ days: ContributionDay[]; heading: number | null; ok: boolean }> {
  try {
    const response = await fetch(
      `https://github.com/users/${encodeURIComponent(login)}/contributions`,
      {
        headers: {
          Accept: "text/html",
          "User-Agent": USER_AGENT,
        },
        signal: AbortSignal.timeout(12_000),
      },
    );
    if (!response.ok) return { days: [], heading: null, ok: false };
    const html = await response.text();
    return {
      days: parseContributionHtml(html),
      heading: headingTotal(html),
      ok: true,
    };
  } catch {
    return { days: [], heading: null, ok: false };
  }
}

type SearchPayload = {
  total_count?: number;
  items?: unknown[];
  message?: string;
};

export async function searchCount(
  query: string,
  token: string | null,
): Promise<GhResult<{ total: number; titles: string[] }>> {
  const url = `https://api.github.com/search/issues?q=${encodeURIComponent(query)}&per_page=5`;
  const result = await request(url, token);
  if (!result.ok) return result;
  const body = result.data as SearchPayload;
  const titles = (body.items ?? [])
    .map((item) => (item as { title?: string }).title ?? "")
    .filter((title) => title.length > 0 && title.length < 100)
    .slice(0, 1);
  return {
    ok: true,
    remaining: result.remaining,
    data: { total: body.total_count ?? 0, titles },
  };
}

export async function searchCommits(
  login: string,
  from: string,
  to: string,
  token: string | null,
): Promise<GhResult<CommitRecord[]>> {
  const query = `author:${login} author-date:${from}..${to}`;
  const commits: CommitRecord[] = [];
  let remaining: number | null = null;
  for (let page = 1; page <= 2; page += 1) {
    const url = `https://api.github.com/search/commits?q=${encodeURIComponent(query)}&per_page=100&page=${page}`;
    const result = await request(url, token);
    if (!result.ok) {
      if (page === 1) return result;
      break;
    }
    remaining = result.remaining;
    const body = result.data as SearchPayload;
    for (const item of body.items ?? []) {
      const row = item as {
        sha?: string;
        html_url?: string;
        commit?: { message?: string; author?: { date?: string } };
        repository?: { full_name?: string; html_url?: string };
      };
      if (!row.sha || !row.commit?.message) continue;
      commits.push({
        sha: row.sha,
        message: row.commit.message,
        date: row.commit.author?.date ?? "",
        repo: row.repository?.full_name ?? "unknown/unknown",
        repoUrl:
          row.repository?.html_url ??
          `https://github.com/${row.repository?.full_name ?? ""}`,
      });
    }
    const total = body.total_count ?? 0;
    if (commits.length >= total || commits.length >= 100 * page) {
      if ((body.items ?? []).length < 100) break;
    }
    if ((body.items ?? []).length < 100) break;
    if (remaining != null && remaining < 3) break;
  }
  return { ok: true, data: commits, remaining };
}

export type PrivateCalendar = {
  days: ContributionDay[];
  total: number;
  privateIncluded: number;
  commitContributions: number;
};

export async function fetchPrivateCalendar(
  login: string,
  token: string,
  from: string,
  to: string,
): Promise<PrivateCalendar | null> {
  const query = `
    query ($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          restrictedContributionsCount
          totalCommitContributions
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
  `;
  let response: Response;
  try {
    response = await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: headers(token),
      body: JSON.stringify({
        query,
        variables: {
          login,
          from: `${from}T00:00:00Z`,
          to: `${addDays(to, 1)}T00:00:00Z`,
        },
      }),
      signal: AbortSignal.timeout(12_000),
      cache: "no-store",
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;
  const body = (await response.json()) as {
    data?: {
      user?: {
        contributionsCollection?: {
          restrictedContributionsCount?: number;
          totalCommitContributions?: number;
          contributionCalendar?: {
            totalContributions?: number;
            weeks?: { contributionDays?: { date: string; contributionCount: number }[] }[];
          };
        };
      };
    };
  };
  const collection = body.data?.user?.contributionsCollection;
  if (!collection?.contributionCalendar) return null;
  const days: ContributionDay[] = [];
  for (const week of collection.contributionCalendar.weeks ?? []) {
    for (const day of week.contributionDays ?? []) {
      if (day.date >= from && day.date <= to) {
        days.push({ date: day.date, count: day.contributionCount });
      }
    }
  }
  return {
    days,
    total: collection.contributionCalendar.totalContributions ?? 0,
    privateIncluded: collection.restrictedContributionsCount ?? 0,
    commitContributions: collection.totalCommitContributions ?? 0,
  };
}
