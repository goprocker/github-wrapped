"use server";

import { revalidatePath } from "next/cache";

import { safeAuth } from "@/lib/auth";
import { issueCliToken, setAiVisibility } from "@/lib/db";

async function requireUser() {
  const session = await safeAuth();
  if (!session?.user?.githubId) {
    throw new Error("Sign in required.");
  }
  return session.user;
}

export async function rotateCliToken() {
  const user = await requireUser();
  await issueCliToken(user.githubId);
  revalidatePath("/dashboard");
}

export async function setToolVisibility(formData: FormData) {
  const user = await requireUser();
  const tool = String(formData.get("tool") ?? "");
  const isPublic = formData.get("isPublic") === "true";
  if (tool !== "claude-code" && tool !== "cursor" && tool !== "codex") return;
  await setAiVisibility(user.githubId, tool, isPublic);
  revalidatePath("/dashboard");
  revalidatePath(`/u/${user.login}`);
}
