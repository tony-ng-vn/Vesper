# Card Salon · optical and motion checks

## Room and camera

The four poses in the replay fixture are numeric camera coordinates recovered from 2.800–2.900 seconds of a turn through the Card Salon. There is no recording, user identity or account data in the fixture. Stand at (−2.5673, 18.178) facing the open doorway. The table starts left of centre and approaches the middle as the camera turns. The final yaw step is 0.004 radians. The separate portrait turn starts at (−1.90, 17.58) and advances by 0.00125 radians for five frames.

Chromium uses SwiftShader in these runs. The pressure profile selects the application's normal multi-sampled path on that same software device. It does not emulate the speed of a desktop GPU. The time of day is held constant. The capture reads the real room pass, after direct lighting, reflected light, geometry, glow and tone mapping. Moving actors and interface elements are excluded so an animated costume cannot be counted as a wall defect. Verify the camera pose, actual draw buffer, loaded light, mirror availability, material completion and projection matrix independently for every sample. Display scale, camera location, exposure and sample count are separate concepts.

The original visible Crown geometry is preserved. Mesh staging retains every submitted triangle and vertex, including the compact table in the adjacent room. The projection checks exercise 26,950 camera and viewport combinations. The cache comparison includes all 21 rooms. Synthetic draw interruptions additionally check the world, light and texture-target state after a failed draw. The live WebGL context test is a separate operation.

## Where the light moves

The chip stacks have a 42 mm pitch and 9 mm bands. At this distance each entire stack occupies a few rows. A central sample in a pixel can land inside a gold ring at one angle and entirely inside black enamel at another. The same effect occurs on the polished brass lip. A separate bright streak is the light above a doorway two rooms away. The broad patch low on the screen comes from the reduced-resolution reflection seen through polished floor tiles. Each feature has a different geometry and optical footprint.

The coverage calculation for the table changes the projection through a small rectangle, preserving the original near and far planes. Each original sample centre lands on a texel centre. Two integer transforms give 5 and 25 independent rays per native pixel.

    M5  = [ 2   1 ]        M25 = [ 4  -3 ]
          [-1   2 ]              [ 3   4 ]

Both axes move by an odd number of half pixels at the centre. For the dense projection, integer offsets satisfying |x| + |y| ≤ 3 are exactly the 25 texel centres inside one unit-square pixel. M25 times the inverse of M5 gives [[1, −2], [2, 1]]. Therefore the five-ray pattern is an exact subset. The weights approach the same five samples at the density boundary. Close views remain limited by the resource budget. The coverage pass never reads the previous frame. A failed render restores the original draw range, cards, material, light and target state.

On the dense sensor, the four taps in an orbit at offset (i,j) share weight 1 − (i² + j²) / 25. The centre has weight 1. The squared radii of the six orbits in texel coordinates are 1, 2, 4, 5, 5 and 9. Their total plus the centre is 25 − 4 × 26 / 25 = 20.84. Dividing by this number preserves brightness. The farthest texels still contribute 64% as much as the centre. This mild taper keeps thin profiles legible. A stronger taper retained more contrast at the cost of additional frame-to-frame error. The sparse 5-point measurement is unchanged at the transition.

The lens is confined to the visible top. The dais remains in the normal room pass. The camera places card faces in the same depth test as their inlay. The final composite restores the projected depth so chairs, passing guests and the door frame continue to occlude the object. At the outer silhouette a neighbouring depth is chosen only if the centre missed every surface. This is a finite approximation to occlusion at a subpixel boundary.

The post pass follows a screen-space tangent computed from east minus west and north minus south. Sampling the two offsets at mip zero avoids introducing another level of blur whenever the gradient changes direction. HDR metering averages overlapping areas from the retained linear mip chain in the vertex stage. The same meter reaches the entire screen. This avoids reading one final texel whose contribution can vary with non-power-of-two dimensions.

## What the numbers mean

