import { WEEKDAYS } from "@/lib/dates";
import { formatHour } from "@/lib/format";
import { busiestIndex, personaLine, personaName } from "@/lib/persona";
import { TOOL_LABELS, type PeriodStats } from "@/lib/ai-payload";
import type { AiToolsStory } from "@/lib/types";

export function mergeAiStats(
  rows: { tool: string; stats: PeriodStats; isPublic: boolean }[],
  viewerIsOwner: boolean,
): AiToolsStory | null {
  const visible = rows.filter((row) => viewerIsOwner || row.isPublic);
  if (visible.length === 0) return null;

  const hours = Array.from({ length: 24 }, () => 0);
  const weekdays = Array.from({ length: 7 }, () => 0);
  const projects = new Map<string, number>();
  const words = new Map<string, number>();
  let sessions = 0;
  let messages = 0;
  let userMessages = 0;
  let tokens = 0;
  let bro = 0;
  let please = 0;
  const tools: AiToolsStory["tools"] = [];

  for (const row of visible) {
    const stats = row.stats;
    sessions += stats.sessions;
    messages += stats.messages;
    userMessages += stats.userMessages;
    tokens +=
      stats.tokens.input +
      stats.tokens.output +
      stats.tokens.cacheRead +
      stats.tokens.cacheWrite;
    bro += stats.funWords.bro;
    please += stats.funWords.please;
    stats.hourCounts.forEach((count, index) => {
      hours[index] += count;
    });
    stats.weekdayCounts.forEach((count, index) => {
      weekdays[index] += count;
    });
    for (const project of stats.topProjects) {
      projects.set(project.name, (projects.get(project.name) ?? 0) + project.messages);
    }
    for (const word of stats.topWords) {
      words.set(word.word, (words.get(word.word) ?? 0) + word.count);
    }
    const id = row.tool as keyof typeof TOOL_LABELS;
    tools.push({
      id: row.tool,
      label: TOOL_LABELS[id] ?? row.tool,
      sessions: stats.sessions,
      messages: stats.messages,
      tokens:
        stats.tokens.input +
        stats.tokens.output +
        stats.tokens.cacheRead +
        stats.tokens.cacheWrite,
      bro: stats.funWords.bro,
    });
  }

  const hour = busiestIndex(hours);
  const dayIndex = busiestIndex(weekdays);
  const topWord = top(words);
  const name = hour == null ? null : personaName(hour);

  return {
    sessions,
    messages,
    userMessages,
    tokens,
    topProjects: [...projects.entries()]
      .map(([name, messages]) => ({ name, messages }))
      .sort((a, b) => b.messages - a.messages)
      .slice(0, 4),
    persona: name,
    hourLabel: hour == null ? null : formatHour(hour),
    bro,
    please,
    topWord,
    tools,
    includesPrivate: viewerIsOwner && rows.some((row) => !row.isPublic),
  };
}

export function personaSentence(story: AiToolsStory): string {
  if (!story.persona || !story.hourLabel) {
    return "The timestamps were shy, but the sessions were not.";
  }
  return `${personaLine(story.persona)} Most of those sessions cluster around ${story.hourLabel} UTC.`;
}

export function weekdayLabel(counts: number[]): string | null {
  const index = busiestIndex(counts);
  return index == null ? null : WEEKDAYS[index];
}

function top(counts: Map<string, number>): { word: string; count: number } | null {
  let best: { word: string; count: number } | null = null;
  for (const [word, count] of counts) {
    if (!best || count > best.count) best = { word, count };
  }
  return best;
}
