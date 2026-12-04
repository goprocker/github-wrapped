import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

test("database stores tokens and aggregate stats", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "gh-wrapped-db-"));
  process.env.GH_WRAPPED_DATA_DIR = dir;
  process.env.AUTH_SECRET = "test-secret-test-secret-test-secret";
  process.env.DATABASE_URL = "";
  const db = await import("@/lib/db.ts");
  const crypto = await import("@/lib/crypto.ts");
  assert.equal(crypto.decrypt(crypto.encrypt("ghw_secret")), "ghw_secret");

  await db.upsertUser({
    githubId: "1",
    login: "octocat",
    name: "Octo",
    email: null,
    avatarUrl: null,
    accessToken: "gh_token",
  });
  assert.equal(await db.getAccessToken("1"), "gh_token");
  const cli = await db.issueCliToken("1");
  const authed = await db.authenticateCliToken(cli);
  assert.equal(authed?.login, "octocat");
  const period = {
    from: "2026-01-01",
    to: "2026-12-03",
    sessions: 2,
    messages: 4,
    userMessages: 2,
    assistantMessages: 2,
    tokens: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 },
    topProjects: [{ name: "app", sessions: 2, messages: 4 }],
    hourCounts: Array.from({ length: 24 }, () => 0),
    weekdayCounts: Array.from({ length: 7 }, () => 0),
    topWords: [{ word: "fix", count: 2 }],
    funWords: {
      bro: 4,
      please: 0,
      thanks: 0,
      fix: 2,
      help: 0,
      bug: 0,
      sorry: 0,
      lol: 0,
      wip: 0,
      pls: 0,
      dude: 0,
      asap: 0,
    },
  };
  await db.saveAiUpload("1", {
    generatedAt: "2026-12-03T00:00:00.000Z",
    tools: [{ tool: "claude-code", year: period, days30: period }],
  });
  const stats = await db.listAiStats("1");
  assert.equal(stats[0]?.year.funWords.bro, 4);
  assert.equal(stats[0]?.isPublic, true);
  await db.setAiVisibility("1", "claude-code", false);
  const hidden = await db.listAiStats("1");
  assert.equal(hidden[0]?.isPublic, false);
  await db.saveSnapshot("1", "year", {
    total: 10,
    privateIncluded: 2,
    longestStreak: 3,
    persona: "Night Owl",
    topLanguage: "TypeScript",
    pullsOpened: 1,
    pullsMerged: 1,
    aiSessions: 2,
    bro: 4,
  });
  const snapshots = await db.listSnapshots("1");
  assert.equal(snapshots[0]?.total, 10);
  assert.equal(snapshots[0]?.privateIncluded, 2);
});
