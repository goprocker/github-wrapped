import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

const exec = promisify(execFile);

test("cli dry-run counts claude, cursor, and codex without keeping prompts", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "gh-wrapped-"));
  const claudeRoot = path.join(root, "claude", "projects", "app");
  const sub = path.join(claudeRoot, "session", "subagents");
  const codexRoot = path.join(root, "codex", "sessions", "2026", "12", "03");
  const cursorRoot = path.join(root, "cursor", "workspaceStorage", "abc");
  await mkdir(sub, { recursive: true });
  await mkdir(codexRoot, { recursive: true });
  await mkdir(cursorRoot, { recursive: true });

  const claudeLines = [
    JSON.stringify({
      type: "user",
      timestamp: "2026-11-02T23:05:00.000Z",
      sessionId: "s1",
      cwd: "/Users/me/code/wrapped",
      message: { role: "user", content: "bro can you fix the parser please" },
    }),
    JSON.stringify({
      type: "assistant",
      timestamp: "2026-11-02T23:05:02.000Z",
      sessionId: "s1",
      message: {
        id: "msg_1",
        usage: {
          input_tokens: 100,
          output_tokens: 20,
          cache_read_input_tokens: 5,
          cache_creation_input_tokens: 0,
        },
        content: [{ type: "text", text: "Done." }],
      },
    }),
    JSON.stringify({
      type: "assistant",
      timestamp: "2026-11-02T23:05:02.100Z",
      sessionId: "s1",
      message: {
        id: "msg_1",
        usage: {
          input_tokens: 100,
          output_tokens: 20,
          cache_read_input_tokens: 5,
          cache_creation_input_tokens: 0,
        },
        content: [{ type: "tool_use", name: "Edit" }],
      },
    }),
    JSON.stringify({
      type: "user",
      timestamp: "2026-11-02T23:05:03.000Z",
      sessionId: "s1",
      message: {
        role: "user",
        content: [{ type: "tool_result", content: "secret prompt bro" }],
      },
    }),
  ];
  await writeFile(path.join(claudeRoot, "s1.jsonl"), `${claudeLines.join("\n")}\n`);
  await writeFile(
    path.join(sub, "agent-1.jsonl"),
    `${JSON.stringify({
      type: "user",
      timestamp: "2026-11-02T23:06:00.000Z",
      sessionId: "sub",
      message: { role: "user", content: "bro this is an internal prompt" },
    })}\n${JSON.stringify({
      type: "assistant",
      timestamp: "2026-11-02T23:06:01.000Z",
      sessionId: "sub",
      message: {
        id: "msg_sub",
        usage: { input_tokens: 3, output_tokens: 4, cache_read_input_tokens: 0, cache_creation_input_tokens: 1 },
        content: [{ type: "text", text: "ok" }],
      },
    })}\n`,
  );

  await writeFile(
    path.join(codexRoot, "rollout.jsonl"),
    [
      JSON.stringify({
        type: "session_meta",
        timestamp: "2026-06-01T10:00:00.000Z",
        payload: { cwd: "/Users/me/code/codex-app" },
      }),
      JSON.stringify({
        type: "event_msg",
        timestamp: "2026-06-01T10:01:00.000Z",
        payload: { type: "user_message", message: "thanks bro" },
      }),
      JSON.stringify({
        type: "event_msg",
        timestamp: "2026-06-01T10:01:02.000Z",
        payload: { type: "agent_message", message: "On it." },
      }),
      JSON.stringify({
        type: "event_msg",
        timestamp: "2026-06-01T10:01:03.000Z",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: { input_tokens: 50, output_tokens: 10, cached_input_tokens: 0 },
            last_token_usage: { input_tokens: 20, output_tokens: 4, cached_input_tokens: 2 },
          },
        },
      }),
      JSON.stringify({
        type: "event_msg",
        timestamp: "2026-06-01T10:02:00.000Z",
        payload: {
          type: "token_count",
          info: {
            total_token_usage: { input_tokens: 80, output_tokens: 16, cached_input_tokens: 2 },
            last_token_usage: { input_tokens: 30, output_tokens: 6, cached_input_tokens: 0 },
          },
        },
      }),
    ].join("\n"),
  );

  await writeFile(
    path.join(cursorRoot, "workspace.json"),
    JSON.stringify({ folder: "file:///Users/me/code/cursor-app" }),
  );
  const db = new DatabaseSync(path.join(cursorRoot, "state.vscdb"));
  db.exec("CREATE TABLE ItemTable (key TEXT UNIQUE, value TEXT)");
  db.prepare("INSERT INTO ItemTable (key, value) VALUES (?, ?)").run(
    "aiService.generations",
    JSON.stringify([
      {
        unixMs: Date.parse("2026-04-04T08:15:00.000Z"),
        generationUUID: "g1",
        textDescription: "bro please look at this bug",
      },
    ]),
  );
  db.close();

  const { stdout, stderr } = await exec(
    process.execPath,
    [
      "cli/bin.mjs",
      "--dry-run",
      "--claude-dir",
      path.join(root, "claude"),
      "--cursor-dir",
      path.join(root, "cursor"),
      "--codex-dir",
      path.join(root, "codex"),
    ],
    { cwd: process.cwd() },
  );
  assert.match(stderr, /Counts only/);
  assert.doesNotMatch(stdout, /secret prompt/);
  assert.doesNotMatch(stdout, /look at this bug/);
  const payload = JSON.parse(stdout);
  const claude = payload.tools.find((tool) => tool.tool === "claude-code");
  assert.equal(claude.year.funWords.bro, 1);
  assert.equal(claude.year.userMessages, 1);
  assert.equal(claude.year.tokens.input, 103);
  assert.equal(claude.year.topProjects[0].name, "wrapped");
  const codex = payload.tools.find((tool) => tool.tool === "codex");
  assert.equal(codex.year.funWords.bro, 1);
  assert.equal(codex.year.tokens.input, 50);
  assert.equal(codex.year.tokens.output, 10);
  assert.equal(codex.year.topProjects[0].name, "codex-app");
  const cursorTool = payload.tools.find((tool) => tool.tool === "cursor");
  assert.equal(cursorTool.year.funWords.bro, 1);
  assert.equal(cursorTool.year.funWords.bug, 1);
  assert.equal(cursorTool.year.topProjects[0].name, "cursor-app");
});
