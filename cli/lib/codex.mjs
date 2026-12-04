import os from "node:os";
import path from "node:path";

import { readJsonl, walk } from "./files.mjs";
import { addTokens, applyRanges, consumeText, projectName, remember } from "./words.mjs";

export function defaultCodexDir() {
  return path.join(os.homedir(), ".codex");
}

export async function scanCodex(root, ranges) {
  const files = await walk(
    root,
    (full) => full.endsWith(".jsonl") && full.includes(`${path.sep}sessions${path.sep}`),
  );
  const loose = files.length > 0 ? files : await walk(root, (full) => full.endsWith(".jsonl"));
  for (const file of loose) {
    let project = projectName(path.basename(path.dirname(file)));
    const sessionId = path.basename(file, ".jsonl");
    let sawLast = false;
    let fallbackTotal = null;
    await readJsonl(file, (event) => {
      const iso = event.timestamp;
      const payload = event.payload ?? {};
      if (event.type === "session_meta") {
        project = projectName(payload.cwd || payload.working_directory || project);
      }
      if (event.type === "event_msg" && payload.type === "user_message") {
        const text = String(payload.message ?? "");
        applyRanges(ranges, iso, (bucket) => {
          bucket.userMessages += 1;
          bucket.messages += 1;
          remember(bucket, sessionId, project, iso, true);
          consumeText(bucket, text);
        });
      }
      if (event.type === "event_msg" && payload.type === "agent_message") {
        applyRanges(ranges, iso, (bucket) => {
          bucket.assistantMessages += 1;
          bucket.messages += 1;
          remember(bucket, sessionId, project, iso, true);
        });
      }
      if (event.type === "event_msg" && payload.type === "token_count" && payload.info) {
        const last = payload.info.last_token_usage;
        const total = payload.info.total_token_usage;
        if (last) {
          sawLast = true;
          const usage = normalize(last);
          applyRanges(ranges, iso, (bucket) => addTokens(bucket, usage));
        } else if (total) {
          fallbackTotal = { iso, usage: normalize(total) };
        }
      }
    });
    if (!sawLast && fallbackTotal) {
      applyRanges(ranges, fallbackTotal.iso, (bucket) => addTokens(bucket, fallbackTotal.usage));
    }
  }
  return loose.length;
}

function normalize(usage) {
  return {
    input: number(usage.input_tokens),
    output: number(usage.output_tokens) + number(usage.reasoning_output_tokens),
    cacheRead: number(usage.cached_input_tokens),
    cacheWrite: 0,
  };
}

function number(value) {
  return Number.isFinite(value) ? value : 0;
}
