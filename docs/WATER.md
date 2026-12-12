# Vesper · South Gardens water

## Walking up to the fountains

From the Orangery, head south into the garden. Walk around the east fountain to the gap between the basin and the flower bed. Turn towards the entrance and tilt down slightly. The ironwork, bright panes and stone plinth should move in the water as you change position. A shallow viewing angle makes the reflections stronger. Looking down shows more of the blue-green basin.

## How the image is formed

Both surfaces sit at 0.576 m. Both use one reflected perspective view of the actual building, rendered on the full-detail path in `reflectedWorld`. The camera looks from below the water. Its oblique near plane clips the paving and the bottom of the basin. A crop around the visible pools leaves a margin for surface movement. The reflection pass shares the structural draw ranges used for floor reflections.

`public/basin.js` stores colour and depth. It projects each water fragment into the reflected view and reconstructs the approximate distance to the reflected surface. This keeps nearby stonework steadier than the distant glass when a ripple passes. Air and water refractive indices of 1 and 1.333 set the two polarizations of the Fresnel response. Crossing waves and disturbances at the fourteen impact points bend the reflected ray. The shader attenuates waves below pixel resolution. It uses the same daylight direction and sky as the glass.

Animated droplets, visitors and hands stay in the live foreground pass. Each water drop follows its existing ballistic trajectory. Its projected velocity stretches the highlight as it falls. The reflection shows the stationary surroundings. Wave interference suggests concentrated light on the basin floor. It is an approximation of shallow water without a fluid solver or ray tracing.

## Budget and recovery

The texture pair is allocated on first sight. The software path uses 336 × 144, and the regular path uses 512 × 224. With RGBA8, mipmaps and four bytes per depth sample, this is about 441 KiB and 1.02 MiB respectively, excluding driver overhead. The two pools share the textures.

The pass skips unchanged camera projections and pools outside the frustum. Updated sky data and WebGL context restoration invalidate the cache. Travelling views reuse projected colour where it still lines up. Outside the projection or after moving away from the previous eye position, the shader falls back to the surrounding sky. Water motion at a fixed camera needs no new architecture render. Reduced motion freezes the simulation.

## Checks

Run from the project directory. For the browser checks, use a disposable game server with a separate test save. These checks open a guest session, move between legal positions and write gameplay captures to the chosen directory. The optional reset affects the test canvas only.

```sh
node tests/water.js --geometry
PORT=3000 SHOTS=captures/water node tests/water.js
PORT=3000 SHOTS=captures/water-reset RESET_WATER=1 node tests/water.js terrace
```

The geometry check covers the reflected eye, clip plane, projection round trip, frame reuse, offscreen culling and context invalidation. The browser check saves both the gameplay view and the reflected colour buffer. It compares the same view with the architectural reflection removed and with the waves advanced. `frames.json` reports actual buffer size, submitted triangles and draw calls. Timings measure JavaScript submission and settling. GPU execution requires a separate profiler.

In a 1,152 × 648 Chromium SwiftShader run the terrace and close-up views added 23 and 19 draw calls respectively per reflection update. CPU submission took 2.0 and 0.4 ms. The cold terrace visit took 19.5 seconds to settle on one shared CPU core. The next view settled in 684 ms. Toggling only the architectural reflection changed 44,340 pixels in the terrace view, using a summed RGB difference threshold of 18. Advancing the water by 0.51 seconds changed 38,087 pixels without another architecture draw. A separate run recovered the reflected view after a forced context loss.
