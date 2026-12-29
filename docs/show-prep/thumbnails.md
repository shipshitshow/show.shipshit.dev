# Thumbnails and Shorts covers

Edited episodes use the green set below (29 Dec 2026). Livestreams and Shorts
covers use the template Vincent set on 12–15 Nov 2026. The first episode made with it
was 261111 "Video Editing Is DEAD": video Pq1ZjMIQ3rg (v11b), livestream 1bAWYklLcVo
(v8a) and its five Shorts. Vincent called them "really good". This replaces the
26 Oct "no host faces" rule. The audience doesn't know the hosts yet, so the
subject carries recognition and the hosts carry the podcast feel.

## Edited episodes: the green set (1280x720)

Approved by Vincent on 29 Dec 2026. The full rule is in the
[vault](https://github.com/shipshitshow/vault/blob/master/brand/applications.md#thumbnails-and-social).

- **Room:** both hosts together in one podcast room with a plain deep-green wall,
  a low oak shelf, a plant and a round warm lamp. Microphones low on the table,
  no headsets, natural colour.
- **Hosts:** Vincent far left in cream, Mitchell far right in light grey. The
  expressions change with the topic.
- **Title:** two to four words in heavy condensed white capitals, one word per
  line, directly on the wall between them. No board, box, shadow or gradient.
- **Asterisk:** white, top-right corner, behind Mitchell with his hair in front.
  150x150 at x1120/y20, larger than usual because part of it is covered.
- **References:** a real livestream or podcast frame of each host for the
  expression, plus the likeness sheets, then a new high-resolution image. The
  title and the asterisk are added by script afterwards.
- **Approved image and title layout script:** `_assets/references/podcast-set/` in the brand folder, never
  in git.

## Livestream thumbnails (1280x720)

The November layout. It no longer applies to edited episodes.

- **Layout** (the "Silicon Carne" reference):
  - Vincent left, Mitchell right, both very large at the far edges and cropped by
    the frame.
  - Same head size and same eye level: lower Vincent rather than raise Mitchell.
  - No empty dark band above the heads.
- **Hosts:** natural, relaxed and confident. They look at the viewer, or toward
  the subject when the episode calls for it. Never a coy tilted smirk on Vincent.
- **Middle:** a smaller greyscale scene of the subject person (Harcourt-style
  light) doing one readable topic action. Keep it to the subject plus one prop,
  with the prop facing the subject. Metaphors that don't read are out (an arm
  wrestle was rejected).
- **Background:** dark and gritty, with a large vivid topic graphic behind the
  subject so the colour separates it from the dark.
- **Livestream:** red rim light on the hosts and the red *, never a red flood.
- **No text.**

## Shorts covers (1080x1920)

- **Hosts:** one host big in front, looking at the viewer, with an expression that
  fits the take. Afraid for danger or a hack, attentive when an authority speaks,
  supportive when someone is treated unfairly, a confident grin for wins. Never
  depict anyone being hurt.
- **Behind:** the other host or the subject in greyscale, plus a simple topic
  graphic.
- **Asterisk:** always red, 120x120 at x880/y345, as on the 261111 covers.
- **Approved reference:** the 261111 "v3 exciting" set.

## Production

- **Generation:** generate the whole image in one Codex imagen pass, with up to
  five reference images.
  - Never paste a face onto an earlier render.
  - Never chain edits. An edit of an edit visibly loses quality. Start every
    change from the cleanest one-pass render.
  - Downscale once, uniformly.
- **Likeness references:** every thumbnail takes the host faces from the rested
  3x3 character sheets: `vincent-character-sheet-3x3.png` for Vincent and
  `mitchell-character-sheet-3x3.png` for Mitchell (owner, 1 December 2026).
  They are kept outside git, in the brand folder's `_assets/character-sheets/`
  and on the shipshitshow brand's references shelf in Genfeed. Video frames are
  allowed only as expression references for the green set.
- **Logos and people:** real logos and profile pictures only, from the app CDN
  (Library › Assets, `cdn.shipshit.dev/shipshitshow/resources/`). Never generate
  a logo.
- **The *:** stamped once by script from the vault SVG master. Livestream
  thumbnails use 96x96 at x1120/y64; the green set uses 150x150 at
  x1120/y20, behind Mitchell.
- **Export:** JPG at quality 95 or higher, under 2 MB.
- **Script checks** (never load renders into context):
  - Likeness with YuNet+SFace against the sheet plus held-out frames: own 0.40
    or higher, other 0.25 or lower.
  - Face-size gap of 5% or less.
  - OCR finds no text, or only the approved title on the green set.
  - The * zone stays readable.
- **Review page:** native aspect ratio, verified headless at 1440 and 390 px. Show
  only what's live and the new options, never old rounds.

## Storage

- **Masters:** the clean unstamped one-pass render of each final goes to
  `s3://cdn.shipshit.dev/shipshitshow/masters/{videos|livestreams|shorts}/<id>/`
  on the day it ships. Only validated finals go there, never candidates. Codex
  keeps raw outputs in `~/.codex/generated_images/` on whichever Mac ran it.
- **Finals:** kept in the Studio episode folder
  (`~/content/brands/shipshitshow/projects/<date>_<id>/out/video/thumbnails/`).
- **Desktop:** `~/Desktop/thumbnails` is no longer used. It was emptied on
  15 Nov 2026.
