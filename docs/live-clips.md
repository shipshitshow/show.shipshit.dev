# Live clips

Press CLIP after something good on stream. The service cuts the moment out of the last
five minutes, writes the X post and loads both in OBS. Nothing is public until a host
presses POST.

| Key | What it does |
|---|---|
| CLIP | Saves the last five minutes. AI picks the start and end, cuts the clip and drafts the post. |
| REPLAY | Switches to `10 Replay` (the clip next to the post). Press again to go back to the previous scene. |
| POST | Publishes the clip on X through Genfeed, then sends the link to the live chat. |
| SKIP | Drops the clip. |

POST is refused until the clip has been on air or played in the dock. If X does not
return the link within a minute, the clip is marked "Check X" and cannot be posted
again, so a slow answer never becomes a double post.

The **Live clips** dock in OBS has the same buttons, plays the clip privately and lets
you edit the text before posting.

## Run it

Start it on the machine that runs OBS, before the show:

```bash
bun run --cwd apps/app live:clip
```

It connects to OBS by itself and reconnects if OBS restarts. Clipping turns on when the
OBS stream starts and off when it ends. If only the Multiple output targets are
streaming, OBS may not report a stream: turn clipping on in the dock. OBS cannot change
profile while clipping is on.

Rehearse the cut without pressing CLIP:

```bash
bun run --cwd apps/app live:clip --replay <recording.mp4>
```

Each clip is kept in `projects/<YYYYMMDD>/live-clips/<HHMMSS>/` in the brand content
folder.

## Set up

**OBS**

1. Tools → WebSocket Server Settings: enable the server, with a password.
2. Settings → Output → Replay Buffer: on, 300 seconds, for each profile.
3. A scene named exactly `10 Replay`, with a Media Source named `Replay Clip` and a
   Browser source for `http://127.0.0.1:4477/card?t=<token>`.
4. Docks → Custom Browser Docks: `http://127.0.0.1:4477/dock?t=<token>`.

**Stream Deck:** four Website actions with "GET request in background" on, to
`http://127.0.0.1:4477/key/clip?t=<token>` and the same for `replay`, `post` and `skip`.
The service only answers on its own machine, so the Stream Deck must be driven by the
machine that runs OBS.

**Accounts:** the first run writes `~/.config/shipshitshow/live-clip.json` with the port
and a random token. Add one entry per OBS scene collection:

```json
{
  "shows": {
    "Ship Shit Show": {
      "organization": "<Genfeed organization>",
      "brandId": "<Genfeed brand>",
      "credentialId": "<that brand's X account>",
      "handle": "@shipshitdev",
      "chatSession": "<Social Stream session ID>"
    }
  }
}
```

`chatSession` is optional; without it no link goes to the chat. It also needs "Enable
remote API control of extension" on in Social Stream. `contentRoot` sends a show's clips
to another brand folder.

The Genfeed key comes from `GENFEED_API_KEY`, or from the macOS Keychain under the
service name `shipshitshow-genfeed`.

The token, the session ID and the key are secrets: keep them out of Git, screenshots and
the stream.

Transcription and cutting run locally and need `ffmpeg`, whisper.cpp and Python with
Pillow. Override their locations with `FFMPEG_PATH`, `WHISPER_MODEL_PATH` and
`PYTHON_PATH`, and the picking model with `LIVE_CLIP_MODEL`.

## Before the first live use

- [ ] OBS Stats shows no missed or skipped frames on `10 Replay` with a clip playing.
- [ ] The clip's sound reaches the stream. Hosts do not hear it in their headphones
      unless `Replay Clip` is set to "Monitor and Output".
- [ ] One full run in a private stream: CLIP, REPLAY, POST, link in the chat.
