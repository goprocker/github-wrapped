import { createReadStream } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";

export async function walk(dir, predicate, depth = 0) {
  if (depth > 6) return [];
  let entries = [];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const found = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...(await walk(full, predicate, depth + 1)));
    } else if (predicate(full, entry.name)) {
      found.push(full);
    }
  }
  return found;
}

export async function readJsonl(file, onRecord) {
  let info;
  try {
    info = await stat(file);
  } catch {
    return;
  }
  if (info.size > 80_000_000) return;
  const lines = createInterface({
    input: createReadStream(file, "utf8"),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    if (!line.trim()) continue;
    try {
      onRecord(JSON.parse(line));
    } catch {
      // Skip a corrupt line and keep the rest of the session.
    }
  }
}

export function textOf(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((block) => {
      if (typeof block === "string") return block;
      if (block?.type === "text" || block?.type === "input_text" || block?.type === "output_text") {
        return block.text ?? "";
      }
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

export function isToolResult(content) {
  return (
    Array.isArray(content) &&
    content.length > 0 &&
    content.every((block) => block?.type === "tool_result")
  );
}
