#!/usr/bin/env node
import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

import { makeRanges, payloadFor, previewLines } from "./lib/aggregate.mjs";
import { defaultClaudeDir, scanClaude } from "./lib/claude.mjs";
import { defaultCodexDir, scanCodex } from "./lib/codex.mjs";
import { defaultCursorDirs, scanCursor } from "./lib/cursor.mjs";

const { values } = parseArgs({
  options: {
    token: { type: "string" },
    url: { type: "string" },
    yes: { type: "boolean", default: false },
    "dry-run": { type: "boolean", default: false },
    "claude-dir": { type: "string" },
    "cursor-dir": { type: "string" },
    "codex-dir": { type: "string" },
    help: { type: "boolean", default: false },
  },
});

if (values.help) {
  console.log(`gh-wrapped

Read local Claude Code, Cursor, and Codex logs, count sessions,
messages, tokens, and words, then upload those totals.

  --token       Dashboard token (or GH_WRAPPED_TOKEN)
  --url         Site origin (or GH_WRAPPED_URL)
  --dry-run     Print the JSON payload and do not upload
  --yes         Skip the confirmation prompt
  --claude-dir  Override ~/.claude
  --cursor-dir  Override the Cursor User directory
  --codex-dir   Override ~/.codex
`);
  process.exit(0);
}

const ranges = {
  "claude-code": makeRanges(),
  cursor: makeRanges(),
  codex: makeRanges(),
};

await scanClaude(values["claude-dir"] || defaultClaudeDir(), ranges["claude-code"]);
const cursorRoots = values["cursor-dir"] ? [values["cursor-dir"]] : defaultCursorDirs();
for (const root of cursorRoots) {
  await scanCursor(root, ranges.cursor);
}
await scanCodex(values["codex-dir"] || defaultCodexDir(), ranges.codex);

const reports = [
  payloadFor("claude-code", ranges["claude-code"]),
  payloadFor("cursor", ranges.cursor),
  payloadFor("codex", ranges.codex),
].filter((report) => !report.empty);

if (reports.length === 0) {
  console.error("No Claude Code, Cursor, or Codex activity found for this year.");
  process.exit(1);
}

const payload = {
  generatedAt: new Date().toISOString(),
  tools: reports.map(({ tool, year, days30 }) => ({ tool, year, days30 })),
};

console.error(previewLines(reports));

if (values["dry-run"]) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

if (!values.yes) {
  if (!input.isTTY) {
    console.error("Pass --yes to upload without a prompt.");
    process.exit(1);
  }
  const rl = createInterface({ input, output });
  const answer = await rl.question("Upload these totals to your Wrapped? [y/N] ");
  rl.close();
  if (!/^y(es)?$/i.test(answer.trim())) {
    console.error("Nothing uploaded.");
    process.exit(0);
  }
}

const token = values.token || process.env.GH_WRAPPED_TOKEN;
const url = values.url || process.env.GH_WRAPPED_URL;
if (!token || !url) {
  console.error("Need --token and --url (or GH_WRAPPED_TOKEN and GH_WRAPPED_URL).");
  process.exit(1);
}

const endpoint = new URL("/api/ai-stats", url.endsWith("/") ? url : `${url}/`);
const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(payload),
  signal: AbortSignal.timeout(20_000),
});
const body = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error(`Upload failed (${response.status}): ${body.error || "unknown"}`);
  process.exit(1);
}
console.log(`Saved. Open ${body.url}`);
