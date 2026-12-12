# How the Vesper films work

Every lesson has three beats. Introduce the position, show a legal action and explain its consequence. Keep the number of players visible at all times. Reserve the gold focal point for the prize or for a change in the game. Use the player's text to state the result without relying on color.

## Shared design

| Component | Source | Responsibility |
|---|---|---|
| Table and card materials | `public/lessons/art/table.webp` and `studio/film-art/faces.png` | Generated blank surfaces with no game text. The atlas contains three cards and a ribbon. |
| Game information | `server/games.js`, `public/plan.js` | Official names, rules, rooms and seating. |
| Animation data | `studio/scenes.js`, `studio/sequence.js` | Three example positions, legends, moves, comparisons and mobile framing. |
| Narration | `studio/lessons.txt`, `studio/timings.json`, `studio/track.js` | Spoken script, timing and digest per lesson. Visual changes reuse the original audio stream. |
| Rendering | `studio/timeline.js`, `studio/paint.js`, `studio/films.js` | Typography, card dealing, reward links, tile paths, flags, captions and H.264/AAC encoding. |
| Playback | `public/lessons/player.js`, `player.css` | One accessible dialog for tables, the journal, active matches and the gallery. The host supplies a game, mute preference and optional running clock. |
| Library | `studio/chapters.js`, `posters.js`, `gallery.html`, `gallery.js` | Lightweight previews, search, deep links and a shared timeline. |

The 1516 × 930 video carries the entire lesson, so a standalone MP4 includes its title, example and captions. Browser controls remain live outside the frame. Portrait phones display the center animation with native text above and below. Short landscape screens put text on the right. All modes use media time, including after a seek. Chapter boundaries round forward to the first displayed frame. On a metadata failure the full self-captioned movie remains visible.

Source Serif 4 and Inter are bundled locally under the SIL Open Font License. Phosphor Icons supply the controls and the small crown under the MIT license. License files sit in `public/lessons/art`. The films use the system DejaVu Sans font for board marks and special symbols. Voice synthesis details are in [STUDIO.md](STUDIO.md).

## How time is stored

The source clock runs at 12 ticks per second. The 38 moving lessons retain every frame. The 23 board lessons hold each image until its next distinct cue. The final tick is explicit, and disabling B-frame reordering on these sparse streams keeps the last duration exact. New scenes use the full timeline unless every shot is a board and the lesson has at most 32 distinct cue changes.

Across the 61 films, 10,945 encoded H.264 samples cover 17,280 original ticks. The original release occupied 58,801,537 bytes. The current files use 44,087,172 bytes. The existing AAC narration is copied when the script digest matches. Render from the source art to avoid transcoding the old video.

Run `npm run films` to decode every clip, verify cue timing and check that MP4 metadata precedes the media data. For a visual-only release, set `REFERENCE_LESSONS` to the directory containing the previous MP4s. This adds comparisons of AAC format, timestamps, packet durations, flags and SHA-256 hashes. Leave that variable unset for newly recorded narration.

With a local server running, `node tests/film-holds.js` checks mobile seeks at the opening, middle and end of the first held image, just after the cut and back into the hold. It checks pixels and captions independently.

## Authoring another game

1. Register the game and room, then add one line in `studio/lessons.txt` with its ID and the three narration segments separated by vertical bars.
2. Add an entry to `studio/scenes.js`. A card lesson interleaves the setup headline, setup pieces, example pieces, example headline, outcome pieces and outcome headline. For instance, `T6:SPENT G+3:YOU R4:SPENT` defines the final three ranks and captions. A board lesson has a setup headline, a tile position, an example headline and an outcome headline. Cell numbers start at zero and run across each row. Use the optional final positions for captures and swaps.
3. Reuse a recipe in `studio/sequence.js` for a special mechanic. A new renderer belongs in `studio/paint.js` only when an existing diagram cannot express the move. Keep the visible action inside the 458-pixel-high central band starting at y 178. Leave room for the caption and mobile crop.
4. For changed words, generate the matching WAV and timing first using [the narration steps](STUDIO.md). To re-render existing artwork, use the release's embedded audio. From the project root with development dependencies installed and ffmpeg on PATH, run the commands below. Replace crown with the relevant ID or omit it to regenerate the full set.

```sh
FORCE=1 node studio/films.js crown
node studio/chapters.js
node studio/posters.js
node studio/gallery.js
npm run film-proof
npm run films
```

Start the game and run `npm run library`, `npm run film-layouts` and `npm run invitations`. Set `PORT` for an alternate server and `SHOTS` for screenshots. The first check serves a standalone directory, too. `node studio/portable.js PATH.html` packages the whole gallery in one HTML file. For web hosting, use the normal directory build to stream only the selected film.

## Reviewing changes

Open `/lessons/index.html#crown` and inspect the outcome at 17 seconds. Compare it with [the reviewed player](films/crown.png). Repeat with a board, a long name, a single-player puzzle and a co-op game. Confirm title wrapping, visual clarity of the last move, contrast, button targets, timeline and the turn clock. The [design review](../design-qa.md) documents the desktop and mobile baselines.
