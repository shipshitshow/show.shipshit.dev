# Ship Sh*t Show — Monorepo Architecture

last_verified: 2026-10-15

## Layout

Turborepo monorepo with Bun workspaces.

### Apps
- `apps/app` (@shipshitshow/app) — Public site and producer dashboard. Next.js 16, port 3001. Deployed to show.shipshit.dev via Vercel. `/` is public. `/artifacts` is the public artifacts library: assets made to show during a livestream (timeline, tweet slideshow), data in `apps/app/src/lib/artifacts/`. `/sign-in` is the canonical Clerk entry on show.shipshit.dev; `/login` redirects there. The producer app has five rail apps, each with its sidebar: Content (`/content`: one masonry grid of livestreams, videos and Shorts from both channels with Type/Channel/Sort dropdowns, Videos by default; an episode's pages `/content/livestreams/[slug]/talking-points|resources|posts|transcript` are nested in the left sidebar, no tab bar; Posts holds the `announcement_tweet`, X posts and the folded distribution checklist; views and likes from the daily `video-stats` Redis key refreshed by the `/api/cron/video-stats` Vercel Cron at 05:00 UTC, which needs `CRON_SECRET` in Vercel Production (set 2026-11-07); Vercel sends it as `Authorization: Bearer`, and the route returns 503 while it is unset), Analytics (`/analytics`, `/analytics/episodes` with thumbnails and per-column outlier scores, `/analytics/socials`; filters are dropdowns, never tab bars; every filter and sort in the app is a `FilterSelect` dropdown), Library (`/library/thumbnails|titles|covers|transcripts|artifacts|assets`; Labs merged in; Assets is one masonry grid with a category dropdown, read on production from the Redis key `thumbnail-resources` with files at `cdn.shipshit.dev/shipshitshow/resources/<sha256>.<ext>`, pushed from the Studio lab with `bun run thumbnail-resources:push`), Prep (`/prep/next` the next show with its topics and prep links, `/prep/sources`, `/prep/backlog`) and Audience (`/audience/comments`, `/audience/leads`). The content agent (right sidebar, `/api/agent`, OpenRouter with OPENROUTER_API_KEY, model CONTENT_AGENT_MODEL, default anthropic/claude-sonnet-5.5) only drafts. Old routes are deleted outright, never redirected (Vincent, 2026-11-06). Public-library reads and producer authorization are separate concerns; producer capability enforcement is tracked in GitHub #54.
- `apps/web` (@shipshitshow/web) — Retired marketing stub. Next.js 16, port 3000. Not the public host.
- `apps/desktop` (@shipshitshow/desktop) — Local show management. Electron + Vite + React 19. Local-only, no deployment.

### Packages
- `packages/types` (@shipshitshow/types) — Shared TypeScript types. Zero runtime deps. No build step.
- `packages/ui` (@shipshitshow/ui) — Shared React components (Button, Select, Textarea) + Tailwind v4 theme tokens + cn() utility.

### Skills
- `skills/` (root) — Show-specific runtime skills: talking points, YouTube metadata/chapters, clip extraction, intro hooks, LinkedIn pipeline, and editing (recap, dialogue, library, overlays; synced from `shipshitshow/skills`).
- `.agents/skills/` — Dev workflow skills. Symlinked from `.claude/skills` and `.codex/skills`.

### Editing workspace
- `editing/` — Tesseract media workspace (formerly standalone `~/www/tesseract`, merged 2026-10-15 so all show data lives in this repo). Git tracks only `editing/README.md`, `editing/AGENTS.md` and `editing/scripts/workspace.py`; editing uses the synced `skills/library`, `recap`, `dialogue`, `overlays` and `thumbnails` (the old `tesseract-*` skills were renamed upstream); a root `.gitignore` allowlist ignores everything else (raws, renders, `.tsrct`, transcripts, manifests, host photos, concept boards). The repo is public: never force-add from `editing/`.
- Layout (2026-11-10): media lives in the brand content tree `~/content/brands/shipshitshow` (override `SHIPSHITSHOW_CONTENT_ROOT`; labs in `~/content/_labs/shipshitshow`). `projects/<YYYY-MM-DD>_<YYMMDD>/` per episode with `episode.json` (date key → `apps/app/data/livestream/<YYYY-MM-DD>`, YouTube IDs, transcripts), the recording once in `raw/`, `out/video/` for the long-form edit and `out/shorts/<NN-slug>/` per short, each a standard project. `scripts/workspace.py init|audit|promote` enforces it and runs from any checkout.
- Media is outside the repo, so every checkout and worktree can reach it. Thumbnail masters, sources and shorts covers (`outputs/`) have not moved yet. The old `~/www/tesseract` path was removed; historical work files still reference it and are records only.

### Data
- `apps/app/data/livestream/` — Topic seed markdown per date (repo files, read-only in production).
- `apps/app/data/transcripts/` — YouTube video transcripts (VTT + cleaned text), keyed on the video id, never the title: `<id>.<lang>.vtt`, `shorts/<id>.<lang>.vtt`, `clean/<date>-<type>-<id>.txt`, plus `index.json` (id → date, type, title, language, `translated` flag). `scripts/import-transcripts.ts` saves the original-language (`-orig`) captions only; YouTube's machine-translated track is never a fallback. Clean files hold decoded text (no `&gt;` entities); raw VTT keeps its escapes. The inventory `type` is `livestream`, `premiere`, `short` or `video` (`scripts/lib/inventory-type.ts`).
- Producer-edited data (prod topics and overrides, drawings, distribution, LinkedIn metrics, X posts, leads) lives in the Upstash Redis attached to the Vercel project (`KV_REST_API_URL`/`KV_REST_API_TOKEN`, Free plan; quota exhaustion makes writes return 503). Keys are `sss:{VERCEL_ENV}:v1:*`; backend selection is `lib/producer-storage.ts`, helpers `lib/redis-storage.ts`. Read order: repo seed, then Redis overlay. Topic overlay: per-date hash `topic-overlay-fields:{date}` with `topic:{slug}` and `override:{slug}` fields, each written with HSET + SADD to `topic-overlay-dates` in one MULTI/EXEC; the legacy whole-date string `topic-overlay:{date}` is still read (hash fields win) but never written. In dev, writes go to files unless `PRODUCER_STORAGE=redis`. `bun run storage:export --namespace production` is the read-only export; rollback is a code revert (data stays in Redis, the public site falls back to the repo seeds). No Blob store is attached to the project; Blob is used only by the show-prep draft CLI.
- OAuth tokens and `yt-cache:*` stay on `@vercel/kv` unchanged.

### Accounts
- Two YouTube accounts behind one login (`apps/app/src/lib/accounts.ts`): `show` (channels `main` and `clips`) and `vincent` (@vincentshipsit). `getChannelConfigs()` and the other token helpers default to `show`; only code that passes `'vincent'` gets the personal channel, so never merge the two lists.
- The personal account has its own pages (`/vincent/analytics|uploads|comments`), API routes (`/api/vincent/*`), cron (`/api/cron/vincent-reach`) and reach snapshot (`vincent:video-reach`). Every one of its routes calls `requireVincent()` and every page `requireVincentPage()`; `producer-route-coverage.test.ts` enforces it. Access needs a user in both `PRODUCER_CLERK_USER_IDS` and `VINCENT_CLERK_USER_IDS`; unset means nobody.
- The OAuth callback stores a token only when Google's channel ID matches the channel being connected. Upload with `--channel vincent`, or `"channelLabel": "vincent"` in an upload plan.

### Key env vars
- `DATA_DIR` — Override for livestream data directory (fallback: `process.cwd()/data/livestream`)
- `TOKEN_FILE_PATH` — Override for YouTube token file path
- Analytics is currently served by `apps/app/src/app/api/report/route.ts` with YouTube/social adapters. The old external analytics/pipeline localhost configuration does not describe the inspected app source.
- Historical social ingestion and dedicated partner persistence remain pending design/implementation; do not provision infrastructure from old notes.
