"""The one design template for every edited piece: Shorts (9:16) and recaps / edited videos (16:9).

Locked 2 Dec 2026; cutaways and behind-host room rules updated 9 Dec 2026 (vault brand/editing.md, "Shared template").
Both pipelines read these values from here; never copy them into a script. Change a value here, in the vault section
and in its change log, in the same pull request.

  opening     the asterisk wallpaper plate (no text) held OPEN["hold"] s, then the pixel break (transitions/pixel.py open)
  transitions hard cuts within a speaker; the pixel break is the only transition (no red slash, no sweeps, no title cards)
  cutaways    Shorts and Recaps: full-size brand-charcoal grid animation (CUTAWAY = "charcoal"), hard cut in and hard
              cut straight back to the sharp speaker (snappy CUTAWAY_PACE: 1.5–3.0 s max, <0.5 s reveal; karaoke
              captions + asterisk stay on top in Shorts). T1 sigma=28 blur is retired (BLUR_SIGMA = 0).
  behind-host Recaps: 100% sharp live room behind matted hosts (BEHIND_BLUR_SIGMA = 0, BEHIND_ROOM_DIM = 1.0); dark-glass
              B-roll cards + drop shadow provide all separation (vault brand/editing.md, "Animations, recap")
  captions    chunks of at most CAP_MAX_WORDS words, white with the current word in RED (where a piece has captions)
  asterisk    top right (AST_9x16 / AST_16x9); the colour is set per format in AST_COLOR: red on Shorts, white on recaps
  music       MUSIC["track"] from 0 s at MUSIC["db"], a flat bed (no ducking), its own track offset per piece (music_offset)
  push-in     slow zoom on long single-speaker runs: PUSH_IN["rate"] per second, capped at PUSH_IN["max"] (recaps)
  loudness    LOUDNORM, true peak at or below TP_MAX on the encoded file
"""
import re

RED = (232, 59, 59)                       # brand red #E83B3B (tokens accent_red)
RED_HEX = "#E83B3B"

# Opening: transitions/pixel.py `open` with these values. Its direction is topright on 9:16 and right on 16:9.
OPEN = {"style": "wall", "hold": 0.2, "dur": 0.5, "seed": 261124, "mark": True}

CUTAWAY = "charcoal"                      # Full-size brand-charcoal grid animation, hard cut in/out (owner, 9 Dec 2026)
CUTAWAY_PACE = {"min_s": 1.5, "max_s": 3.0, "reveal_max_s": 0.5}  # snappy beats: instant payoff, hard cut back to speaker
BLUR_SIGMA = 0                            # retired T1 sigma=28 blur (9 Dec 2026); 0 = sharp speaker, no blur pass
BEHIND_BLUR_SIGMA = 0                     # Recap behind-host room blur: 0 = 100% sharp live room (owner, 9 Dec 2026)
BEHIND_ROOM_DIM = 1.0                     # Recap behind-host room brightness: 1.0 = no dim (owner, 9 Dec 2026)

CAP_MAX_WORDS = 3

AST_9x16 = {"cx": 820, "cy": 460, "size": 120}    # 1080x1920: centre x820 / y460, inside the Shorts graphics box
AST_16x9 = (1680, 96, 1824, 240)                   # 1920x1080: box x0, y0, x1, y1 (brand/placement.md); 1280x720: 96 px at 1120:64
AST_COLOR = {"9x16": "red", "16x9": "white"}       # which brand master each format uses (owner, 2 Dec 2026)

MUSIC = {"track": "music/on-the-flip_the-grey-room-density-and-time.mp3", "db": -40, "start_ms": 0,
         "fade_in": 0.4, "fade_out": 3.3}

PUSH_IN = {"rate": 0.0035, "max": 1.10}

LOUDNORM = "I=-14:TP=-1.5:LRA=11"
TP_MAX = -1.5


def asterisk_file(fmt, ext="svg"):
    """File name of the brand master for a format ("9x16" / "16x9"), e.g. asterisk-white.svg."""
    return f"asterisk-{AST_COLOR[fmt]}.{ext}"


def music_offset(slug, track_len, n_pieces=8, longest=60.0):
    """Start point (s) in the music track for piece `slug` (Shorts "01-...".."08-..."): the pieces of an episode spread
    evenly over the track, each with room for a `longest`-second piece before the end, so neighbouring pieces never
    open on the same bars. A slug without a leading number counts as 1 (offset 0)."""
    m = re.match(r"(\d+)", slug)
    n = int(m.group(1)) if m else 1
    span = max(track_len - longest, 0.0)
    return int(((n - 1) % n_pieces) * span / (n_pieces - 1) * 10) / 10   # floor to 0.1 s: never past the end
