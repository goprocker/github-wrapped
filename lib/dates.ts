const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export type RangeKey = "year" | "30d";

export function todayIso(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function weekdayIndex(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function weekdayName(iso: string): string {
  return WEEKDAYS[weekdayIndex(iso)];
}

export function formatPretty(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

export function computeRange(key: RangeKey, today: string) {
  const year = today.slice(0, 4);
  if (key === "30d") {
    const from = addDays(today, -29);
    return {
      key,
      from,
      to: today,
      year,
      label: `${formatPretty(from)} – ${formatPretty(today)}`,
      shortLabel: "Last 30 days",
    };
  }
  const from = `${year}-01-01`;
  return {
    key,
    from,
    to: today,
    year,
    label: `${formatPretty(from)} – ${formatPretty(today)}`,
    shortLabel: year,
  };
}

export function inDateRange(iso: string, from: string, to: string): boolean {
  const day = iso.slice(0, 10);
  return day >= from && day <= to;
}

export function hourFromTimestamp(iso: string): number | null {
  const match = iso.match(/T(\d{2}):/);
  if (!match) return null;
  const hour = Number(match[1]);
  return hour >= 0 && hour <= 23 ? hour : null;
}

export { WEEKDAYS };
