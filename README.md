# GitHub Wrapped

A story-style recap of a year on GitHub. Type a username. No account and no install required.

The public lookup uses GitHub's contribution calendar, repositories, and search API. If you connect GitHub, the same story can include private contribution totals and stats uploaded from the coding tools on your own machine.

## What you can do without any credentials

- Open the landing page, enter a GitHub username, and play the story.
- Choose this year or the last 30 days.
- Share `/u/<username>`, download a story-sized PNG, or open an X share intent.
- Each profile has a dynamic preview image at `/api/card/<username>?size=og`.

Sign-in, saved wraps, and the AI-tool upload need the environment variables below. Until those are set, the connect button explains what is missing and the username lookup keeps working.

## Local setup

```bash
npm install
cp .env.example .env.local
npm run dev
```

The dev server listens on [http://127.0.0.1:43123](http://127.0.0.1:43123).

```bash
npm test
npm run build
```

## Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `GITHUB_TOKEN` | No | Personal access token. Raises the public API limit from 60 core requests/hour and 10 search requests/minute. The lookup still runs without it. |
| `AUTH_SECRET` | For sign-in | Auth.js session secret. `openssl rand -base64 32` |
| `AUTH_GITHUB_ID` | For sign-in | GitHub OAuth app client ID |
| `AUTH_GITHUB_SECRET` | For sign-in | GitHub OAuth app client secret |
| `DATABASE_URL` | For saved accounts in production | Postgres URL (Neon, Supabase, or Vercel Postgres) |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Public origin used in share links and the dashboard CLI command |

Local development without `DATABASE_URL` uses an embedded Postgres database in `.data/pglite`. That directory is gitignored. Vercel does not keep that disk, so production account features need `DATABASE_URL`.

## Create the GitHub OAuth app

1. Sign in to GitHub and open **Settings → Developer settings → OAuth Apps**.
2. Click **New OAuth App**.
3. Set **Application name** to `GitHub Wrapped` (or anything you like).
4. Set **Homepage URL** to your site origin, for example `http://127.0.0.1:43123` locally or `https://your-domain.example` in production.
5. Set **Authorization callback URL** to `{origin}/api/auth/callback/github`.
   - Local: `http://127.0.0.1:43123/api/auth/callback/github`
   - Production: `https://your-domain.example/api/auth/callback/github`
6. Click **Register application**.
7. Copy the **Client ID** into `AUTH_GITHUB_ID`.
8. Click **Generate a new client secret**, then copy it into `AUTH_GITHUB_SECRET`. Do not commit the secret.
9. Generate `AUTH_SECRET` and put it in `.env.local` (and in the host's environment for production).
10. Restart the server. **Connect with GitHub** on the landing page should send you to GitHub and back to `/dashboard`.

The app requests `read:user`, `user:email`, and `repo`. The `repo` scope is what lets GitHub include private contribution totals. The access token is encrypted with `AUTH_SECRET` and stored in the database. It is not sent to the browser.

## Database

Any Postgres URL works:

- [Neon](https://neon.tech): create a project, copy the pooled connection string into `DATABASE_URL`.
- [Supabase](https://supabase.com): Project Settings → Database → connection string (URI).
- Vercel Postgres / Neon via the Vercel marketplace: connect the store, then the `DATABASE_URL` is injected for you.

The app creates its tables on first use (`users`, `cli_tokens`, `ai_stats`, `wrapped_snapshots`). You do not need to run a migration command.

## AI coding stats

Claude Code, Cursor, and Codex keep transcripts on the machine that ran them. This site cannot see those files. The `gh-wrapped` CLI reads them locally, keeps only counts, prints a preview, and uploads after you confirm.

It looks at:

- Claude Code: `~/.claude/projects/**/*.jsonl` (sessions, tokens, and the words in your prompts)
- Cursor: `state.vscdb` under the Cursor user directory (`aiService.generations` and composer sessions)
- Codex: `~/.codex/sessions/**/*.jsonl` (user messages and per-turn token deltas)

Word counts drop long pastes after the first 1,500 characters, and the upload schema rejects any free-form prompt field.

From a checkout of this repo:

```bash
node cli/bin.mjs --dry-run --claude-dir ~/.claude
node cli/bin.mjs --token YOUR_TOKEN --url http://127.0.0.1:43123
```

The dashboard shows the same command with your token. Create or rotate the token there after you sign in. The package name is `gh-wrapped`. After it is published, the same command is:

```bash
npx gh-wrapped --token YOUR_TOKEN --url https://your-domain.example
```

`--yes` skips the confirmation. `--dry-run` prints the JSON and uploads nothing. Nothing is uploaded unless you confirm or pass `--yes`.

Uploaded stats are public on `/u/<username>` until you hide a tool on the dashboard. The story then adds a slide for sessions, messages, tokens, top project, and how many times you said "bro".

## Deploy on Vercel

1. Push the repository and import it as a Vercel project. Framework preset: Next.js.
2. Add the environment variables from the table above. `DATABASE_URL` and the three `AUTH_*` values are required for sign-in. `GITHUB_TOKEN` is optional but worth setting so shared traffic does not hit the anonymous rate limit.
3. In the GitHub OAuth app, add the production callback URL `https://<your-domain>/api/auth/callback/github`.
4. Set `NEXT_PUBLIC_SITE_URL` to that same origin.
5. Deploy. Username lookup works even if you skip the OAuth and database variables. Connect, saved wraps, and CLI upload start working once those variables are present.

## Rate limits

Without `GITHUB_TOKEN`, GitHub allows about 60 core REST requests per hour and 10 search requests per minute, per IP. One story uses a handful of those. Results are cached for about an hour (less when a response is partial). A rate limit shows a retry screen instead of a broken story. Calendar, language, and pull-request slides still render if only search is limited.

## Stack

Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui. Auth.js for GitHub sign-in. Postgres when `DATABASE_URL` is set, embedded Postgres locally otherwise.
