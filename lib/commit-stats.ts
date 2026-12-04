import { busiestIndex, personaLine, personaName } from "@/lib/persona";
import { formatHour } from "@/lib/format";

export type CommitRecord = {
  sha: string;
  message: string;
  date: string;
  repo: string;
  repoUrl: string;
};

export type ToolHit = { tool: string; count: number };

const STOP = new Set(
  `a an the and or but if to of in on for with at from by as is it this that i you we they my your our be was were been are not just so do did done it its into over out up down about than then too very can could should would will wont dont isn't im ive id youre your youve`.split(
    /\s+/,
  ),
);

const TOOLS: { tool: string; pattern: RegExp }[] = [
  {
    tool: "Copilot",
    pattern: /co-authored-by:[^\n]*copilot|\bgithub copilot\b|\bcopilot\b/i,
  },
  {
    tool: "Claude",
    pattern:
      /co-authored-by:[^\n]*claude|\bclaude\b|generated with \[claude/i,
  },
  {
    tool: "Cursor",
    pattern:
      /co-authored-by:[^\n]*cursor|\bmade with cursor\b|\bgenerated (?:with|by) cursor\b/i,
  },
  {
    tool: "ChatGPT",
    pattern:
      /co-authored-by:[^\n]*(chatgpt|gpt-4|openai)|\bchatgpt\b|\bgpt-4\b/i,
  },
  { tool: "Gemini", pattern: /co-authored-by:[^\n]*gemini|\bgemini\b/i },
  {
    tool: "Windsurf",
    pattern: /co-authored-by:[^\n]*(windsurf|codeium)|\bwindsurf\b|\bcodeium\b/i,
  },
  { tool: "Aider", pattern: /co-authored-by:[^\n]*aider|\baider\b/i },
  { tool: "Devin", pattern: /co-authored-by:[^\n]*devin|\bdevin\b/i },
  {
    tool: "Cody",
    pattern: /co-authored-by:[^\n]*cody@sourcegraph|\bsourcegraph cody\b/i,
  },
];

export function dedupeCommits(commits: CommitRecord[], login: string): CommitRecord[] {
  const owned = (repo: string) =>
    repo.toLowerCase().startsWith(`${login.toLowerCase()}/`);
  const bySha = new Map<string, CommitRecord>();
  for (const commit of commits) {
    const current = bySha.get(commit.sha);
    if (!current || (owned(commit.repo) && !owned(current.repo))) {
      bySha.set(commit.sha, commit);
    }
  }
  const byMoment = new Map<string, CommitRecord>();
  for (const commit of bySha.values()) {
    const subject = commit.message.split("\n")[0]?.trim() ?? "";
    const key = `${commit.date}|${subject}`;
    const current = byMoment.get(key);
    if (!current || (owned(commit.repo) && !owned(current.repo))) {
      byMoment.set(key, commit);
    }
  }
  return [...byMoment.values()];
}

export function analyzeCommits(commits: CommitRecord[]) {
  const hours = Array.from({ length: 24 }, () => 0);
  const repoCounts = new Map<string, { count: number; url: string }>();
  const wordCounts = new Map<string, number>();
  let fix = 0;
  let wip = 0;
  let bro = 0;
  let shortest: { text: string; length: number } | null = null;
  let longest: { text: string; length: number } | null = null;
  const toolCounts = new Map<string, number>();
  let aiTotal = 0;

  for (const commit of commits) {
    const hourMatch = commit.date.match(/T(\d{2}):/);
    if (hourMatch) hours[Number(hourMatch[1])] += 1;
    const repo = repoCounts.get(commit.repo) ?? { count: 0, url: commit.repoUrl };
    repo.count += 1;
    repoCounts.set(commit.repo, repo);

    const message = commit.message.trim();
    const matched = new Set<string>();
    for (const tool of TOOLS) {
      if (tool.pattern.test(message)) matched.add(tool.tool);
    }
    if (matched.size > 0) {
      aiTotal += 1;
      for (const tool of matched) {
        toolCounts.set(tool, (toolCounts.get(tool) ?? 0) + 1);
      }
    }

    if (isMerge(message) || message.length === 0) continue;
    const lower = message.toLowerCase();
    fix += countToken(lower, "fix");
    wip += countToken(lower, "wip");
    bro += (lower.match(/\bbro+\b/g) ?? []).length;
    const length = message.length;
    const preview = message.split("\n")[0]?.trim().slice(0, 140) ?? message;
    if (!shortest || length < shortest.length) shortest = { text: preview, length };
    if (!longest || length > longest.length) longest = { text: preview, length };

    const subject = message.split("\n")[0] ?? "";
    for (const word of tokenize(subject)) {
      wordCounts.set(word, (wordCounts.get(word) ?? 0) + 1);
    }
  }

  const hour = busiestIndex(hours);
  const topWord = topEntry(wordCounts);
  const byTool = [...toolCounts.entries()]
    .map(([tool, count]) => ({ tool, count }))
    .sort((a, b) => b.count - a.count);

  return {
    hours,
    sampleSize: commits.length,
    repos: [...repoCounts.entries()]
      .map(([fullName, info]) => ({
        fullName,
        name: fullName.split("/")[1] ?? fullName,
        commits: info.count,
        url: info.url,
      }))
      .sort((a, b) => b.commits - a.commits),
    persona:
      hour == null
        ? null
        : {
            name: personaName(hour),
            hour,
            hourLabel: formatHour(hour),
            blurb: personaLine(personaName(hour)),
          },
    messages: {
      topWord,
      fix,
      wip,
      bro,
      shortest: shortest?.text ?? null,
      longest: longest?.text ?? null,
      sampleSize: commits.length,
    },
    ai: { total: aiTotal, byTool, sampleSize: commits.length },
  };
}

function isMerge(message: string): boolean {
  return /^merge\b/i.test(message);
}

function countToken(message: string, word: string): number {
  return message.match(new RegExp(`\\b${word}\\b`, "g"))?.length ?? 0;
}

function tokenize(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z]{3,20}/g) ?? [];
  return words.filter((word) => !STOP.has(word));
}

function topEntry(counts: Map<string, number>): { word: string; count: number } | null {
  let best: { word: string; count: number } | null = null;
  for (const [word, count] of counts) {
    if (!best || count > best.count) best = { word, count };
  }
  return best && best.count > 1 ? best : null;
}
