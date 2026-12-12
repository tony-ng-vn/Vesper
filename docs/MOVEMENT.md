# Comparing movement at the same camera angles

Use an isolated local game process and fresh save. Run these commands from its checkout. You need Playwright Core, Chromium, Python 3 with NumPy and Pillow. Put the tested server port in `PORT` and use a new output directory.

~~~sh
python3 tests/test_sightline.py
export SHOTS=captures/salon-check
PORT=3141 WIDTH=672 DPR=1.5 SWEEP=1 node tests/sightline.js pressure software
python3 tests/sightline.py --native --critical --sweep --minimum 1008 567 "$SHOTS"/{pressure,software}
node tests/sightline-report.mjs "$SHOTS"/review.html salon "$SHOTS"/{software,pressure}
~~~

The report uses the JSON results even when the grader returns a nonzero status.
Use `STEP=pan5` to inspect another angle. For the Grand Arena, use `LOCATIONS=arena` on capture, `--room arena` when grading and `arena` in the report. The other fixed cameras are listed in the capture source. Use a separate output directory for each renderer or resolution. The pressure fixture forces the hardware code path and advances the test camera by 64 ms intervals on SwiftShader. The software fixture exercises actual software detection. Neither samples physical GPU speed.

## What can fail

- Test the measurement first. An isolated six-pixel edge, a colour flash with almost unchanged brightness, a dim frame, blur and a one-pixel shift must each be detected. A stale driver hook, a wrong camera, missing data, a partially transparent buffer or a stalled sweep invalidates the measurement.
- Check with `--minimum` at the actual target raster. Compare each moving frame to a newly rendered still with the same position, orientation, projection and room. Preserve actual dimensions and illumination. A smaller buffer fails even when its upscaled pixels look similar.
- Test whole frames and local details separately. On a 0–255 scale the mean smoothed brightness difference must be at most 0.6 and absolute bias at most 0.5. Require 0.99 block structural similarity and an edge-energy change within 3%. At most 0.05% of luminance errors may exceed 24. The 99th and 99.9th percentiles of maximum-channel error must stay within 7 and 18. Sliding 4, 8 and 32 pixel squares must stay within mean error limits of 30, 18 and 6. No regional score compensates for another failure.
- Use the original `--enforce` only to reproduce older comparisons. A pass under that coarser test cannot replace a native result. The readback fence includes queued rendering work and excludes PNG encoding. It is neither GPU time nor visible frame rate.
- Inspect stills and ordinary play for texture quality, plausible contacts, readable text, clipped props, reflection alignment, shadows, correct actions, actual movement, animation and pacing. A stable low-quality scene can match itself perfectly. Cross-check the same pose against an independently captured, full-detail build. If a character is moving, compare the same animation time, or report the mismatch explicitly.
