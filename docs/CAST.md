# The residents of Vesper

Walk to the left of the first table in the Grand Arena. Mara watches her cards, looks up as you approach and opens the fan. Choose **Mara · Talk**, then close the conversation. She acknowledges you with a short nod. Look above the northern arch to see the clock gallery. In the Orangery, turn toward the west gallery over the doorway marked Clock Court.

The house has 12 named residents and 25 passing visitors, including three people on upper galleries. Only named residents offer hints and become practice partners. Guests connected to this house keep their own network identity, position, status and nameplate.

## Listening to a resident

Choose **Listen** under a resident’s hint. Each voice uses the current Game sounds volume. Mute or a zero volume silences the control. The text stays visible throughout. Cancel during loading or stop at any time. Closing the conversation, leaving the tab or entering a lesson stops the clip. The game loads no resident speech until you ask to play it.

The 12 original hints in `public/plan.js` also serve as captions. Run `python studio/resident-voices.py` from the project root with FFmpeg and the [Kokoro voice pack and ONNX model](STUDIO.md#films) used by the lesson workshop. The script assigns a distinct synthetic stock voice to each fictional resident and embeds the hint and artist in each MP3. The model files are build inputs and are not distributed with the game. After editing a hint, regenerate and listen to that resident. Run `node --test tests/resident-voice.test.js` and, with the house running, `node tests/cast-route.js` to check all captions and opt-in playback on a narrow screen.

## Costume workshop

The downloadable inspection room can be built from the repository root.

```sh
node studio/cast-viewer.js docs/Cast.html
```

Open the generated HTML in a browser with WebGL 2. Drag to turn, use **Mask** for the close view or switch between **Rest**, **Greet** and **Walk**. The walking pose uses empty hands. With the model focused, arrow keys turn it, Home restores the camera, Enter changes framing and Space pauses motion. Table hints stay closed until selected.

The viewer embeds the production meshes, motion code, shaders, textures, resident registry and font files. Its neutral inspection lighting and camera differ from the room lighting. It requires no server, player identity or database.

## Transparent portraits

Run `node studio/cast-portraits.js` to regenerate `public/materials/cast-bot0.webp` through `cast-bot11.webp`. The command also accepts an output directory for inspection. Set `CHROME` if Chromium is elsewhere. The generator and inspection room share `studio/cast-bundle.js`, including the game shader, mesh decoder and lighting data.

Each resident faces the camera after the opening nod. A 1,152 px square render resolves to 384 px against transparency, framed for a circular crop. The script checks every result and writes the set only once all twelve portraits fit the 30,000-byte limit. Keep player names, hints, status and actions in live text.

## Guest wardrobe

The eight selectable styles share four tailored cuts. `public/wardrobe.js` gives each a permanent numeric ID, name, velvet dye and metal accent. Keep that ordering stable for saved guests. The first-person cuff, full figure and wardrobe portraits draw from the same colours. The cast adds lining, stones, feathers, lace, different mask flares and hem lengths. Changing style updates the guest's existing mesh and pigments while preserving their current seat, movement, hands and name.

| ID | Name | Cut |
| --- | --- | --- |
| 0 | Amethyst | Half cape and two quills |
| 1 | Peacock | Split coat and enamel mask |
| 2 | Cardinal | Long cloak and three quills |
| 3 | Sapphire | Stole and silver mask |
| 4 | Amber | Longer split coat and high brow |
| 5 | Cypress | Long stole and lower mask |
| 6 | Pearl | Shorter cloak and ivory quills |
| 7 | Rose | Short cape and tall plumes |

Run `node studio/cast-portraits.js --guests` to rebuild the eight transparent `public/materials/guest-*.webp` files. Add a directory argument to write out a comparison set. These portraits use the live costume shader, the same 384 px output and the same per-file limit as the residents.

## Seats, gestures and tea service

The server shares a guest's walking point, chair ID, gesture and held item. The renderer resolves the physical seat from `public/life.js`. It positions the hips relative to the upholstery, bends both knees, tucks the coat, and aims the head independently of the seated torso. The 246 game chairs, six sofa places, eight bed edges and twelve dining chairs use the same rig. A high bed leaves the feet suspended. The Crown dais height is subtracted once before solving the pose.

Guests approach nearby chair backs from the side, settle in about two thirds of a second and return to the standing point when they rise. A guest who joins the room late sees the settled pose immediately. Long transfers, changed seats and reduced motion use that same direct placement. A local practice partner wears the resident's correct costume in the guest pose, leaving their usual cards, ledger or watch behind.

Two linked arm segments aim the glove at a moving target. Wave, bow, nod, four claps, toast, sip and bite use the shared house clock. A guest holding tea taps the cup with their spare hand. Liquid stays level through ordinary walking and a toast. At the mouth the cup tilts, then leaves the hand after the swallow. The glass or pastry remains visible through the gesture even after the server removes it from inventory. Reduced motion presents one fixed pose per gesture and still clears it on expiry.

A visible held item adds one opaque draw using the existing character material and grip joint. The four meshes are built on demand and reused. Together their vertex and index buffers occupy 104,836 bytes. Tea uses 896 triangles, coffee 1,012, water 828 and cake 704. The distant pastry and cup preserve the colours, layered filling, compass stamp and rim of the more detailed first-person service. When a guest sits, the same shadow plane that followed their heels fades onto the cushion beneath them.

## Returning a greeting

Face a nearby resident in the 3D house. Pause and they can turn toward you, lifting and planting one boot at a time. Press **G** and choose **Wave**, **Bow** or **Nod**. A raised cup draws a nod. The best aligned resident within 3.55 metres answers once. A wave opens the spare glove, leaving the other hand on the cards, pocket watch, letter or book.

This is local to your view. It follows a server-accepted gesture and never creates a guest, sends an extra action or alters anyone’s location. Portraits and practice seats do not trigger a reply. The ordinary sound controls govern the sleeve and footstep cues. Reduced motion keeps the resident at work in their original pose. The caption and optional voice in the conversation stay available.

Run `node --test tests/cast-responses.test.js` to check gaze, prop bindings, planted turns and the single reply. The population test also signals Mara with 1,000 guests present in each layout, outside the timed section.

## Watching a resident at work

Stay near Mara in the arena for a quarter-minute. She checks the spread of her cards with her free hand. Silas winds his watch and checks the north dial. Rook inspects the wax on a letter. In the library Iris turns a page at its outer edge. Their hands follow the moving objects, so a returned wave can interrupt the job without dropping anything.

Talk to a resident or exchange a gesture, walk more than 4.4 metres away, then face them again after four seconds. They remember the exchange with a hand over the heart. Each resident keeps only one recent cue in this open view. It clears after one return, two minutes, reduced motion or a reload. The cue holds no name or account identifier. Nearby, a free resident can also look toward a newly occupied chair. A seated guest already present at join never triggers a welcome.

The corrected house clock cues each job. One set of shader parameters drives the cards, the turning page and the watch hands. No extra mesh, timer, request, sound or server write is needed. The isolated wardrobe viewer uses a fixed dial. Run `node --test tests/cast-duties.test.js` to check joint contact, interrupted work, memory, arrivals, time and reduced motion.

## How the house draws a person

- `public/plan.js` defines each resident, location, hint and associated game. `public/world.js` owns the camera, scene, connection updates and actor clock. `public/cast.js` owns the wardrobe and performance.
- The original Blender kit provides the chased mask, sleeves, boots and breeches. The runtime fits each mask with recessed glass lenses and a leather fastening. It constructs the gathered hood, gloves, cowl, pleated coat, cloak, belt, pins, earrings, combs, plumes and four held objects. A resident wears an individual combination of dyes, metal, stone, stature and shoulder width.
- All dimensions are metres. A neutral figure looks down the positive Z axis. The ankle, knee and hip pivots are 0.094, 0.449 and 0.885 m above the floor. Each actor has a private array of 16 transforms, including the grip. Two weights per vertex connect the limbs. The four fingertips join the palm at shared webs. Their rigid joint uses the spare blend byte to drive the opening gesture. A folded shirt cuff stays with the forearm through the wrist turn. The card fan, watch hand and loose page animate around local hinges inside the same draw.
- Four cuts each have a resident and an empty-handed version, with two base distances per version. Near geometry enters at 5.16 m and remains until 5.74 m. Speed mode caps the near distance at 3.5 m. Upstairs visitors stay on the cheaper mesh. Idle time prepares nearby suits where the browser supports it.
- An embroidered version of the house crest follows the folds of each cloak. Its coverage falls off with distance to avoid shimmer. Visitors wear a quieter palette than residents. Their schedules and gestures are local to the browser.
- Each visible figure uses one body mesh and one transparent contact plane per render pass. A close-up may also receive a second, supersampled pass. Contact follows the boot positions and weakens under a lifted heel. The sun direction and visibility texture match the garden shader. Interior metal uses approximate reflected window and rail highlights.
- The 16 base meshes share position, normal, binding and triangle buffers that occupy 3,282,292 bytes together. Distance models use 3,120–3,240 triangles, close models 17,276–18,492, plus two triangles for the contact plane. These are geometry counts. Driver overhead, framebuffer storage, the Blender kit, texture memory and the rest of the room are additional costs.

## Crowded rooms

With at least ten other guests in the house, a guest beyond 10.2 m uses a coarser triangle pattern and returns to the regular mesh inside 9.2 m. The four patterns use 980–1,008 triangles each and add 23,820 bytes of indices in total. They share the actual joints, normals, fabric colours and baked shading with the regular costumes. A seated guest still occupies the measured chair and retains the same pose and prop. Only distant idle breathing updates less often. Steps, gestures and seat changes still update immediately.

At ten visible guests their contact planes combine into a single instanced draw. Each instance has its own boot positions, weight, direction of light and seat height. Below six visible guests the shared draw releases its buffers. Residents, portraits and local practice partners retain their own contact planes.

The house reserves screen space for heads and table controls before placing names. Nearby conversations and guests in the centre of the view get priority. An existing label has a small advantage to reduce flicker when two players pass. Narrow screens permit two guest labels, and leave them out if the controls would overlap. The guest list still includes every player.

## Giving way

A ground-floor visitor slows when someone is waiting in the aisle and turns their head toward that person. Once the aisle opens the visitor continues from the same point. If the obstruction lasts eight to ten seconds and the return route is open, they gather their feet, turn in place and return to the previous destination. Visitors on the galleries stay on their own schedules.

The cue uses the camera and the previous frame’s visible guest positions. A chair frees the guest’s former standing point. Each visitor follows the original aisle on a local clock. This preserves real guests’ movements. A person who deliberately runs into a visitor, arrives in the same spot or moves abruptly after network delay can still overlap them.

Run `node --test tests/cast-courtesy.test.js` to check the 22 ground aisles, feet, seat changes and blocked exits. Run `node tests/cast-population.js` to time the live pose calculations on a synthetic population of 1,000 peers. One layout distributes guests through the house. The second deliberately overlaps guests inside one room. The test uses procedural clothing without the Blender kit and reports CPU time per animation update. It does not measure networking, GPU throughput or display frame rate.

## Lighting and regeneration

The live scene samples the house's lighting field at each visible figure's chest. The sample descends with a seated person. Clothing and carried objects receive both the local colour and a gentle directional fill. The incoming vector's length carries the strength of the bounce. The shader applies these before tone mapping. Sampling reuses one three-component buffer across all guests. The standalone viewer and portraits keep neutral light, as does the live game until the field is available.

`public/materials/cast-ao.bin` contains 51,723 bytes of local shadow data. The renderer can show an unbaked suit while it loads. Each entry is checked against the current vertex positions and triangle indices. If the atelier file is missing, the procedural mask and limbs remain available and incompatible shading is ignored.

After a mesh change, rebuild the vertex bake from the project root. The checked-in asset lets the server and browser run without Python. The bake was tested with Python 3.12.

```sh
python3 -m venv .cast-env
.cast-env/bin/python -m pip install numpy==2.3.5 embreex==4.4.0.post1
PYTHON=.cast-env/bin/python node studio/cast-bake.js
node --test tests/cast.test.js
```

`studio/cast-bake.js` skins each production geometry to a resting pose and sends its triangles and normals to `studio/cast-bake.py`. Embree traces 70 direction samples on each side of every vertex. Short rays preserve the folds and trim. A longer component darkens collars and recesses. The lighter hemisphere accounts for open cloth and reversed sleeve winding. The result occupies the upper four bits of the existing pigment byte. This is static local shading, so a moving arm does not cast a new traced shadow across the torso.

## Movement and verification

Each route has a speed, two stops and two objects to look at. The actor clock advances with the bounded camera step, protecting short gestures from a long frame or paused conversation. A foot follows a fixed world contact while its partner swings. On a turn the support points follow an arc. A two-link leg solve places the knee. A visitor eases to a stop for a guest standing in the aisle, then resumes with the time spent waiting removed from the walk.

The upstairs routes follow the Arena slab at 5.710 m and the Orangery deck at 4.375 m. Check both the supporting surface and railing whenever those rooms change. Ground-floor walkers within five metres of the listener in the same room trigger a footfall on heel contact. Pause, reduced motion and distant rooms suppress these events. Reduced motion freezes ambient performance and keeps network guests responsive. Visitors have no effect on server decisions, hidden information or the occupancy of any game. An approaching player can still walk through a resident's anchor. The renderer hides a figure inside 0.63 m to protect the camera.

Run the browser check against a disposable local server, with `PORT` set to its listening port. `CHROME` may point to another Chromium binary. `WIDTH` and `HEIGHT` override the default viewport.

```sh
PORT=3000 SHOTS=captures/cast node tests/cast.js
PORT=3000 SHOTS=captures/cast-route node tests/cast-route.js
PORT=3000 SHOTS=captures/cast-guests node tests/cast-guests.js
node --test tests/cast-life.test.js tests/cast-crowd.test.js
node studio/cast-viewer.js docs/Cast.html
SHOTS=captures/wardrobe node tests/cast-viewer.js docs/Cast.html
```

The smoke test places the real camera, checks reduced motion, selects Mara's public Talk button, closes the conversation, and samples the promenade at two points in a stride. It saves live WebGL frames and a JSON log with render-buffer dimensions, draws, triangles and the current pose. The Node suite separately checks path clearance, turning and contact, three detail levels, the bake signatures, fallback geometry, reduced motion, guest interpolation and cleanup, aisle yielding and gallery elevations.

The route check uses public controls on a 390 × 844 phone viewport with WebGL disabled. It chooses Mara as a practice partner on its disposable guest account, returns to the resident directory and visits all twelve people. The inspection test loads the standalone HTML from memory, blocks network access and exercises all twelve resident selections, mask zoom, the camera and motion controls at 1,370 × 850, 390 × 844 and 320 × 568.

The guest check uses a local WebGL observer plus a separate Socket.IO guest. It moves the observer to walkable camera positions, tests an outfit change at Crown, then visits the sofa, refectory and a bed. The peer uses ordinary network commands. Still captures show the fixed reduced-motion poses. The last wave runs with motion enabled. The command checks distinct transforms, a stand-up and removal of the disconnected guest. Its logs contain light samples and draw counts for the sampled pass. A cached pass can redraw only the moving layer.

The seat tests check pivot and joint positions, connected elbows and wrists through gestures, late arrival, interrupted movement, all twelve practice costumes and all eight wearable styles. The renderer approximates compressed fabric and rounds the seat edge. The short side approach does not route around every neighbouring chair. Close side angles can show a cuff passing through a fold or a knee touching the apron. High mattresses deliberately leave boots clear of the floor. The guest's full-body pastry remains whole until the bite finishes.

The tests ran in Chromium with SwiftShader or the non-WebGL room view. They do not establish physical GPU frame rates, real phone thermals, Safari behavior or operating-system policy for opening downloaded HTML. The cast uses authored costumes and two-link leg motion. Extreme angles can expose small overlaps between cuffs, props and fabric. There is no general-purpose cloth simulation. Network avatars interpolate the latest public pose and can still slide on abrupt turns or jump after a large position correction. Animated costumes require WebGL 2. Portraits and conversations remain available in room view.

## Source and rights

The geometry and motion in this pass are original Vesper work using the project's `studio/Atelier.blend`, `studio/atelier.py`, `public/materials/atelier.bin`, local velvet map and crest. The supplied visual references informed scale, material choice and the presence of people on galleries. No film footage, character likenesses, third-party costumes or motion-capture files were incorporated. The inspection HTML embeds the Three.js MIT license and the licenses distributed with Cinzel, Cormorant Garamond and IBM Plex Sans.
