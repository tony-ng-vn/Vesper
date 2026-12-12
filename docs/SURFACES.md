# Tabletop and room images

The card face and brazier originally shared a 1536 × 1024 image. A player can now see their hand without waiting for the charcoal bowl. The bowl loads only when its background is used. The two files together weigh 424,892 bytes. The card alone weighs 220,882 bytes.

| Material | Original bytes | Current bytes | What changed |
| --- | ---: | ---: | --- |
| Ivory atlas | 494,790 | 424,892 | Split at native resolution, 672 × 1024 card and 816 × 768 brazier |
| Table and compass | 365,912 | 333,430 | Kept the full 1586 × 992 frame |
| Twenty table props | 495,804 | 412,916 | Quality chosen by piece, original opacity channels retained |
| Twenty-one room views | 474,618 | 464,496 | Omitted duplicate standard sRGB profiles, kept VP8 bytes |
| Total | 1,831,124 | 1,635,734 | 195,390 fewer bytes if all 44 files are used |

The wood frame plus a card costs 554,312 bytes, down 35.6% from 860,702. On an ash round the same pair plus the brazier costs 758,322 bytes. These are file sizes, independent of HTTP headers and the browser cache.

## Source and rights

All imagery derives from the project's own 2.4 release. See [Studio](STUDIO.md) for the original attributions. The tabletop, ivory stock and brazier are flattened decorative artwork originally generated for Vesper. The twenty objects come from the original Blender models in `studio/tablepieces.blend` and `studio/tableprops.py`. The room album comes from the live game via `studio/rooms.js`. No third-party photograph, texture or font was added. Existing credits and licenses continue to apply. The text, rank, suit, score and game states remain live.

## Reproduction

The hashes in `studio/surfaces.json` identify the pristine inputs and every output. The rebuild uses the unmodified public/materials folder in commit a63314a. The source card atlas also remains in studio/ivory-original.webp outside the web root. The script refuses another generation of lossy recompression and writes only to a new directory. Use Python 3.12 with NumPy 2.3.5, Pillow 13.0.0 with libwebp 1.6.0 and FFmpeg 7.1.5 with the Debian 13 libwebp 1.5.0 encoder. Other codec builds may produce different hashes. The game runs from the included WebPs without these tools.

```sh
python3 studio/prepare_surfaces.py --verify public/materials
python3 studio/prepare_surfaces.py --source /path/to/pristine/public/materials --output /tmp/vesper-surfaces
```

The card crops the original at (48, 0), the brazier at (720, 128). Both keep their native pixel density. The CSS card uses `39.158788% 43% / 104.125% 104%`. The bowl uses `100% 50% / 100.9375% auto`. For a crop width W and visible source span V, the CSS size is 100 × W / V percent. Position is 100 × (visible origin − crop origin) / (W − V) percent. Keeping extra margin around the bowl avoids a Chromium filtering discontinuity seen with a 736-pixel-tall trial.

## What was measured

We compared the decoded release to the originals at native resolution. Luma uses BT.601 weights after compositing on RGB (9, 36, 29). Statistics exclude pixels with source alpha below 8. Structural similarity uses a 7 × 7 local mean and population variance with the standard 8-bit constants. Texture measurements use luma minus a Gaussian blur with sigma 1 pixel. These figures measure similarity. A viewer may still perceive differences.

* The table's overall structural similarity measured 0.9864. The compass measured 0.9920, marquetry 0.9876 and coins 0.9947. Fine texture energy in the felt patch changed by 1.55%.
* The card measured 0.9896 and the bowl 0.9981. The card's flat paper region gained 9% fine texture energy at native resolution. The original imprint and grain remain visible. Near-opaque source samples at 252 now use 253. Other opacity values are unchanged.
* Isolated Chromium rendering of the CSS backgrounds at five sizes, including a phone at 3× density and a 3840 × 2160 viewport, gave a minimum of 0.9928 on cards and 0.9991 on bowls. These were image-composition tests on a software browser. They do not measure frame rate or native-device GPU rendering.
* No piece fell below RGB PSNR 41.5 dB, structural similarity 0.9886 or fine texture correlation 0.9908. Their opacity values matched exactly.
* All 21 album images decoded to identical sRGB canvas pixels in Chromium 156. Other colour-managed displays were not tested.
* A repeated 128 × 128 grain patch was smaller but made identical texture recur every 128 or 256 pixels. Native-resolution grain avoids that artifact. Lossless WebP copies of the two display surfaces exceeded three times the source bytes. AVIF trials did not meet the chosen combination of detail, opacity and compatibility.
