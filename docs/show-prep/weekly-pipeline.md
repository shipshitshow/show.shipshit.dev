# Weekly pipeline: from topic to published

One page for each week's episode, from choosing the topic to your OK on the
private uploads. Each step names the rule it follows instead of restating it.
When a rule changes, change it at its source, not here.

| Rule | Source |
|---|---|
| Episode opening, one title one promise, stance check, Shorts angles, the debatable question | [editorial-format.md](editorial-format.md) |
| First sentence, segment shape, re-hooks, verdict close | `skills/prep` and `skills/hooks` (`opening-and-hooks.md`, `segment-playbook.md`) |
| What the hosts do on air | `skills/prep/references/on-air-checklist.md`, attached to the `$cues` run sheet |
| Which takes become Shorts (hot takes, never features) | [product marketing context](../../.agents/memory/product-marketing-context.md) |
| Edit rules for recaps and Shorts (single source) | [vault brand/editing.md](https://github.com/shipshitshow/vault/blob/master/brand/editing.md) |
| Edit build values and script names (caption sizes, loudness, cover stamp) | [edit-style.md](edit-style.md) |
| Asterisk asset, colour, size and position for every format | [vault brand/placement.md](https://github.com/shipshitshow/vault/blob/master/brand/placement.md) |
| Thumbnail art and covers (template set 11 to 15 Nov 2026) | [thumbnails.md](thumbnails.md), with `skills/thumbnails` and the channel profile in `shipshitshow/skills` |
| Titles: one line on the home feed (locked 6 Nov 2026) | channel profile in `shipshitshow/skills` (`$metadata`) |
| Editing workspace layout | [editing/README.md](../../editing/README.md) |
| Asterisk stamp on thumbnails | `bun run thumbnail:stamp` (reads the placement table) |
| Shorts render | `editing/scripts/shorts/` (see edit-style.md for what it covers) |
| Colour correction | `editing/scripts/grade/` (automatic, measured per recording; own README) |
| Upload safety | `scripts/youtube-upload.ts` (private by default) |

**Vincent signs off at five points:** the topic board, the edited episode's transcript and
plan, one sample Short, the thumbnails, and the private uploads before they go
public. Nothing else waits on him.

## 1. Before recording (by the day before)

1. Pick one founder question with a business outcome
   ([growth checklist](growth-checklist.md)). Write the title's promise in one
   sentence; the show has at most three segments plus a close.
2. Build the source board and talking points with `$prep` and `$hooks`: the first
   sentence options, the segments, a story and a re-hook for each. Then save the draft:
   `bun run show:prep save --store local --file <draft.json> --if-revision new`
   ([local-show-preparation.md](../local-show-preparation.md)).
3. Name 3–5 Shorts angles inside the segments, each with a claim, evidence,
   the opposing read and a payoff (Jan test: 20–35 s cap, tool name in first 2 s). Carry their cues into `$cues`.
4. Before recording, Vincent and Mitchell each write a one-line verdict per
   segment, attach firsthand proof (screen, bill, leads, or failure), and lock
   the **End-Screen Bridge + Next-Week Tease** (which existing video to point to
   at close + next week's named tool and job). The board marks the segments
   where they differ. Nobody writes a view for a host.
5. Episode thumbnail: white asterisk (`video`), per placement.md.
   - **Gate:** Vincent approves the board.

## 2. Record day (pre-recorded offline; Members-Only live at 500 subs)

1. Check cameras, audio and screen-share **before** hitting record — zero tech
   checks on camera. Record offline (no public livestream on `@ShipShitShow`;
   raw livestreams return as Members-Only once the channel hits 500 subs / 3,000
   watch hours).
2. **Shoot the Cold Open last:** Once the episode wraps and you know the best
   result and sharpest line, record 2–3 punchy takes of the 20–30 s intro
   straight to lens and splice the best one at `0:00`.
3. **End-Screen Bridge:** Close every recording with a 10 s verbal bridge to a
   specific existing video (clickable end screen + pinned comment) and name next
   week's tool + job.
4. Put the recording at
   `~/content/brands/shipshitshow/projects/<YYYY-MM-DD>_<YYMMDD>/raw/` and create the projects:
   `python3 editing/scripts/workspace.py init <YYMMDD>/video`, plus
   one `init <YYMMDD>/shorts/<NN-slug>` per Short (this also creates
   `episode.json`).
5. Fill `episode.json` with the episode metadata.
6. Transcribe it to `raw/transcript.txt` and fix ASR names (Genfeed, Grok,
   Claude, PHP, Cloudflare).
7. Correct the colour once per recording:
   `/usr/local/bin/python3 editing/scripts/grade/grade.py run <YYMMDD>`.
   It measures the recording's own footage (no fixed look), writes a
   corrected copy beside the recording in `raw/` and prints each host's skin
   reading before and after. The edited-episode and Shorts builders use that copy
   automatically. Look at one two-shot and one screen-share frame before
   cutting.

## 3. Edited episode (16:9)

One edited long-form video per episode, about one topic. There is no separate
recap (Vincent, 29 Dec 2026). The `$recap` skill keeps its name and makes this video.

1. Write the edit plan with `$recap`: chapters, source ranges, the opening line,
   what gets cut, and the claims to protect.
   - **Gate:** Vincent approves the plan and transcript before rendering.
2. Render following the [vault edit rules](https://github.com/shipshitshow/vault/blob/master/brand/editing.md)
   (hosts first, hard cuts, no title cards, the opening and ending rules, the
   chapter gates). Build values are in [edit-style.md](edit-style.md).
3. Re-transcribe the render, check that the chapters match the final cut, and
   watch it once all the way through.
4. Put the result in `video/final/` (video, captions, chapters, title,
   description).

## 4. Shorts (9:16)

1. Plan with `$clips`. Match each angle from step 1.3 to its actual source
   range. Every Short has one take that lands in the first 2 s and ends on a
   clean payoff. The take decides, within 45 to 90 s
   (vault `brand/editing.md`, Vincent, 14 Nov 2026), and the shortest cut that keeps the take wins. Run the
   first-line test on each range: a first line that starts with "and", "but",
   "because" or "that's why" gets a later line pulled forward or another range.
   Plan each cover with its cut (the subject of the take, colour varied across
   the batch).
2. Render one sample with `editing/scripts/shorts/` (build values in
   [edit-style.md](edit-style.md), layout in the vault edit rules).
   - **Gate:** Vincent OKs the sample, then cut the batch.
3. Re-transcribe every clip and check the joins by ear. When a claim belongs
   to a guest (numbers, timelines), add `HOLD.txt` until they confirm it.
4. Each `final/` keeps only `video.mp4`, `title.txt` and `description.txt`
   (plus `HOLD.txt`). Move old renders to the Trash, never `rm`.

## 5. Thumbnails and covers

1. Generate the art with `$thumbnails`. An edited episode uses the
   [green set](thumbnails.md): leave the wall between the hosts empty, then add the
   title and the white asterisk by script. Livestreams and Shorts covers carry no
   text and keep the asterisk's corner empty. Don't draw the asterisk in the art.
2. For livestreams and Shorts covers, stamp the asterisk from the real SVG master at the placement-table spot:
   `bun run thumbnail:stamp --in <art.png> --out <thumb.png> --kind live|video [--format landscape|shorts]`.
   Use `live` (red) for an actual livestream. The stamp script can't place
   the mark behind a host, so don't use it on a green set thumbnail. Shorts covers (`--format shorts`) always get the red mark at
   x880/y345 (the Short video mark is centred at x820/y460).
3. Review them in Library > Thumbnails (`/library/thumbnails`), checking them at
   real size.
   - **Gate:** Vincent approves.

## 6. Metadata and private upload

1. Write the title, description and chapters with `$metadata`
   (`bun run youtube:metadata`). Use first-person show voice. The title fits one
   line on the home feed: 40 characters or fewer, 45 at most, take first.
   Spell-check it before upload.
2. Run `bun run youtube:upload --file <video> --meta <meta.json> --channel
   main|clips --dry-run`, then run the same command without `--dry-run`.
   Uploads go up private. Flagship edited episodes and the best 3 Shorts/week
   go to `main`; high-volume/experimental/raw stream Shorts go to a separate
   clips channel so `@ShipShitShow` stays clean (Vincent, 17 Dec 2026).
3. Record each video ID in `episode.json` (`youtube.video`,
   `youtube.shorts.<slug>`).
4. Link each Short to the full episode: put the episode link in its
   description once the episode is live, and set the episode as its Related
   video in YouTube Studio.
   - **Gate:** Vincent checks the private uploads in YouTube Studio and makes
     them public himself, or says which to schedule. Never pass
     `--confirm-public` without his word for that exact upload.

## 7. After publishing

1. Add the transcript with `bun run transcripts:import --write` (files are
   keyed on the video id and `index.json` carries the title), and add the
   livestream talking points if they're missing.
2. Prepare LinkedIn copy with `$linkedin`. For X, follow the [native recap handoff](edit-style.md#native-x-recap-handoff)
   and `$x`. Vincent schedules the captioned video on @shipshitdev. Record his
   confirmation and skip Genfeed for that recap.
3. After 7 days, compare views against the inventory median
   ([growth checklist](growth-checklist.md)).
4. Run `$coach` on the episode's transcript for each host's one-page scorecard.
   It stays in the episode folder (`<media root>/projects/<YYYY-MM-DD>_<YYMMDD>/coach.md`), not in git.
5. **Annual channel hygiene (December):** Propose unlisting public long-form
   uploads under 50 views and older than 28 days (plus duplicate raw lives).
   Never delete; wait for Vincent's explicit go-ahead on the list.

## Open (6 Nov 2026)

- **Edited-video watermark over screen shares:** proposed in placement.md, not
  confirmed.
