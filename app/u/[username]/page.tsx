import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ErrorState } from "@/components/error-state";
import { Loader } from "@/components/loader";
import { StoryPlayer } from "@/components/story-player";
import { safeAuth } from "@/lib/auth";
import { siteUrl } from "@/lib/env";
import { loadStory } from "@/lib/wrapped";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const login = username.toLowerCase();
  const title = `@${login}'s GitHub Wrapped`;
  const description = `A story-style recap of ${login}'s year on GitHub.`;
  const image = `/api/card/${login}?size=og`;
  return {
    metadataBase: new URL(siteUrl()),
    title,
    description,
    openGraph: { title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default function UserPage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ range?: string }>;
}) {
  return (
    <Suspense fallback={<Loader />}>
      <UserStory params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function UserStory({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ range?: string }>;
}) {
  await connection();
  const { username } = await params;
  const query = await searchParams;
  const rangeKey = query.range === "30d" ? "30d" : "year";
  if (username !== username.toLowerCase()) {
    redirect(`/u/${username.toLowerCase()}${rangeKey === "30d" ? "?range=30d" : ""}`);
  }
  const session = await safeAuth();
  const today = new Date().toISOString().slice(0, 10);
  const result = await loadStory({
    username,
    rangeKey,
    today,
    viewer: session?.user?.githubId
      ? { githubId: session.user.githubId, login: session.user.login }
      : null,
  });
  if (!result.ok) {
    return <ErrorState kind={result.error} login={result.login ?? username} />;
  }
  return <StoryPlayer data={result.story} />;
}
