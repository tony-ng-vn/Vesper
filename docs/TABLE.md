# Vesper at the table

## Where to look in Crown & Ash

The previous desktop panel gave the title its strongest type. Similar outlines framed the score, prize strip, hand and outer controls. The current prize competed with future rounds. On a phone, tiny corner ranks and a long result line made it hard to tell which choice had been accepted.

1. **Read the current prize.** The coronet or glowing brazier sits in the centre. A number gives its value. Highest card wins or Lowest card wins appears beneath it. The raised coin on the rail marks the same round, while past coins fade.
2. **Read the hand.** A dark or crimson rank sits on ivory stock. Each card has an edge, a small cast shadow and a focus highlight. From a focused move, the arrow keys travel to the next legal move in that direction. Click, tap or press Enter to commit. There is no second confirmation.
3. **Wait for the reveal.** The committed card stays raised on its owner's screen while the others recede. After everyone has chosen, the recap identifies the winner, or a tie that burned the prize. The two-seat recap shows both spent cards. The score that increased briefly catches the light.
4. **Review the decision.** The result leads to a [private review](RECORDS.md). Swapping cards in that review changes only a simulated total. In an eligible two-guest match, either player can offer or cancel a rematch. Accepting starts a fresh match and exchanges the seats.

## The rest of the house

The shared table puts the action on the object being played. In Golden Mean, choose a digit directly on its card. In The Well, draw from the bowl or bank with the coin. In The Covenant, read both payoffs on the signed or torn parchment. Over / Under pairs each rank with separate higher and lower predictions against the public dealer.

The Oracle separates private questions from guesses. Eliminated numbers stay in place as dim, inactive impressions. The Quarry shows every layer alongside its count. The Great Square aligns each of the fourteen edge totals with its row or column and lists the two diagonals separately. The initial score counts the lines already balanced.

The same engraved marks appear on a memory card, its matching board tile and its answer key. A die's pips are live. The Rolling Die shows the top, north and east faces. For a light puzzle, hover or keyboard focus marks the neighbouring lamps affected by a press. On a dense board, touching a legal target raises its coordinate above the finger. A tap still plays the move. Narrow landscape layouts put the tools to the sides to keep the grid large.

## Between games

Pick up a drink or honey cake at the tea table. Wave with a free hand, raise the cup in a toast, or applaud. A guest holding something taps it with the spare hand. A sip or bite brings the serving closer and then clears it. With reduced motion, gestures use a still pose. The house hides the visitor's own hands during a game and in souvenir photos.

## Source and rights

- `public/main.js` constructs the legal table from the server view for the current seat. `public/crown.js` lays out Crown & Ash. `public/tabletop.js` handles piece presentation, focus, spatial cues and motion. `public/table.css` carries the shared materials and responsive layouts. The server verifies moves and scores.
- `server/annex.js` and `server/duels.js` supply structured line totals, the public dealer, and the viewing seat's own holdings in addition to the written prompts. The first sealed choice is visible only to its owner. The table renderer has no access to the rival's hidden hand.
- `studio/tableprops.py` models the twenty pieces in `studio/tablepieces.blend` using the house's procedural metalwork helpers in `studio/metal.py`. The camera scale, origin and aim for each cutout are stored with its named collection. The assembled file groups them for inspection. The browser requests only the cutouts used at the current table.
- `public/materials/table/` contains twenty transparent WebP files totalling 495,804 bytes. They include the die body, three faceted gems, two turned pieces, lantern, lock, deck, three seals, dice cup, three trade goods, orb, stone bowl and two parchments. These meshes, materials, cutouts and the eight puzzle emblems are original procedural work made for Vesper. No outside models, footage or reference-image pixels were used in this set.
- `public/world.js` builds the in-room models. The ordinary pedestals reach the floor. Crown & Ash has its own raised dais. The chamfered dice, lit lantern, lattice, towers, metal locks and other display props sit at their table surfaces. These arrangements illustrate the games. Private cards are dealt when a match starts. The visible setup in the room never previews a hidden hand.
- `public/hands.js` builds the visitor’s sleeves, gloves, cups and food in millimetres. The meshes and shader are original procedural work for Vesper. Gesture times follow the guest rig in `public/cast.js`. Changing clothes updates material colours. The room’s light field tints the fabric. Turning the camera shifts the highlights toward the strongest light source. The cup surface and its reflected windows use approximations. Finger positions are authored poses.

### Rebuilding the pieces

Run from the project root with Blender 4.3.2 and Cycles. Production uses up to 72 samples per pixel. The full command writes the public cutouts and the native Blender scene. The second command makes a low-sample study in a separate folder. The third rebuilds only the native scene.

```sh
blender -b --factory-startup -t 1 -P studio/tableprops.py
OUTDIR=/tmp/vesper-piece-study STUDY=1 ONLY=orb,well blender -b --factory-startup -t 1 -P studio/tableprops.py
MODELS_ONLY=1 blender -b --factory-startup -t 1 -P studio/tableprops.py
```

### Reproducing the checks

Use a local disposable save for the two real guest accounts. Start the server in one shell.

```sh
PORT=3175 VESPER_SAVE="$(mktemp -d)/house.sqlite" node server/index.js
```

From the same project root in another shell, run the checks one at a time. The browser scripts use Chromium and accept a `CHROME` path override. They write results under `captures` or the folder selected by `SHOTS`.

```sh
export PORT=3175
node --test tests/table-projection.test.js
node tests/layouts.js
node tests/tabletop.js
NO_MATERIALS=1 SHOTS=captures/table-fallback node tests/tabletop.js
SIZES=1280x800,390x844,568x320 SHOTS=captures/objects node tests/tabletop.js cubes oracle formula pact risk seven small
SHOTS=captures/guests node tests/tablepairs.js
SHOTS=captures/tableviews node tests/tableviews.js dice five mill hunt lock seven
SIZES=1280x800,390x844,568x320,1920x1080 SHOTS=captures/hands npm run hands
SIZES=320x568,3840x2160 SHOTS=captures/hands-print npm run hands -- idle waveLeft clap tapCake jasmine turning
```

`tests/layouts.js` checks the entry and first turn for all 61 games at nine sizes. `tests/tabletop.js` uses 179 engine-derived states, with explicit fixtures for rare hands, rematch states and outcomes. It checks button hit testing, exact move IDs, labels, menu clearance, private choices and mechanics such as dice pips and line totals. `tests/tablepairs.js` drives two independent browser contexts through an invitation, a reload after sealing, seven Crown rounds, request cancellation, consent, a fresh review ID, seat exchange and a touch move in landscape Meridian. `tests/tableviews.js` uses a test-only camera in actual rooms to inspect the visible model. Neither camera nor fixture hooks ship to players.

`tests/hands.js` isolates the first-person pass against a near wall and checks visibility, palette changes, lighting, stillness, camera and render-target preservation, recovery after a graphics reset and resource disposal. With every pose sampled, the 12 cached geometries held 1,553,340 bytes of vertex and index data and shared one material. The idle pass drew nothing. A wave used two draws. A wave with coffee reached six draws and 21,224 triangles. These counts cover the hands and serving, excluding scene rendering, driver allocations and shader compilation.

The responsive checks use Chromium emulation. Touch accuracy on physical devices, Safari typography and mobile GPU performance still need device testing. A dense 11 × 11 board can have targets near 24 CSS pixels. A larger screen gives more room. Long notes and rules remain scrollable. Tests with material requests blocked check that the live controls remain playable. They do not measure the beauty or fidelity of a degraded connection.

The [interactive comparison](House.html) shows captures from the running game. The [film quality record](../design-qa.md) covers the teaching interface.
