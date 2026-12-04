import type { RangeKey } from "@/lib/dates";

export type StoryModel = {
  login: string;
  name: string;
  avatarUrl: string;
  range: {
    key: RangeKey;
    from: string;
    to: string;
    label: string;
    shortLabel: string;
    year: string;
  };
  contributions: {
    total: number;
    privateIncluded: number | null;
    longestStreak: number;
    currentStreak: number;
    activeDays: number;
    busiestWeekday: { day: string; count: number } | null;
    busiestDate: { date: string; count: number } | null;
    commitContributions: number | null;
  };
  persona: {
    name: string;
    hourLabel: string;
    blurb: string;
    sampleSize: number;
  } | null;
  languages: { name: string; percent: number; color: string }[];
  repos: {
    name: string;
    fullName: string;
    stars: number;
    commits: number;
    language: string | null;
    url: string;
  }[];
  stars: number;
  starsPartial: boolean;
  pulls: { opened: number | null; merged: number | null; sampleTitle: string | null };
  issuesOpened: number | null;
  aiCommits: {
    total: number;
    sampleSize: number;
    byTool: { tool: string; count: number }[];
  };
  messages: {
    topWord: { word: string; count: number } | null;
    fix: number;
    wip: number;
    bro: number;
    shortest: string | null;
    longest: string | null;
    sampleSize: number;
  };
  aiTools: AiToolsStory | null;
  partial: boolean;
  warnings: string[];
  ownerView: boolean;
};

export type AiToolsStory = {
  sessions: number;
  messages: number;
  userMessages: number;
  tokens: number;
  topProjects: { name: string; messages: number }[];
  persona: string | null;
  hourLabel: string | null;
  bro: number;
  please: number;
  topWord: { word: string; count: number } | null;
  tools: {
    id: string;
    label: string;
    sessions: number;
    messages: number;
    tokens: number;
    bro: number;
  }[];
  includesPrivate: boolean;
};

export type WrappedResult =
  | { ok: true; story: StoryModel }
  | {
      ok: false;
      error: "not_found" | "invalid" | "organization" | "rate_limit" | "unavailable";
      login?: string;
    };
