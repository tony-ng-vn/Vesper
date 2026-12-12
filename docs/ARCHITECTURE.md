# Implementation decisions

## World and interface

The local server serves a Three.js client and Socket.IO. Vercel splits static assets from the socket function. The application uses native ES modules. There is no bundler, account service, external asset server or model API. CSS loads Cinzel, Cormorant Garamond and IBM Plex Sans from locally installed Fontsource packages. [Room acoustics and game cues](SOUND.md) use a locally synthesized sound bank, Web Audio and optional music.

`public/plan.js` holds the floor plan, residents, table coordinates, height model, collision tests and route search. Each room occupies a 24-meter grid cell. Adjacent cells open onto each other. A breadth-first search checks candidate segments against circles and rectangles along their full length. The server and browser share the same footprints and a legal arrival search for invited guests. Clear segments replace redundant waypoints. Council dividers also limit labels and direct interaction. `public/world.js` builds the current and adjacent rooms on demand and reclaims least recently used hidden rooms. A shared typed staging buffer avoids per-surface array churn. The visibility pass compacts groups of 32 triangles without changing vertex order, preserving the lighting attached to each corner. See [experiments](EXPERIMENTS.md) for the comparisons. Wall, furnishing and tabletop buffers are culled separately. A portal test checks the camera against the doorway, then the visible wedge against adjacent object bounds. Decals and halos batch by texture. A small joint shader animates shared costume geometry. The [renderer review](REVIEW.md) records the measurements and tradeoffs. A material attribute selects brick, metal, wood, lamp, fabric or inlaid floor shading. Window light, pool lighting and contact shadows are approximations. Procedural canvas textures, the dial, floor and heraldry are in `public/art.js`. The crest and portrait are local SVGs.

The normal camera is first person. A route turns toward its destination. Approaching a seat brings up a rules panel over the physical room. A match uses an interactive HTML tabletop with game-specific cells, legal targets, score chips, die faces, hands, diagrams, feedback and suit colors. Input switches between walking and tabletop controls. This keeps card faces and board labels sharp on small screens. A second Crown & Ash view places the camera in a real chair while retaining the same accessible hand controls. Most physical props indicate the table’s identity. The server owns the round state. The DOM displays the current prizes and actions.

### Display selection and navigation

`public/navigation.js` owns the standing point, route, keys and current seat. It calls the same collision and stride functions in both displays. `public/view.js` reads the rendering preference before loading Three.js. Saved room view skips the WebGL check. If the browser cannot provide WebGL 2 the same lightweight loop draws the room and leaves the connected game in place.

Only the 3D path preloads the atelier pack and imports `public/world.js`. Slow imports allow room controls after 1.15 seconds. Once initialized, the renderer owns the frame loop and can return to room controls after a context loss or quality change. Pose, travel and network state survive this handoff. For camera tools, import `/navigation.js` in room view or the re-exported controls from `/world.js` in 3D.

Run `node --test tests/navigation.test.js` to walk every table and verify the vault lock. Against a local server, `node tests/displays.js` checks the initial request list and an occupied seat across two display changes. `node tests/slow-boot.js` holds the atelier pack, plays through a graphics reset and checks the saved review.

### Rendering stability

The renderer uses separate scenes for static architecture and live actors. While the camera stays in place, a full-quality colour surface and its depth attachment remain cached. Each peer movement first restores both attachments to the drawing buffer, then draws the cast with depth testing. Texture completion, camera changes, display size, quality, gate state and context restoration can invalidate the cached room. A moving guest does not change the camera quality setting.

Automatic mode detects software rasterization. During rotation at a fixed point, it can reuse an oversized perspective capture. A projection matrix converts each new view ray to the earlier frustum and corrects the corresponding depth. The renderer refreshes the capture if a corner leaves the original frustum. Translation invalidates this optimization. Ordinary hardware-accelerated Automatic and High detail use the full shading path. Room view still uses the same map, movement model, gate checks, server and game logic.

## Rules and privacy

`server/engine.js` owns the registration contract, shuffling, dice, card identities, grids, team partitioning, scoring, clocks, legal action validation, simultaneous commitment and bot dispatch. The actual rule code is split between boards, duels, puzzles and the additional wing. The server retains complete match state. Only a per-seat projection is serialized. Closed hands, private targets and uncommitted opponent choices must never be included in a projection. A human cannot act through another socket’s seat. A match key and turn revision reject stale actions. A first sealed choice consumes that seat without advancing the shared revision. Resolution waits for all seats to commit. The public deadline advances only when the revision changes.

A two-player match has a 90-second human decision clock, except for practice against a bot. The Great Square also has a one-hour wall clock. A human disconnect does not stop a competitive clock. Bots play legal server actions. Some evaluate candidate moves, some remember public results and others use random legal play. Arithmetic drills simulate difficulty with a probability of choosing the answer. These simulated opponents are unsuitable as a competitive rating standard.

