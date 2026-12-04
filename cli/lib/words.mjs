export const FUN_KEYS = [
  "bro",
  "please",
  "thanks",
  "fix",
  "help",
  "bug",
  "sorry",
  "lol",
  "wip",
  "pls",
  "dude",
  "asap",
];

const STOP = new Set(
  `a an the and or but if to of in on for with at from by as is it this that i you we they my your our be was were been are not just so do did done its into over out up down about than then too very can could should would will what when where who how why this that have has had not are was were been being`.split(
    /\s+/,
  ),
);

export function emptyFun() {
  return Object.fromEntries(FUN_KEYS.map((key) => [key, 0]));
}

export function consumeText(bucket, text) {
  if (!text) return;
  const lower = String(text).toLowerCase();
  for (const key of FUN_KEYS) {
    const pattern = key === "bro" ? /\bbro+\b/g : new RegExp(`\\b${key}\\b`, "g");
    bucket.fun[key] += lower.match(pattern)?.length ?? 0;
  }
  const sample = lower.slice(0, 1500);
  for (const word of sample.match(/[a-z]{3,20}/g) ?? []) {
    if (STOP.has(word)) continue;
    bucket.words.set(word, (bucket.words.get(word) ?? 0) + 1);
  }
}

export function projectName(value) {
  if (!value) return "unknown";
  const decoded = decodeURIComponent(String(value).replace(/^file:\/\//, ""));
  const base = decoded.split(/[/\\]/).filter(Boolean).pop() ?? "unknown";
  const clean = base.replace(/[^\w .+-]/g, "").trim().slice(0, 48);
  return clean || "unknown";
}

export function inRange(iso, from, to) {
  if (!iso) return false;
  const day = String(iso).slice(0, 10);
  return day >= from && day <= to;
}

export function hourOf(iso) {
  const match = String(iso).match(/T(\d{2}):/);
  if (!match) return null;
  const hour = Number(match[1]);
  return hour >= 0 && hour <= 23 ? hour : null;
}

export function weekdayIndex(iso) {
  const [year, month, day] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function createBucket() {
  return {
    sessions: new Set(),
    messages: 0,
    userMessages: 0,
    assistantMessages: 0,
    tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    projects: new Map(),
    hours: Array.from({ length: 24 }, () => 0),
    weekdays: Array.from({ length: 7 }, () => 0),
    words: new Map(),
    fun: emptyFun(),
  };
}

export function remember(bucket, sessionId, project, iso, countsAsMessage) {
  const id = sessionId || "session";
  bucket.sessions.add(id);
  const entry = bucket.projects.get(project) ?? { sessions: new Set(), messages: 0 };
  entry.sessions.add(id);
  if (countsAsMessage) entry.messages += 1;
  bucket.projects.set(project, entry);
  if (!countsAsMessage) return;
  const hour = hourOf(iso);
  if (hour != null) bucket.hours[hour] += 1;
  const index = weekdayIndex(iso);
  if (Number.isInteger(index)) bucket.weekdays[index] += 1;
}

export function addTokens(bucket, usage) {
  bucket.tokens.input += usage.input || 0;
  bucket.tokens.output += usage.output || 0;
  bucket.tokens.cacheRead += usage.cacheRead || 0;
  bucket.tokens.cacheWrite += usage.cacheWrite || 0;
}

export function finalize(bucket, from, to) {
  const topWords = [...bucket.words.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));
  const topProjects = [...bucket.projects.entries()]
    .map(([name, info]) => ({
      name,
      sessions: info.sessions.size,
      messages: info.messages,
    }))
    .sort((a, b) => b.messages - a.messages || b.sessions - a.sessions)
    .slice(0, 5);
  return {
    from,
    to,
    sessions: bucket.sessions.size,
    messages: bucket.messages,
    userMessages: bucket.userMessages,
    assistantMessages: bucket.assistantMessages,
    tokens: bucket.tokens,
    topProjects,
    hourCounts: bucket.hours,
    weekdayCounts: bucket.weekdays,
    topWords,
    funWords: bucket.fun,
  };
}

export function applyRanges(ranges, iso, fn) {
  if (!iso) return;
  if (inRange(iso, ranges.year.from, ranges.year.to)) fn(ranges.year.bucket);
  if (inRange(iso, ranges.days30.from, ranges.days30.to)) fn(ranges.days30.bucket);
}
