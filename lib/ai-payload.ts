import { z } from "zod";

const word = z.object({
  word: z.string().regex(/^[a-z]{2,20}$/),
  count: z.number().int().positive().max(10_000_000),
});

const project = z.object({
  name: z.string().min(1).max(48).regex(/^[\w .+-]+$/),
  sessions: z.number().int().nonnegative().max(1_000_000),
  messages: z.number().int().nonnegative().max(10_000_000),
});

const count = z.number().int().nonnegative().max(5_000_000_000);

export const periodStatsSchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    sessions: count,
    messages: count,
    userMessages: count,
    assistantMessages: count,
    tokens: z
      .object({
        input: count,
        output: count,
        cacheRead: count,
        cacheWrite: count,
      })
      .strict(),
    topProjects: z.array(project).max(5),
    hourCounts: z.array(count).length(24),
    weekdayCounts: z.array(count).length(7),
    topWords: z.array(word).max(8),
    funWords: z
      .object({
        bro: count,
        please: count,
        thanks: count,
        fix: count,
        help: count,
        bug: count,
        sorry: count,
        lol: count,
        wip: count,
        pls: count,
        dude: count,
        asap: count,
      })
      .strict(),
  })
  .strict();

export const uploadSchema = z
  .object({
    generatedAt: z.string().min(10).max(40),
    tools: z
      .array(
        z
          .object({
            tool: z.enum(["claude-code", "cursor", "codex"]),
            year: periodStatsSchema,
            days30: periodStatsSchema,
          })
          .strict(),
      )
      .min(1)
      .max(3),
  })
  .strict();

export type UploadPayload = z.infer<typeof uploadSchema>;
export type PeriodStats = z.infer<typeof periodStatsSchema>;

export const TOOL_LABELS: Record<UploadPayload["tools"][number]["tool"], string> = {
  "claude-code": "Claude Code",
  cursor: "Cursor",
  codex: "Codex",
};
