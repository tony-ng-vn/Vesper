# Vesper 2.4 · Play and verification

[Walk through the house](House.html) · [Benchmark viewer](Benchmarks.html) · [Effects comparison](checks/FX/index.html) · [Catalogue](GAMES.md) · [Run locally](../README.md#launch)

This sprint focused on a single playable house. Its **21 spaces and 61 games** span three original seasons. They comprise 51 competitive games, two cooperative games and eight solo challenges. Related mechanics recur in the catalogue. [Research notes](RESEARCH.md) document the inspirations and differences. All films are short, narrated rule demonstrations. There is no pre-rendered tour between the guest and the game.

## A route you can repeat

1. Start the server and open [South Gardens](http://localhost:3000/#gardens). Walk forward between the basins and through the clock arch into the Orangery. The balcony, organ and roofline move relative to each other as you approach. Use the floor plan under M or the journal under J to reach a table without steering.
2. Choose Brass Balance and play the film. Finish five questions. Reopen one of your decisions and retry it privately. Open the journal and switch seasons. Return to the Grand Arena at the clock.
3. Take a chair at Crown & Ash. Keep the prize and the high or low rule in sight while choosing a rank. Use the view control to sit at eye height. Finish all seven choices. Under Review moves, exchange two ranks and see the consequence with the opponent's bids held fixed.
4. Open a second browser profile on the same server. Start a private table, invite the second guest and accept. Reload after one sealed choice. Finish, request a rematch and check both seats swap. To explore, stand with C, find a counter under G or introduce yourself to a resident under P. [The house guide](HOUSE.md) covers the journal, story route and keyboard.

## What changed

**The house.** Each interior uses its own construction, sound and materials. Gallery rails, the organ, working clock, paneled domestic rooms, reading lights, service counters, brass instruments and fountains are real world geometry. Static colour transport, probes on the people and objects, patterned direct light, world-space shafts, two reflection levels and exposure work together. Foot traffic influences wear. The glass and iron reference informed proportions and illumination. [Rendering notes](PROMPT.md) distinguish the approximations. [Art and rights](STUDIO.md) cover Blender, Cycles, procedural builders, CC0 maps and synthetic voices.

**Presence.** The game supports sitting, standing, clothing changes, gestures, carried food and drink, taking a picture, playing the organ, resident opponents and group presence. The body has a seated eye line and visible hands. Physical places are shared. Walking changes footing and sound. [Cast viewer](Cast.html), [resident design](CAST.md), [sound](SOUND.md) and [seat rules](LIFE-SERVER.md) explain the details.

**Tables.** A turn starts with the current prize and its rule, then the unspent cards. Each seat's choice, confirmation and outcome have distinct presentations. Numbers, clocks, labels and targets remain live at mobile sizes. The film player, journal, invitation and review use dark glass, ivory type and gold controls. [Table critique](TABLE.md) and [design checks](../design-qa.md) include the earlier problems. A hand can continue while the graphics context is unavailable.

**Learning.** Accepted human, bot, auto-play and timeout decisions use the same recorder. The private timeline shows the information available to the participant at the time. A player can save their history, revisit a result, rehearse supported puzzles and compare card exchanges. Human training export starts off. [Recording and privacy](RECORDS.md) and [bot design](BOTS.md) describe the limits. No human play history was used for this sprint.

## Evidence

| Check | Result |
|---|---|
| [Automated suite](checks/release/tests.txt) | 240 passed, zero failures and zero skips, with isolated SQLite and PostgreSQL, real sockets, lock-order and seat-lease cases enabled. |
| [Deterministic journeys](SWARM.md) | Two final 10,000-journey runs reproduced the same report byte for byte. Each covered 1,225,923 accepted steps, 11,495 matches, 100 full tournaments and 225,251 recorded decisions. |
| [Policy and rules study](BALANCE.md) | 1,000 original matches, 1,000 matched repeats and 1,000 on a new seed, each replayed. Repeated board visits went from 150 to 8 and 9. One separate paired study changed Thread of Gold's first-seat wins from 73 to 782 in 1,536 games per ruleset. |
| [Complete browser catalogue](checks/release/replay.json) | 61 games finished and 532 personal decisions checked on the repeat. [Earlier capture run](checks/release/rounds.json) used other deals. Browser test navigation skips the long trip to each seat. Moves use the visible controls. |
| [Garden route](checks/release/walk.json) and [phone route](checks/release/phone.json) | Walked from the gardens to the glass hall, watched a film, finished Brass Balance, reviewed a question, switched seasons and returned. The phone route used Room view. |
| [Season journeys](checks/release/journeys.json) | Twelve approaches, nine complete games, their reviews and downloads. Three seals remained after reload. |
| [Seated hand](checks/release/seat-camera.json) and [slow start](checks/release/restore.json) | Overhead and seated controls, 320 to 1440 pixels, delayed mesh pack, graphics loss and recovery, seven decisions, result and private review. [Additional stability checks](checks/release/stability.json) exercise a peer moving in the room and hand layouts. |
| [Social actions](checks/release/seats.json) and [outfits](checks/release/outfits.json) | Two guests, an occupied chair, counter service, carrying, a toast, another seat and responsive controls. |
| [Engine checks](checks/release/engine.txt) | 80 visibility sweeps with 35 mirror views, 360,243 checked indices, 21 room reconstructions, eight revisits and 144 camera sweeps. Verified 1,808,007 lighting vertices, 118,125 probes and 31 portals. |
| [Renderer trials](EXPERIMENTS.md) | Five variants, a control and a combination with a second order check. 34.2% fewer submitted triangles on the paired walk. Quiet SwiftShader medians were 6–7% slower. Peak sampled JS heap fell 45–58%. [Whole house](checks/release/sweep.json) and [4K frames](checks/release/ultra.json) are separate measurements. |
| [Effects fixture](EFFECTS.md) | At 200 simultaneous toy vehicles, 1,802 draws fell to nine. CPU submission fell from 4.09 to 0.54 ms. 18 paired images matched. Completed throughput on this machine was 6.69 and 6.54 FPS. |
| [Long recovery trials](checks/release/endurance.json) | A single SQLite server ran 120.09 minutes, 343 matches, 112 restarts and 15 deliberate turn timeouts. Two PostgreSQL workers ran 85.15 minutes, 223 matches, 72 restarts and ten timeouts. Both finished. These trials used builds during the sprint, before the last browser edits. |

## Defects with permanent checks

- [Movement and accounting](../tests/swarm.test.js) preserve the short collision counterexamples, non-finite coordinates, receipt of gifts, legal landings and tournament mapping. [Arrival tests](../tests/arrivals.test.js) cover two bench-side landing points that could not start a return route, tight aisles and distant same-room invitations.
- [Two guests at one table](../tests/tablepairs.js) exercise sealed reloads, seat reversal and kitchen invitations. [A same-room invitation](../tests/near-invite.js) moves a phone guest from Crown to Mill opposite the host, then stands and resumes play. [Season browser](../tests/season-browser.js) verifies the configured table and venue. Tournament overflow counts in the synthetic runner use forced seating. Automatic browser seating applies to standalone play.
- [Lighting and cache](../tests/geometry-cache.js) cover stalled responses before and after headers, prefetch deadlines, one active retry, eviction during retry, devices missing the static timeout helper and a working ambient fallback. [Visibility](../tests/visibility.js) checks the visible index stream and reflected camera.
- [Graphics reset](../tests/slow-boot.js) verifies both the private choices and the table marker after dismissal. A prior version left the camera pointing away from the table after standing at an angled chair.
- [Balance regressions](../tests/balance.test.js) check openings, scoring, legal actions, replay and policy choices. The complete test log includes move ownership, duplicate revisions, recovery, privacy, clocks and competing workers. [Continuity](CONTINUITY.md) covers the storage model and commands.

## Boundaries

The development machine had a four-CPU quota and used headless Chromium with SwiftShader. There was no dedicated graphics processor. Physical phone GPUs, native Safari, monitor presentation latency, battery use and public multi-region latency remain unmeasured. The 120 FPS target was missed. The full-size gallery contains actual engine stills. Smooth motion at that resolution is unverified. Use Automatic or Room view on a slow device.

The three seasons use original rules and art. The cast is stylized. Light transport is baked for fixed geometry and time of day. Floor and water mirrors omit moving guests, and reduced travel detail can be visible. Private reviews can only model known play. Alternative cards cannot predict another human's reaction. The new opening policy equalizes the chance of drawing a favorable Thread of Gold board, while each individual board still favors one side under perfect play. Simulated variety and win rates do not measure human enjoyment.

The 10,000 tests are deterministic local journeys, not simultaneous connected clients. Movement is checked for game paths and collision shapes. Authorized transfers can change position immediately. The tests provide counterexamples and repeatable coverage, without a proof over all possible messages, networks or world coordinates. The player profile belongs to one browser identity. Keep a persistent disk or use a shared Postgres database and keep backups.

The latest build is local to the owner's environment. [Deployment instructions](VERCEL.md) describe a separate deployment with persistent multiplayer. A private Cloud preview only works for its owner. The [previous report](HISTORY-2.3.md) describes earlier releases and their historical deployment checks.