All original thresholds are unchanged. For each turn, compute display-code error relative to a separately rendered, denser image at the same angle. Reproject the previous error through the measured camera rotation and subtract it. This removes the expected movement across the image. Report both full-frame RMS and the hottest 4 × 4, 8 × 8 and 32 × 32 windows at every pixel offset. Edge correlation and high-frequency energy are checked separately. Smoothing all detail could otherwise look deceptively stable.

The table gate projects a cylinder around the actual upper courses of the 2.34 metre radius table through both faces of the opening. The pass requires spatial and temporal RMS ≤ 10, 95th-percentile maximum-channel motion error ≤ 28, edge match 0.70–1.35 and relative detail energy 0.78–1.65. The jamb gate follows its own geometry. The broad room gate keeps stricter whole-frame tolerances. A gate only passes if every required frame passes.

The independent optical investigation casts a second camera through a 224 × 128 region enclosing the table. Its field carries the full frame's exposure, ambient-occlusion radius, vignette and reflection. At 12×, 144 rays contribute to each native pixel. Sum each output channel as an integer and divide only after summation. No interpolation or resampling filter is involved. A separate 8× instrument checks convergence. The high-density readings were generated with the original optics. They describe the table region. The remainder of the screen is checked separately.

The distinct ray masks for the chips, rim and other material groups are derived from the original geometry. All candidates use the same masks. Color displacement uses Oklab after linearizing display RGB. The reported color error is 100 times the 95th percentile of the difference between the measured and expected displacements. It has no assumed perceptual pass threshold.

## Independent reference limits

For the original 960 × 540 sequence, treating the calibrated 12× image as the observation leads to these readings on the *same* table gate. The table shows worst values across four poses. The columns for match and energy show the minimum. No absolute limit is relaxed.

| Reference for the 12× observation | Poses passing | Spatial | Temporal | RGB95 | Match | Energy |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original 2× frame | 0/4 | 11.35 | 12.395 | 37.062 | 0.571 | 0.736 |
| Original 3× frame | 3/4 | 7.475 | 7.999 | 29.065 | 0.725 | 0.802 |
| Calibrated 8× tile | 4/4 | 2.551 | 2.916 | 10.615 | 0.947 | 0.964 |

The calibration is independent of the output. With the single-ray calibration camera, 99% of channel maxima in the central 160 × 60 crop were within 2 display codes of the full native image. The 2× camera had a 99th percentile of 3 against the full 2× image. The 3× camera uses native exposure, and the old full 3× image had a different exposure. Its central luminance bias was 1.86 display codes, with a maximum channel difference of 19.33. This is one reason to report both comparisons and avoid claiming exact anti-aliasing error from a single reference.

The disagreement is concentrated on narrow strips of alternating materials. Against 12×, the original 2× reference contributes 46.59 in the 4 × 4 patch at (352, 231), and 26.93 and 24.41 in the 8 × 8 patches at (376, 226) and (467, 206). The selected renderer against 12× measures 5.80, 6.59 and 8.51 respectively. The selected renderer against that old reference measures 48.425, 28.144 and 28.088, slightly over the 48 and 28 limits. These are separate norms of signed residual fields. They cannot be added to or subtracted from the candidate measurements. This experiment demonstrates finite-reference error. It does not prove a better renderer could never stay inside every threshold. The frozen 2× and 3× and the independently paired controls remain visible in the results.

## Replay on a clean source tree

Use the normal Vesper dependencies, Chromium, Pillow and NumPy. The replay starts a temporary local server and closes it after the capture. Each command uses a new output folder unless a fresh SHOTS directory is supplied.

    node tests/lens.js
    python3 tests/yaw_test.py
    PYTHON=python3 node bench/crown-turn.mjs software 3
    PYTHON=python3 node bench/crown-turn.mjs pressure 2

For a frozen comparison, keep the original captures and set ANCHOR to the directory containing the earlier salon.json and frames. Use the same profile, eye and equal or higher reference density. The command records each complete native and high-resolution frame. It exits with a failure code when a gate detects an unresolved frame, and still checks the other surfaces. Use the separate K8 and K12 investigation only for the calibrated region.
