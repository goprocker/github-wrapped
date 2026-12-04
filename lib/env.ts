export function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function githubToken(): string | null {
  return readEnv("GITHUB_TOKEN") ?? null;
}

export function authSecret(): string | undefined {
  return (
    readEnv("AUTH_SECRET") ??
    (process.env.NODE_ENV === "production"
      ? undefined
      : "dev-only-github-wrapped-secret")
  );
}

export function oauthConfigured(): boolean {
  return Boolean(
    readEnv("AUTH_GITHUB_ID") &&
      readEnv("AUTH_GITHUB_SECRET") &&
      authSecret() &&
      databaseRequested(),
  );
}

export function databaseRequested(): boolean {
  if (readEnv("DATABASE_URL")) return true;
  if (readEnv("VERCEL")) return false;
  return true;
}

export function siteUrl(): string {
  const explicit = readEnv("NEXT_PUBLIC_SITE_URL");
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel =
    readEnv("VERCEL_PROJECT_PRODUCTION_URL") ?? readEnv("VERCEL_URL");
  if (vercel) return `https://${vercel.replace(/^https?:\/\//, "")}`;
  return "http://127.0.0.1:43123";
}
