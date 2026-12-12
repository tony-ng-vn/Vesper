# Rule films · visual review

**Source visual truth**  
The inline Crown & Ash reference attached to the latest demo request in this chat, identified by `chat://user/demo-reference/Crown-and-Ash-0m17s`. This is a description of the attachment location. No original image file was mounted in the project. The comparison uses the visible reference and its measured positions, without a pixel-difference score.

**Browser evidence**  
The [final Crown & Ash screenshot](docs/films/crown.png) is a Chromium capture of the working library player. Both the source and capture measure 1896 × 1312 pixels. The viewport is 1896 × 1312 CSS pixels at device scale factor 1. The source is treated as 1×. Both show the outcome playing at 0:17 of 0:24, with the pause icon visible, sound on, menu closed and no turn timer. The test seeks the real MP4 and slows playback briefly for the screenshot.

![Final player](docs/films/crown.png)

## Findings

No unresolved P0, P1 or P2 issues were found in the reviewed states.

| Full view or region | Reference | Final player |
|---|---|---|
| Top pill | Centered at x 948, y 90, about 530 × 68 | x 683, y 56, 531 × 68, with separate close button |
| Glass panel | x 190, y 180, 1516 × 930 | x 190, y 180, 1516 × 930 |
| Three ranks | Centers at x 623, 948, 1273 at y 567 | Same centers, left and right cards 218 × 289 with the gold card 228 × 302 |
| Explanation | Uppercase summary, line around y 923 and two lines of prose | Summary at y 862, divider at y 923, same line break after “low” |
| Transport | x 241, y 1166, about 1414 × 97 | x 241, y 1166, 1415 × 97 |

The full view preserves the separation between the name, illustration, outcome, narration and controls. Focused inspection of the suit colors, rank shadows, connector ends, caption edges and slider found minor P3 differences. The generated card tooling is finer, the crown silhouette differs and the defocused peripheral cards are blank. The elapsed fraction is calculated from the actual media time. This places the thumb a little farther along the track than the reference artwork.

## Comparison history

1. **P1, original film and player.** The old cream 960 × 540 video and native controls used a different hierarchy. Rebuilt the shared film master and designed the controls around the user's reference. The [first rendered study](docs/films/type-study.png) shows the new panel at 17 seconds.
2. **P2, typography and board content.** The first study used a bold face for captions and ranks. Unique font registrations restored regular serif numerals and the two-line caption. Corrected a captured tile that kept its old suit prefix and changed the stone diagrams to show black and white pieces explicitly. See the [player study](docs/films/player-study.png) and [Gomoku](docs/films/five.png).
3. **P2, layout and focus.** The first [landscape study](docs/films/landscape-study.png) squeezed the caption to roughly 11 pixels. The initial keyboard focus also drew an extra border around a control. Small landscape screens now place the text beside the example and the dialog receives initial focus. Keyboard navigation retains its own visible focus ring. Adjusted stage padding and badge tracking to match the measured positions above. See [844 × 390](docs/films/landscape.png), [390 × 844](docs/films/phone.png) and the full-size capture.
4. **P2, longest compact badge.** The 320 × 568 sweep detected overflow for Constellation's title and co-op count in all three chapters. Reserved extra space on the left at very small widths. The rerun found zero layout violations across 61 games, three chapters and 13 viewport sizes. See [Constellation](docs/films/constellation.png) and the [layout test](tests/film-layouts.js).

## Interaction checks

The browser opened each film and sought all 183 chapters against the corresponding narration. Checks also covered direct links, search, play, pause, mute, unmute, scrubbing, arrow keys, transcript, replay, Escape, close and reopening another film. No console errors or page exceptions were recorded during the final library and layout runs. A deployed two-browser check covered the table, [film during play](docs/films/mobile-video.jpg), invite, decline, link, acceptance and a private round. The [library](docs/films/library.png) uses a frame from each film as its preview.

## Playable house and table

The [comparison album](docs/House.html) pairs earlier gameplay with 2.4, including desktop and phone hands. The [table critique](docs/TABLE.md) explains the shift in attention to the current prize, winning rank and available cards. Inspect the [desktop hand](docs/crown.jpg) and [390-pixel hand](docs/phone.jpg) at normal size. The common table keeps interactive content live over cloth and wood. The full [layout and stability results](docs/STATUS.md) include nine seat and opening-turn viewports per game, 11 sizes for the seven-card hand and a loss and restoration of WebGL.

The gallery includes 3840 × 2160 WebGL captures of the gardens, the glass hall, Clock Court and the Mint. The [measured buffer sizes](docs/checks/release/ultra.json) come from the game itself. The dawn glare and character silhouettes are stylized. Highlights can be harsh and quick turns on the software renderer still show stalls. Dense boards on narrow landscape phones can require precise tapping.

## 2.4 · Turning the camera into a seat

The moving room and tabletop previously had different centers of attention. At a physical chair the new view lowers the camera to the seat and keeps the prize between the two players. The rank row stays at the thumb edge. The scored outcome appears in that same field before the next card is due. A single view control restores the overhead framing.

One early graphics-reset test exposed a confusing return from a hand. The chair angle left the player looking away from the table. Standing now faces the tabletop again. The regression asserts both the Crown & Ash prompt and the Exploring state. The [seat inspection](docs/checks/release/seat-camera.json) covers the loss, restoration, result and review. The [catalogue repeat](docs/checks/release/replay.json) recorded 532 personal decisions in 61 games on a 390 × 844 viewport.

## Remaining coverage

Checks used headless Chromium and viewport emulation. Physical phones and Safari remain untested. Cloud Chrome blocks direct file navigation. The single-file edition was served in isolation and tested with no dependent requests. The directory edition was also tested on its own static server.

final result: passed
