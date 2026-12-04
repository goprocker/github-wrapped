import { NextResponse } from "next/server";

import { uploadSchema } from "@/lib/ai-payload";
import { authenticateCliToken, dbConfigured, saveAiUpload } from "@/lib/db";
import { siteUrl } from "@/lib/env";

export async function POST(request: Request) {
  if (!dbConfigured()) {
    return NextResponse.json(
      { error: "database_not_configured" },
      { status: 503 },
    );
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ")
    ? header.slice(7).trim()
    : "";
  if (!token) {
    return NextResponse.json({ error: "missing_token" }, { status: 401 });
  }
  const text = await request.text();
  if (text.length > 100_000) {
    return NextResponse.json({ error: "too_large" }, { status: 413 });
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const parsed = uploadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
  }
  try {
    const user = await authenticateCliToken(token);
    if (!user) {
      return NextResponse.json({ error: "invalid_token" }, { status: 401 });
    }
    await saveAiUpload(user.githubId, parsed.data);
    return NextResponse.json({
      ok: true,
      login: user.login,
      url: `${siteUrl()}/u/${user.login}`,
      tools: parsed.data.tools.map((tool) => tool.tool),
    });
  } catch {
    return NextResponse.json({ error: "database_unavailable" }, { status: 503 });
  }
}
