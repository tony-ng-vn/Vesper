# Vesper 1.1 visual and performance review

Open [the interactive comparison](comparison.html) in a browser. Drag the divider or focus it and use the arrow keys. All ten comparisons use local browser captures embedded in the file. They work offline. [Measurements](measurements.json) contains the raw benchmark runs.

## What changed in play

- The central table now shows the seven available ranks, four candle stands, stacked counters and a modeled crown. The new rug sits on the circular stage. Masks, lapels, gloves and gait distinguish the residents at conversation distance.
- Crown & Ash shows a recap of the last resolved hand. A player's selection stays private until every seat commits. The first player to lock a card never reveals it to someone who can still choose. A shared top rank can burn a prize.
- The match interface has mirrored ranks, counted pips, two-sided prize colors and inset die marks. Small screens get larger central suit symbols. The rule panel, board actions and scores remain separate from the decorative 3D scene.
- The residential wing uses a lower ceiling, light panels, slatted walls, quilted bedding and table settings. The Observatory has a star chart overhead. The Death Room has cold inlaid floor lines and an eleven-by-eleven board. The lock has three dials. The Reliquary has a suspended eclipse and a three-by-three light puzzle.
- Walking checks the whole segment between steps and takes a straight path around clear parts of the house. Council screens hide markers across a divider. More headroom and continuous stairs connect the lower wing. Press H once to hide the interface and again to restore it.
- Numeric answer sets vary the position of the correct value. Sorting choices previously gave away a pattern in several counting and arithmetic puzzles.

## Measured changes

The test reloaded each build in a fresh 1280 × 800 Chromium page using SwiftShader on a four-vCPU Linux environment. The harness tested the original and updated builds three times each. Each pan rotated the camera by 0.012 radians per animation frame. Five warm-up frames preceded 18 measured intervals. Each column gives the median of the three runs. Entry time includes page loading, connection to a local server, scene construction and the loading screen transition. Timing is sensitive to CPU scheduling.

| Measure | 1.0 | 1.1 | Change |
|---|---:|---:|---:|
| Time until entry | 6.19 s | 4.51 s | 27% shorter |
| Opening draw calls | 304 | 34 | 89% fewer |
| Opening triangles | 182,394 | 55,748 | 69% fewer |
| Draw calls at the end of the pan | 276 | 45 | 84% fewer |
| Triangles at the end of the pan | 153,162 | 92,520 | 40% fewer |
| Mean pan frame interval | 314 ms | 204 ms | 35% shorter |
| Moving image width | 458 px | 528 px | 15% wider |
| Settled image width | 1,280 px | 1,280 px | Unchanged |

Individual mean frame intervals were 314, 317 and 311 ms for the original, and 194, 204 and 213 ms for the update. The draw-call savings are much larger than the timing gains. Software rendering still costs about a fifth of a second per moving frame on this machine, or roughly five frames per second. A GPU-enabled WebGL 2 browser is recommended. Hardware frame rates and battery use remain unmeasured. The phone checks use a 393 × 852 browser viewport.

## Renderer decisions

Geometry is split into independently visible wall, floor, furnishing and table batches. The camera frustum first tests the opening to an adjacent room. Rays through the doorway then bound which neighboring batches may contribute to the frame. Table details can drop out at distance. Lights, signs, contact shadows and art share vertex buffers by texture. Each character has a single posed costume mesh and a separate contact shadow. These changes reduce CPU submission costs without requiring downloads of large scene assets.

Automatic mode keeps multisampling on hardware graphics. SwiftShader and llvmpipe use a smaller drawing buffer during movement and restore the settled resolution after a short delay. Performance mode applies this behavior on hardware as well. High detail keeps the canvas sharp during movement, up to a higher pixel cap. On a standard-density display the difference is most visible during movement. Reduced-motion preferences disable camera bob and interface transitions.

## What remains

- Some games still share a physical table design. The 3D props preview the game and do not reproduce each move. The live board is an HTML overlay. Shadows and reflections are approximations.
- Additional rooms and shared geometry stay in memory once visited. More work is warranted on long-session memory, distant detail transitions, software motion and input latency.
- The server and clients are intended for small trusted groups. The 61 playable rulesets include independent variants and traditional games. See [research coverage](RESEARCH.md) for gaps and [test coverage](STATUS.md) for limitations.

## Reproduce the sweep

Start a disposable server, then use the same port in a second terminal. The default is 3000. Install development dependencies with npm ci if using the runtime archive. Set CHROME to a Chromium executable if it is outside /usr/bin/chromium.

```sh
SHOTS=captures npm run visual
```

Set SHORT=1 for the entry and pan benchmark alone. Use a fresh disconnected house for timing. Other players in view can add draw calls. The visual harness positions the camera through a test-only module import. The separate check and explore commands exercise real walking, input and match flows.
