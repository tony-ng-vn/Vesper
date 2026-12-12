# Vesper 2.3 · What was tested

This release contains one connected world, 21 places, 12 named residents and a separate lock beneath the prison. The three house seasons hold 22, 19 and 20 playable tables. The [register](GAMES.md) counts 51 competitive games, two co-op games and eight solo challenges. This includes traditional games, variations and short drills. The [research matrix](RESEARCH.md) describes where the designs depart from the three television seasons.

## Start with a real walk

Open [South Gardens](http://localhost:3000/#gardens) with a local server. Follow the [guest route](HOUSE.md) or examine the [gameplay album](House.html). Tests ran on Linux, Node 24 and headless Chromium. We used independent guest profiles and disposable saves. Phone checks use Chromium viewports and touch emulation.

| Check | Observed result |
| --- | --- |
| First visit | [Local WebGL](checks/journey.json), [hosted WebGL](checks/hosted-walk.json) and [hosted phone Room view](checks/hosted-phone.json) reached the Orangery from the gardens. Each opened the actual lesson, completed Brass Balance, retried a recorded question, kept the original score, visited Clock Court and the Mint by journal and returned via the map. The WebGL runs held W through the arch. |
| House and players | The browser played seven ranks in Crown & Ash, walked to the Library, solved Knight's Tour and found the hidden route. A separate run read the nine lights and solved Eclipse. A survival tournament reached its champion. |
| [Hosted multiplayer](checks/hosted.txt) | A named direct invitation, refusal, copied link, acceptance and a scored round worked. Another pair joined using a code, bid, waited 61 seconds, verified both sockets had reconnected, played into round three, resigned and returned to the house. The first local test timed out when it chose the first available guest in a busy room. The test now selects its own second guest by name and passed locally and on Vercel. |
| [Rules and recovery](checks/node.txt) | 93 passed, zero failed or skipped. Checks include all 61 endings, generated answers, straight-line scoring, legal actions, secret commitments, 24 survival configurations and a mix of eight human and bot seats. SQLite and disposable PostgreSQL 19 both recovered sealed moves after abrupt process stops. The Postgres test used two game processes and a third after restart. |
| [Endurance](checks/endurance.txt) | An earlier 2.3 server snapshot ran private Crown & Ash for 54.11 minutes. It checked 155 matches, 2,079 submissions with duplicate delivery, 1,036 resolved rounds, 50 process restarts and seven actual timeouts. It compared personal history with the submitted choices and checked that a third guest could not retrieve them. This was one table at a time. |
| [Decision history](checks/rounds.json) | A browser run on a 2.3 development build used a test-only seating shortcut, clicked ordinary controls and compared 613 decisions across all 61 games with the private JSON downloads. It also checked pagination on reload. The subsequent practice retry was checked on the garden route. Crown & Ash swaps were compared with 1,008 server replays. |
| [Film checks](checks/films.txt) | FFmpeg decoded 61 H.264/AAC films at 1516 × 930, 24 minutes combined. The player opened all films, sought each of the 183 chapters and matched captions. The three chapters at 13 viewport sizes yielded 2,379 checks. The single-file edition played from an isolated server without dependent requests. See [visual QA](../design-qa.md). |
| [Layouts](layouts.json) | All 61 tables passed 1,098 entry and opening-turn cases at nine sizes between 320 × 568 and 1280 × 800, including landscape phones. The check measured overflow and whether each legal action fit vertically and horizontally within the felt. It samples first turns. |
| [Stability](stability.json) | In the guest-motion test a stationary camera stayed at 1280 × 800. The browser retried a failed mesh request, recovered a lost WebGL context and separately finished a match and reached the Library without WebGL. Crown & Ash passed clipping and hit testing for all seven ranks at 11 sizes. |
| [Sound](checks/sound.txt) | Offline audio rendering checked game cues, the two fountain channels and silence while muted. Listening on physical mobile speakers remains untested. |

## Rendering cost

This cloud machine used SwiftShader, a CPU implementation of WebGL. The [turn test](checks/travel.json) uses an accessible test position per space and advances the camera by 15 degrees per animation frame. The 21 spaces produced 504 samples. Each view returned to a 1280 × 800 buffer when settled. Intervals include room loading and first-use stalls.

| Rotation path | Moving buffer | Median | Mean | 95th percentile | Slowest |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Earlier packed build](checks/packed.json) | 824 × 515 | 283 ms | 356 ms | 900 ms | 4,367 ms |
| [Rapid turn path](checks/travel.json) | 644 × 402 | 100 ms | 176 ms | 650 ms | 2,683 ms |

The final renderer bypasses the oversized cached view during large angular steps. Small pans can still reuse that view. A [five-angle comparison](checks/pan.txt) checked border errors and black pixels against fresh renders. The two runs shared the machine with different workloads. They indicate the cost here, without isolating the effect of each optimization. The long intervals are noticeable. Use Room view for predictable table navigation on software graphics.

In that sweep the most complex settled view used 138 draw calls and 698,602 triangles. The highest sampled settled JavaScript heap was 104 MiB. The final geometry sample contained 1,804,307 packed vertices in 45,107,675 bytes, down from 72,172,280 at the earlier stride. All measured vertex and index arrays together occupied about 53.2 MiB. This excludes texture allocations, render targets and driver overhead. Do not sum overlapping heap and buffer measurements as total GPU memory.

The [four native 4K stills](checks/4k.json) use the game's print quality setting, a hidden HUD and a fixed inspection camera. The [earlier capture](checks/4k-early.json) and [smaller final views](checks/appearance.json) document the change in draw counts. Times in these files include waiting for detail and materials to settle. They are unsuitable as frame times. The game does not sustain 4K motion on this CPU.

## Download check

A clean extraction started on an isolated port with Node 24 and the bundled runtime dependencies. It completed Crown & Ash, exported the seven decisions and reopened the history after reload. The [phone-sized route](checks/extracted.json) then played through Brass Balance, visited all three seasons and returned to the gardens. The portable gallery decoded all 65 images including four 3840 × 2160 stills. Zoom, arrow navigation and the before-and-after slider passed at desktop size. The page also fit 390 and 320 pixel widths.

## Save and release boundaries

* The hosted checks used an anonymous Vercel preview without an attached database. A successful reconnect in one session gives no assurance of recovery across server instances. Browser receipts and personal IndexedDB records are tied to the origin and guest. A lost browser profile or expired preview can lose access. For shared production saves use [PostgreSQL and backups](VERCEL.md). The local build uses SQLite on disk. A verified online backup opened with both pending play and completed reviews.
* [Private records](RECORDS.md) contain accepted moves, including bot and timeout actions. The operator can read the server archive. Exporting human data for training requires opt-in. No learned model has been trained. Existing bots use rules, search or random choices. Neither strategic balance nor resistance to cheating has been certified.
* The architecture uses real 3D volumes and baked lighting with approximated reflections, contact and collision. Masked residents have scripted walks and conversations. Some rooms reuse furniture. The table opens as a separate interactive board. Shelves, instruments and the majority of domestic props are scenery. Room view uses a captured room image for orientation.
* A small private house was tested. Broad public access would need load testing, account recovery, backups, retention policy, moderation and operational monitoring. Physical phones, Safari, hardware GPU frame rates and independent human playthroughs of every strategy remain unverified.
