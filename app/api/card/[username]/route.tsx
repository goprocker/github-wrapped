import { ImageResponse } from "next/og";
import { connection } from "next/server";

import { FallbackImage, StoryImage } from "@/lib/og-card";
import { loadStory } from "@/lib/wrapped";

export async function GET(
  request: Request,
  context: { params: Promise<{ username: string }> },
) {
  await connection();
  const { username } = await context.params;
  const url = new URL(request.url);
  const rangeKey = url.searchParams.get("range") === "30d" ? "30d" : "year";
  const storySize = url.searchParams.get("size") === "story";
  const download = url.searchParams.get("download") === "1";
  const width = storySize ? 1080 : 1200;
  const height = storySize ? 1920 : 630;
  const today = new Date().toISOString().slice(0, 10);
  const login = username.toLowerCase();

  let element = (
    <FallbackImage
      username={login}
      width={width}
      height={height}
      message="Could not build this card."
    />
  );
  try {
    const result = await loadStory({
      username: login,
      rangeKey,
      today,
      viewer: null,
    });
    if (result.ok) {
      element = <StoryImage story={result.story} width={width} height={height} />;
    } else {
      element = (
        <FallbackImage
          username={login}
          width={width}
          height={height}
          message={
            result.error === "not_found"
              ? "No GitHub user by that name."
              : "GitHub didn't return a story."
          }
        />
      );
    }
  } catch {
    // The fallback card is already set.
  }

  const image = new ImageResponse(element, { width, height });
  if (!download) return image;
  return new Response(await image.arrayBuffer(), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="github-wrapped-${login}.png"`,
      "Cache-Control": "public, max-age=300",
    },
  });
}
