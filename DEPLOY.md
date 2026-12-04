# Vercel deploy

Framework preset: Next.js

Build command: `npm run build` (`next build`)

Install command: `npm install`

Output: Next.js default. Do not set a custom output directory or `output: "export"`.

Node.js version: 22.x

## Environment variables

None are required. With no env vars, a username lookup works and Connect with GitHub shows the setup notice.

Optional:

- `GITHUB_TOKEN` — higher GitHub API rate limits for the public lookup
- `AUTH_SECRET` — Auth.js secret; required before sign-in works
- `AUTH_GITHUB_ID` — GitHub OAuth app client ID
- `AUTH_GITHUB_SECRET` — GitHub OAuth app client secret
- `DATABASE_URL` — Postgres URL (Neon, Supabase, or Vercel Postgres). Required to save accounts on Vercel
- `NEXT_PUBLIC_SITE_URL` — public origin for share links and preview images. Falls back to `VERCEL_URL`
