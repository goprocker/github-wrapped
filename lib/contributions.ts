import { WEEKDAYS, weekdayIndex } from "@/lib/dates";

export type ContributionDay = { date: string; count: number };

export type CalendarStats = {
  days: ContributionDay[];
  total: number;
  longestStreak: number;
  currentStreak: number;
  activeDays: number;
  busiestWeekday: { day: string; count: number } | null;
  busiestDate: { date: string; count: number } | null;
};

export function parseContributionHtml(html: string): ContributionDay[] {
  const dateById = new Map<string, string>();
  for (const match of html.matchAll(
    /<td\b[^>]*ContributionCalendar-day[^>]*>/g,
  )) {
    const tag = match[0];
    const date = tag.match(/data-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    if (date && id) dateById.set(id, date);
  }

  const days: ContributionDay[] = [];
  for (const match of html.matchAll(
    /<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([\s\S]*?)<\/tool-tip>/g,
  )) {
    const date = dateById.get(match[1]);
    if (!date) continue;
    const text = match[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    if (/no contributions/i.test(text)) {
      days.push({ date, count: 0 });
      continue;
    }
    const count = text.match(/(\d+)\s+contributions?/i);
    days.push({ date, count: count ? Number(count[1]) : 0 });
  }

  days.sort((a, b) => a.date.localeCompare(b.date));
  return days;
}

export function headingTotal(html: string): number | null {
  const match = html.match(/([\d,]+)\s+contributions/i);
  if (!match) return null;
  return Number(match[1].replace(/,/g, ""));
}

export function calendarStats(
  days: ContributionDay[],
  from: string,
  to: string,
): CalendarStats {
  const filtered = days
    .filter((day) => day.date >= from && day.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));

  let total = 0;
  let longest = 0;
  let run = 0;
  let activeDays = 0;
  let busiestDate: ContributionDay | null = null;
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];

  for (const day of filtered) {
    total += day.count;
    if (day.count > 0) {
      activeDays += 1;
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
    if (!busiestDate || day.count > busiestDate.count) busiestDate = day;
    weekdayCounts[weekdayIndex(day.date)] += day.count;
  }

  const byDate = new Map(filtered.map((day) => [day.date, day.count]));
  let current = 0;
  let cursor = to;
  if ((byDate.get(cursor) ?? 0) === 0) {
    const [year, month, day] = cursor.split("-").map(Number);
    const previous = new Date(Date.UTC(year, month - 1, day));
    previous.setUTCDate(previous.getUTCDate() - 1);
    cursor = previous.toISOString().slice(0, 10);
  }
  if ((byDate.get(cursor) ?? 0) > 0) {
    while ((byDate.get(cursor) ?? 0) > 0) {
      current += 1;
      const [year, month, day] = cursor.split("-").map(Number);
      const previous = new Date(Date.UTC(year, month - 1, day));
      previous.setUTCDate(previous.getUTCDate() - 1);
      cursor = previous.toISOString().slice(0, 10);
    }
  }

  let busiestWeekday: { day: string; count: number } | null = null;
  for (let index = 0; index < weekdayCounts.length; index += 1) {
    const count = weekdayCounts[index] ?? 0;
    if (!busiestWeekday || count > busiestWeekday.count) {
      busiestWeekday = { day: WEEKDAYS[index] ?? "Sunday", count };
    }
  }
  if (busiestWeekday && busiestWeekday.count === 0) busiestWeekday = null;
  if (busiestDate && busiestDate.count === 0) busiestDate = null;

  return {
    days: filtered,
    total,
    longestStreak: longest,
    currentStreak: current,
    activeDays,
    busiestWeekday,
    busiestDate,
  };
}