`server/network.js` holds identity, presence, scoped chat, invitation codes, game sessions and rewards. Guest identity uses a random bearer token saved locally. Only public identity fields go to peers. The server checks the destination against room geometry and checks seat proximity when a host starts a table. Movement is client-driven. The engine is transport-independent. SQLite commits a versioned house before serving a changed player view. PostgreSQL orders transactions between processes and routes events through an outbox. Browser checkpoints cover individual progress on a deployment without a database. House chat keeps the latest twenty messages. [Hosting and recovery](VERCEL.md) describes the trust model and backups.

`server/survival.js` handles tournament configuration, pairing, standings, elimination, reentry and the final. A stage can have multiple simultaneous two-seat matches or a shared Crown & Ash game with up to eight seats. In the group format, timeouts fill missing choices with legal bot actions. Only after all finish are their results applied. Bots can advance entire pairings without a viewer. Taking a tournament seat moves the player to the relevant wing. The broadcast and tournament formats are separate design decisions.

## Register a game

For an example using a hidden hand and sealed moves, inspect Crown & Ash in `server/duels.js`. The Rolling Die and The Last Fence in `server/annex.js` demonstrate different board controls. The Scriptorium and Observatory were added through the same room registry as the other wings.

A minimal alternating game can be added in a new file under `server`. This example uses a take-away pile.

```js
import {register, act, finish, seq} from './engine.js'

register('pebbles', 'Pebbles', 'Strategy',
  'Take one to three stones. Take the last stone to win.', {
    setup(s) { s.left = 17 },
    view(s, seat) {
      return {
        hint: s.left + ' stones left',
        actions: seq(Math.min(3, s.left), n => act(n + 1, 'Take ' + (n + 1)))
      }
    },
    move(s, seat, action) {
      s.left -= Number(action)
      s.score[seat] += Number(action)
      if (!s.left) finish(s, seat, 'Last stone taken')
      else s.turn = 1 - seat
    },
    choose(s) { return s.left % 4 || 1 }
  })
```

1. Import the registration file in `server/games.js`. Setup receives JSON-compatible mutable state. An alternating turn uses the zero-based seat index. Set the turn to −1 for simultaneous play. For simultaneous play supply `resolve(s, [move0, move1])` in place of `move`. Legal action IDs are strings. The engine rechecks them against the seat's view.
2. The optional last argument supports `solo`, `coop` and tabletop `style`. A cooperative win uses outcome 0 for both players. Outcome −1 is a draw. A solo module keeps the first seat active until it calls `finish`. Use `grid` to create tile targets, `strip` for public tiles and `act` with a card or die kind for a hand. Extend `matchView` in `public/main.js` for new controls. Only expose data that seat is entitled to see.
3. Assign an ID to a free physical location in `public/plan.js`. For example insert `['archive','Archive',3,-2,'XXII','archive',['pebbles']]` into the rooms array before its mapping step. This adjoins the Observatory. The generic room handles up to five tables. For specialized rooms check the authored seat layout and furniture. Room IDs select any custom scenery in `public/world.js`. For new bounds, expand the CSS floor-plan grid as needed. The journal, multiplayer catalog, public table selection and tournament controls derive from this data.
4. Add a known result, a privacy assertion if needed and a test for stuck play. Run the registry generator and tests, restart the server, then walk to the new location. Existing save files reference game IDs. Migrate or finish saved matches before changing their state schema.

## House additions in 2.3

A room owns its origin in `public/plan.js`. Season metadata is derived from the same plan by the server catalogue, directions, film gallery and saved reviews. The map and journal use the same route finder as approaching a table. The walkable additions share the 24 m grid. The last square has a real open exterior and an unobstructed sight line through the next room.

The display uses Three.js with two scenes. Architecture streams share indices for full and travel detail. A continuous set of primary indices keeps posts and structural profiles in motion. Fine ornament comes back at rest. The reflected view skips small trim. Static room vertices use three 32-bit positions, three normalized 16-bit normals, three normalized 16-bit colour channels and one signed material byte. This takes 25 bytes instead of 40 before indices and WebGL driver alignment. The baker retains original normals. A tint scale of 1.125 reserves light headroom. Visitors have signed leg and arm joints, so their final byte must stay signed.

Live choices use the same action IDs as `server/engine.js`. `public/patterns.js` enumerates the 24 straight three-cell lines on a four-by-four grid using explicit endpoints. Both the scoring rule and the lesson calculation use it. The quiz key is stored as a completed outcome after the simultaneous round resolves. The decision record never places that key in the policy observation. See [private reviews](RECORDS.md).

The host build in `scripts/vercel.js` copies regular `.js`, `.css` and `.svg` files from the top level of `public/`. Start filenames with a lowercase letter and use lowercase letters, digits and hyphens. Place generated game assets under `public/materials/` and instructional media under `public/lessons/`. Both directories ship in full. The Node function also imports shared data modules from `public/`. Keep private records, database access and signing keys in the server bundle.

Run `node --test tests/deploy.test.js` to stage a temporary build, link browser modules, check local HTML and CSS references and compare the published media inventory. Test dynamic imports and in-game asset loading in a browser.
