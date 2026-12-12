# Tabletop artwork at different pixel densities

All ten compact images come from Vesper's existing WebP files in `public/materials/` at `fbef80a`. The art credits and rights are the same as for those sources. The originals remain in place. No new art or live controls are baked into the files.

## Choosing a file

The table and the review use CSS custom properties to request only the selected background. Single-density screens use the compact versions. A phone up to 480 CSS pixels wide can also use those backgrounds at double density. The Over / Under dealer, expression digits and narrow strip chips retain the full source. Phone checks showed a sampling offset when shrinking the closely cropped number faces. Other controls, type, suits, prizes and scores keep their live dimensions.

An image source set serves the same diadem in the entry and the game. In the narrow layout up to 940 pixels tall its visible width fits a 156 CSS pixel slot, so a 312 pixel source works at double density. Portrait and nearly square windows 1,920 CSS pixels tall or taller request the full diadem. The other entry props use density descriptors. Browsers can reuse a larger cached copy after a window resize. The original WebP files remain the default for browsers without source sets.

| Source | Full bytes | Compact bytes | Compact grid |
|---|---:|---:|---:|
| Ivory card | 220,882 | 59,542 | 336 × 512 |
| Embers | 204,010 | 156,200 | 816 × 768 |
| Diadem | 81,830 | 37,512 | 312 × 240 |
| Sovereign | 35,890 | 19,332 | 300 × 300 |
| Lit sovereign | 37,690 | 18,786 | 300 × 300 |
| Cinder | 32,800 | 16,444 | 300 × 300 |
| Lit cinder | 26,118 | 11,974 | 300 × 300 |
| Balance | 113,370 | 35,708 | 420 × 337 |
| Stakes | 63,398 | 28,196 | 312 × 240 |
| Timekeeper | 130,992 | 42,438 | 360 × 372 |

The compact assets add 426,132 bytes to the static distribution. Selecting the seven compact Crown & Ash files reduces their combined body size by 319,430 bytes. The unchanged rail and cloth are excluded from that subtraction. A user who visits every table on different densities can cache both versions.

## Observed transfer and detail

The cold Chromium 156.0.8078.79 run used software rendering and the local server at `fbef80a`, then the same tree with this change. The route entered Crown & Ash, played seven legal rounds and opened the first recorded decision. Each selected piece transferred once. All numbers below are measured bytes. Art includes the unchanged rail and cloth when requested.

| Viewport and device density | Art body, before → after | Art with response headers, before → after | Net change including scripts and CSS |
|---|---:|---:|---:|
| 390 × 844 at 1× and 2× | 972,650 → 653,220 | 975,097 → 655,664 | −318,815 |
| 1,280 × 800 at 1× | 1,089,122 → 769,692 | 1,091,876 → 772,443 | −318,815 |
| 390 × 844 at 3× | 972,650 → 972,650 | 975,097 → 975,097 | +618 |
| 1,366 × 768 at 2× | 1,089,122 → 1,089,122 | 1,091,876 → 1,091,876 | +618 |

The four changed CSS and JavaScript responses grew from 78,294 to 78,912 bytes, including headers. The device-density examples emulate the CSS viewport, touch support and pixel ratio. This measures artwork selection and decoding in Chromium. It does not benchmark physical phones, CDN cache policy or WebGL scene rendering.

The first screen tests compared 44 pairs at 1× and 24 pairs at 2×. All 704 individual visible crops passed the local checks. A further 15 matched review pairs covered crowns, ash and tied ranks. An uncontrolled review can differ in the position of the card when the outcome or the number of coaching lines changes. The visual test feeds the same seat record to both views for that reason.

## Build and verify

The checked-in files are ready for ordinary local and static builds. Regeneration uses a C compiler, libwebp 1.5.0 and FFmpeg 7.1.5 with libwebp. Run these commands in the project root with a fresh output directory. Set `WEBP_LIB=-lwebp` for a build with the usual development library link. The supplied default links Debian's runtime library directly.

```sh
sh studio/plates.sh --check
sh studio/plates.sh rebuilt-plates
(cd rebuilt-plates && sha256sum -c ../studio/plates.sha256)
```

The generator averages four pixels at a time, weighting their colours by alpha. For the ivory card, it encodes that level at quality 94. For the diadem, stakes, balance and clock it rounds each RGB channel to the nearest multiple of seven before lossless WebP encoding. This retains the chroma grid on tiny stones and engravings. The coins and flames keep their original grid to avoid moving clipped highlights by a fraction of a pixel. FFmpeg passes their YUV and alpha planes to libwebp at quality 85. No image conversion runs on the game server.

## Repeat the measurements

Run the original and candidate servers on separate local ports with disposable stores. The commands below use 3430 for the reference and 3431 for the candidate. Playwright uses one software Chromium browser at a time. Set `CHROME` to the executable if needed. The region analysis uses Python, Pillow, NumPy and the same `tests/sightline.py` checks as the scene comparisons.

```sh
export SIZES=320x568,390x844,1366x768,1920x1080
export GAMES=entry,crown,ash,spent,river,small,scale,bells,bid,weights,formula
PORT=3430 SHOTS=captures/full node tests/plate-fit.js
PORT=3431 SHOTS=captures/compact node tests/plate-fit.js
python3 tests/plate-fit.py captures/full captures/compact

export SIZES=320x568x2,390x844x2,430x932x2,480x940x2
export GAMES=entry,crown,ash,river,small,scale
PORT=3430 SHOTS=captures/full2 node tests/plate-fit.js
PORT=3431 SHOTS=captures/compact2 node tests/plate-fit.js
python3 tests/plate-fit.py captures/full2 captures/compact2

export SIZES=390x844x2,390x844,1280x800,320x568,480x940x2
export GAMES=review,reviewAsh,reviewDraw
PORT=3430 SHOTS=captures/records-full node tests/plate-fit.js
PORT=3431 SHOTS=captures/records-compact node tests/plate-fit.js
python3 tests/plate-fit.py captures/records-full captures/records-compact

export SIZES=390x844,1280x800,390x844x2,390x844x3,1366x768x2
PORT=3430 SHOTS=captures/wire-full node tests/plate-wire.js
PLATE_CHECK=1 PORT=3431 SHOTS=captures/wire-compact node tests/plate-wire.js
```

The visual test supplies identical seat projections from the rules engine, keeps the clock still, waits for decoding and captures PNGs at device resolution. Every visible piece must keep its original device-pixel bounds. Each region independently passes the critical colour, illumination, edge and local detail limits. The wire test uses ordinary requests, clicks through seven legal rounds and opens the player's review. Its JSON distinguishes HTTP response body bytes from Chromium's received bytes including response headers. Network totals cover table artwork and the four changed modules, excluding unrelated startup files and socket traffic. CDN headers and caches can change those figures.
