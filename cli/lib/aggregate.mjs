import { createBucket, finalize } from "./words.mjs";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function makeRanges(now = new Date()) {
  const to = now.toISOString().slice(0, 10);
  const yearFrom = `${to.slice(0, 4)}-01-01`;
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 29);
  const daysFrom = start.toISOString().slice(0, 10);
  return {
    year: { from: yearFrom, to, bucket: createBucket() },
    days30: { from: daysFrom, to, bucket: createBucket() },
  };
}

export function payloadFor(tool, ranges) {
  const year = finalize(ranges.year.bucket, ranges.year.from, ranges.year.to);
  const days30 = finalize(ranges.days30.bucket, ranges.days30.from, ranges.days30.to);
  const empty = year.sessions === 0 && year.messages === 0 && days30.messages === 0;
  return { tool, year, days30, empty };
}

export function previewLines(reports) {
  const lines = [
    "GitHub Wrapped · local AI stats",
    "Counts only. No prompt text is uploaded.",
    "",
  ];
  for (const report of reports) {
    const stats = report.year;
    const top = stats.topWords[0];
    const project = stats.topProjects[0];
    const hour = busiest(stats.hourCounts);
    lines.push(`${label(report.tool)}`);
    if (report.empty) {
      lines.push("  nothing in range");
      lines.push("");
      continue;
    }
    lines.push(`  sessions     ${stats.sessions}`);
    lines.push(`  messages     ${stats.messages}`);
    lines.push(`  tokens       ${tokenTotal(stats.tokens)}`);
    lines.push(`  bro          ${stats.funWords.bro}`);
    lines.push(`  top word     ${top ? top.word : "—"}`);
    lines.push(`  top project  ${project ? project.name : "—"}`);
    lines.push(`  busiest hour ${hour == null ? "—" : formatHour(hour) + " UTC"}`);
    const day = busiest(stats.weekdayCounts);
    lines.push(`  busiest day  ${day == null ? "—" : WEEKDAYS[day]}`);
    lines.push("");
  }
  return lines.join("\n");
}

function label(tool) {
  if (tool === "claude-code") return "Claude Code";
  if (tool === "cursor") return "Cursor";
  return "Codex";
}

function tokenTotal(tokens) {
  return tokens.input + tokens.output + tokens.cacheRead + tokens.cacheWrite;
}

function busiest(counts) {
  let best = -1;
  let at = -1;
  counts.forEach((count, index) => {
    if (count > best) {
      best = count;
      at = index;
    }
  });
  return best > 0 ? at : null;
}

function formatHour(hour) {
  const suffix = hour < 12 ? "am" : "pm";
  return `${hour % 12 || 12}${suffix}`;
}
