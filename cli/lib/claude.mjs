import os from "node:os";
import path from "node:path";

import { readJsonl, textOf, isToolResult, walk } from "./files.mjs";
import { addTokens, applyRanges, consumeText, projectName, remember } from "./words.mjs";

export function defaultClaudeDir() {
  return path.join(os.homedir(), ".claude");
}

export async function scanClaude(root, ranges) {
  const files = await walk(root, (full) => full.endsWith(".jsonl"));
  const seenUsage = new Map();
  for (const file of files) {
    const subagent = file.includes(`${path.sep}subagents${path.sep}`);
    const fallbackSession = path.basename(file, ".jsonl");
    await readJsonl(file, (event) => {
      const iso = event.timestamp;
      const sessionId = event.sessionId || fallbackSession;
      const project = projectName(event.cwd || path.basename(path.dirname(file)));
      if (event.type === "user" && !subagent && !event.isMeta) {
        const content = event.message?.content;
        if (isToolResult(content)) return;
        const text = textOf(content).trim();
        if (!text || text.startsWith("<local-command") || text.startsWith("<command-name")) {
          return;
        }
        applyRanges(ranges, iso, (bucket) => {
          bucket.userMessages += 1;
          bucket.messages += 1;
          remember(bucket, sessionId, project, iso, true);
          consumeText(bucket, text);
        });
      }
      if (event.type === "assistant" && event.message?.usage) {
        const id = event.message.id || event.uuid || `${file}:${iso}`;
        const usage = normalizeUsage(event.message.usage);
        const delta = usageDelta(seenUsage, id, usage);
        const first = !seenUsage.get(id)?.counted;
        if (first) seenUsage.get(id).counted = true;
        applyRanges(ranges, iso, (bucket) => {
          if (first) {
            bucket.assistantMessages += 1;
            bucket.messages += 1;
            remember(bucket, sessionId, project, iso, true);
          }
          addTokens(bucket, delta);
        });
      }
    });
  }
  return files.length;
}

function normalizeUsage(usage) {
  return {
    input: number(usage.input_tokens),
    output: number(usage.output_tokens),
    cacheRead: number(usage.cache_read_input_tokens),
    cacheWrite: number(usage.cache_creation_input_tokens),
  };
}

function usageDelta(seen, id, usage) {
  const prev = seen.get(id);
  if (!prev) {
    seen.set(id, { ...usage, counted: false });
    return usage;
  }
  const delta = {
    input: Math.max(0, usage.input - prev.input),
    output: Math.max(0, usage.output - prev.output),
    cacheRead: Math.max(0, usage.cacheRead - prev.cacheRead),
    cacheWrite: Math.max(0, usage.cacheWrite - prev.cacheWrite),
  };
  prev.input = Math.max(prev.input, usage.input);
  prev.output = Math.max(prev.output, usage.output);
  prev.cacheRead = Math.max(prev.cacheRead, usage.cacheRead);
  prev.cacheWrite = Math.max(prev.cacheWrite, usage.cacheWrite);
  return delta;
}

function number(value) {
  return Number.isFinite(value) ? value : 0;
}
