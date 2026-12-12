# Vesper · The guest at the table

## Reusable production brief

Work inside the playable Vesper project. You own the route from opening the door to understanding why you lost a hand. Start a disposable local server, give two guests separate browser profiles, capture the game at eye height and play a match before editing. Keep the player in control throughout. The films teach the rules. Put all other production effort into what the player can see, touch, hear and change in the live game.

**Tell me where I am through the light.** Stand in the South Gardens with the low sun behind the iron roof. I want to judge the width of the avenue from the interval between the fountains, the height of the clock from a guest on the gallery and the depth of the doors from the way the brass disappears behind stone as I walk. Follow one sunbeam through the glass onto worn paving and into the organ loft. Make its direction agree with the shadows, haze and reflections. Leave detail in both the sky and the dark coat of the person walking towards me.

**Give each season a different building language.** In The Invitation, open up the glass nave, warm domestic rooms and library. In The Council, let the ceiling come down, the light cool and the sound of footsteps sharpen against tile and metal. In The Reliquary, let daylight break over the Mint, then disappear as I descend beneath the prison. Build an original house. Study archival plans for the way a gallery takes weight, a truss clears a circulation path or a canopy hangs under tension. Keep a source and rights ledger. Do not put the reference building's name in the fiction.

**Leave evidence of use.** Work out which edge of a counter gets polished by sleeves, where a chair slides back and how the brass handle catches the window. Use those locations when you generate wear. Place a cup on the table within reach of its chair. Put the bottom of the seat at the height where a person's knees bend. Have people pause, watch games, acknowledge one another and return to a task. Change their footing, hand position, clothing light and audible distance as they move. When I sit, lower my viewpoint into the actual chair. Give me a way to stand, reach another room and invite a friend.

**Treat a hand of cards as part of that room.** At Crown & Ash, put the prize and high or low rule where my eye lands first. Show the ranks I can still spend, identify my sealed choice, then explain the outcome. Keep the other hand hidden. Use live type for score, rank, clock, seat count and actions. Let light fall across the felt and the metal rim. Keep dark glass, warm gold and clear space for the lesson and review. Make a legal move with one thumb at 320 pixels. Take away accelerated graphics mid-hand and verify the same remaining ranks, clocks, review and result.

**Decide how to spend the frame.** Use Three.js for scene transforms, geometry, cameras, GPU resources and WebGL. Keep world generation, visibility, walking, light transport and shading inspectable. Bake the light that can remain fixed. Sample it on moving hands and costumes. Recompute directional highlights, water, visibility and exposure where they change. Keep good contrast on weak devices and make a usable route through Room view when the renderer is unavailable. Render the same path at comparable buffer sizes for every experiment. Keep one measured improvement at a time. Retire candidates that lose detail or make interaction less reliable.

**Run an engineering review before delivery.** Compare five isolated variants with a common control. Reproduce 10,000 deterministic guest sessions and 1,000 complete policy matches, record seeds, and turn failures into property tests. Drive a separate 200-effect load fixture to measure batching, physics, lights and particles without turning the house into a different game. Report frame intervals, percentiles, draw calls, buffer size, memory, asset cost and the limits of the machine. Separate submission time from GPU execution. A 120 Hz frame has 8.33 ms. Never infer that rate from one short operation.

Walk the garden to the organ, play Brass Balance, open the private review, change seasons and return to the clock. Sit opposite another guest, share an invitation, complete Crown & Ash and reconnect. Inspect the actual frames at full scale and compare against the starting captures. Deliver the game, source assets, commands, measurements, counterexamples and remaining limits. State exactly what changed in response to the evidence.

## From the lighting reference to the live engine

| Technique | Where to inspect it in Vesper | Practical boundary |
|---|---|---|
| Multi-bounce diffuse transport | [C++ transfer kernel](../studio/transfer.cpp), [sampler and checks](TRANSPORT.md) | Three additional diffuse segments in an offline pass. Static geometry and illumination. |
| Indirect surface light | [First bake](../studio/indirect.py), [runtime](../public/world.js) | Compressed RGB per split mesh corner plus floor textures. Coarse faces have less spatial detail than a dense UV lightmap. |
| Volumetric probes | [Probe volume](PROBES.md), [sampling](../public/probes.js) | 118,125 fixed samples. Guests and hands interpolate colour and the incoming-light moment. |
| Direct sun | [Sun survey](../studio/sunlight.py), [surface shader](../public/world.js) | Runtime normal response to a fixed sun. The house also uses interior window masks. |
| Soft shadows | Cached solar height field and filtered lookups in the surface shader | The garden and nave share that field. Moving visitors have contact shadows, with no rebake as they pass. |
| Ambient occlusion | Depth comparisons in the settled post pass, plus the offline occlusion field | The screen pass cannot see behind the camera. The faster movement path reduces its cost. |
| Light shafts | World-space integration through the mapped sun or mullions and a depth-aware sky pass | Short single-scattering approximation. No dynamic participating-media solver. |
| Reflections | [Fountain camera](WATER.md), room-floor mirror in the renderer | Separate reflection heights. Moving guests are excluded and fast travel reduces reflection work. |
| HDR and exposure | Half-float scene target, mip metering, highlight compression, bloom and a display curve | HDR is internal. Output is standard colour. Low-memory and unsupported contexts use an eight-bit path. |
| Materials and physical presence | [Traffic maps](PATINA.md), [table props](TABLE.md), [people](CAST.md), [sound](SOUND.md) | Scanned and procedural materials plus original Blender meshes. Walk phase follows accepted movement. |
 
## Provenance

The user supplied the visual references, the engine description, the comment text, the implementation tables and an example prompt. The [public engine post](https://x.com/Dimillian/status/2131676822584844724) and [opening post](https://x.com/Dimillian/status/2131676819099361417) were available through public embeds. The full X conversation was inaccessible. The follow-up details above use the supplied excerpts. Vesper's implementation is independent. No code or art from that demonstration was imported. See the [source log](STUDIO.md) and [research notes](RESEARCH.md).
