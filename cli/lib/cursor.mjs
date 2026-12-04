import os from "node:os";
import path from "node:path";
import { readFile } from "node:fs/promises";

import { walk } from "./files.mjs";
import { applyRanges, consumeText, projectName, remember } from "./words.mjs";

export function defaultCursorDirs() {
  const home = os.homedir();
  return [
    path.join(home, ".config", "Cursor", "User"),
    path.join(home, "Library", "Application Support", "Cursor", "User"),
    process.env.APPDATA ? path.join(process.env.APPDATA, "Cursor", "User") : null,
  ].filter(Boolean);
}

export async function scanCursor(root, ranges) {
  const databases = await walk(root, (_full, name) => name === "state.vscdb");
  let opened = 0;
  for (const file of databases) {
    const project = await projectFor(file);
    try {
      const { DatabaseSync } = await import("node:sqlite");
      const db = new DatabaseSync(file, { readOnly: true });
      opened += 1;
      const generations = readKey(db, "aiService.generations");
      const composers = readKey(db, "composer.composerData");
      db.close();
      consumeGenerations(generations, project, ranges);
      consumeComposers(composers, project, ranges);
    } catch {
      // Cursor may have the database open, or this Node build may refuse it.
    }
  }
  return opened;
}

async function projectFor(databaseFile) {
  const workspace = path.join(path.dirname(databaseFile), "workspace.json");
  try {
    const json = JSON.parse(await readFile(workspace, "utf8"));
    return projectName(json.folder || json.workspace || "Cursor");
  } catch {
    return "Cursor";
  }
}

function readKey(db, key) {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((row) => row.name);
  for (const table of tables) {
    if (table !== "ItemTable" && table !== "cursorDiskKV") continue;
    try {
      const row = db.prepare(`SELECT value FROM ${table} WHERE key = ?`).get(key);
      if (!row) continue;
      const value = typeof row.value === "string" ? row.value : row.value?.toString?.("utf8");
      if (!value) continue;
      return JSON.parse(value);
    } catch {
      // Try the next table.
    }
  }
  return null;
}

function consumeGenerations(value, project, ranges) {
  const list = Array.isArray(value) ? value : [];
  for (const item of list) {
    const iso = item.unixMs ? new Date(item.unixMs).toISOString() : item.timestamp;
    const text = item.textDescription || item.text || "";
    if (!iso || !text) continue;
    applyRanges(ranges, iso, (bucket) => {
      bucket.userMessages += 1;
      bucket.messages += 1;
      remember(bucket, item.generationUUID || iso, project, iso, true);
      consumeText(bucket, text);
    });
  }
}

function consumeComposers(value, project, ranges) {
  const list = Array.isArray(value?.allComposers) ? value.allComposers : [];
  for (const composer of list) {
    const iso = composer.createdAt
      ? new Date(composer.createdAt).toISOString()
      : null;
    if (!iso || !composer.composerId) continue;
    applyRanges(ranges, iso, (bucket) => {
      remember(bucket, composer.composerId, project, iso, false);
      bucket.sessions.add(composer.composerId);
    });
  }
}
