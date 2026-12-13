# Vesper 2.5

A walkable house of strategy. Start at the clock in the Grand Arena, spend seven cards in **Crown & Ash**, then decide whether to join a survival season or look for the passage under the prison. Vesper is an independent game. The architecture, sigils, residents, teaching diagrams and lesson scripts are original. The material library uses CC0 surface scans. The films use synthetic narration.

![The Grand Arena](docs/arena.jpg)

[Inspect renderer measurements](docs/Benchmarks.html) · [Compare the old and new tables and tour the house](docs/House.html) · [See the new art direction](docs/VISUAL_DIRECTION.md) · [How the assets were made](docs/STUDIO.md) · [Read the test report](docs/STATUS.md)

[Turn the crown, chair, candle, mask and watch in the model viewer](docs/Atelier.html)

## A decision you can play

Take the seat at the clock, choose **The Twelve**, then **Try a season decision → Crown**. You have a 5 and a 7. Only Sol has scored. Do you spend the 7 for one point now or keep it for four?

Play either card. **Where three pieces led** follows the choice into a simulated season where the opening result changed a later opponent. Try **Sol’s 7** to see why your original plan can fail. Return to the invitation and choose **Play with 11 bots** for a full season. You can follow the remaining tables after elimination and review your own moves.

* [The Twelve, from invitation to championship](docs/TWELVE.md)
* [Choose a table and a decision worth reviewing](docs/STUDY.md)
* [A partnership, a public signal and a counterplay](docs/CROWN-COALITION.md)
* [Reproduce the match and walking checks](docs/RECHECK.md)

## A first evening

Press **J** and choose **Journeys** for a three-table introduction to each season. Finishing each table yourself earns the seal for that season, even if you lose. **My record** tracks your results. Bookmark a table for later. Press **P** and choose **Meet the residents** for a practice partner. In competitive practice, try Relaxed, House or Expert. A finished game opens a private timeline with advice tied to the clues you could actually see.

[Visit the costume gallery](docs/Cast.html) · [Practice opponents](docs/BOTS.md) · [Inside five rooms](docs/ROOMS.md) · [Sound and music](docs/SOUND.md) · [Playing together and reconnecting](docs/CONTINUITY.md)

**C** takes a nearby seat or stands up. **G** opens House actions. Visit a tea counter, carry a cup to a sofa, toast a friend or play the pipe organ. Change your coat and mask at your portrait. At Crown & Ash, use the view switch to look across the actual table when you have a physical chair.

[Production prompt and rendering techniques](docs/PROMPT.md) · [Renderer comparison](docs/EXPERIMENTS.md) · [Gameplay invariants](docs/SWARM.md) · [Balance trials](docs/BALANCE.md) · [Effects benchmark](docs/EFFECTS.md)

## Inside the house

The house now connects **21 places** and **61 playable games** in three seasons. Begin at the clock or open [South Gardens](http://localhost:3000/#gardens) to walk through the new south entrance. Read the [guest route](docs/HOUSE.md) for the three entrances, controls and first match.

Open [the capture gallery](docs/House.html) for actual gameplay views. The [object viewer](docs/Atelier.html) uses the same geometry as the game and needs WebGL 2. Both files are self-contained. The [production brief](docs/DIRECTOR.md) describes the direction and priorities.

The nearby action shows the table name and required player count. Use the illustrated map to travel. All 61 table introductions include a rule video. If a browser cannot initialize WebGL, the game starts in Room view. Select the table name to approach it, or choose another location from the map. A graphics reset during a game preserves the current match interface.

## Launch

[Deploying and maintaining the Vercel build](docs/VERCEL.md)

Use Node.js 24 and a current browser. Hardware-accelerated WebGL 2 is recommended for the 3D house. The Play archive includes runtime dependencies. Extract it and open a terminal in the folder containing this file. For a Git checkout or the source archive, install dependencies with `npm ci` first.

```sh
npm start
```

With a full install, use `npm run start:packed` for the smaller browser downloads. Restart a packed host after editing the client. The regular `npm start` serves the source modules directly. Vercel packs its assets at build time.

Visit [http://localhost:3000](http://localhost:3000). The browser needs the running server. The server binds to all interfaces. Use `PORT` to select another port. A cloud preview is private to the owner. To invite friends, run the server on a trusted network they can reach and share its LAN address. A table code is only useful on the same server. Avoid exposing this development server to the public internet.

## First visit

| Action | Controls |
|---|---|
| Walk or run | WASD or arrows, hold Shift to run. On touch, use the left stick. |
| Look around | Drag the scene or swipe. Q and R turn. Page Up and Page Down tilt. Home levels the view. |
| Approach or sit | Click a floating table marker, press E at a highlighted table, or tap Take a seat. |
| Travel | M opens the floor plan. Pick a room to walk there. A movement key cancels the route. Arrive now skips the remaining walk. Settings can make this the default. |
| Study and practice | J opens the searchable rule journal. Expand a game to watch the lesson or walk to its table. |
| Social | P lists players and open tables. Enter opens chat. Click a nearby name for a conversation. |
| Leave a panel | Escape or the close button. E resumes a pending match, lobby or season. |
| Sit or stand | C uses a nearby free seat or returns you to the floor. Choose a specific seat under G. |
| House actions | G offers service, gestures, the organ and a photo tool. |
| Profile | Select the portrait to change your name, inspect wins or open the wardrobe. |
| Inspect the room | H hides the interface. Press H again, tap the scene or press Escape to restore it. |
| Display and look speed | Use Settings to choose Automatic, High detail, Performance or Room view and to change the look sensitivity. |
| Sound | Adjust game sounds, room ambience and music independently. Music starts at zero. |
| Reduce movement | Settings → Animation → Reduced. The default follows your device. |
| Return to the start | Settings → Return to arena |

**Try a match.** At the central table, select Play against bot. Each rank from 1 through 7 is available only once. High wins crowns, low wins ash. The row of prizes shows which rounds are worth saving a card for. After seven choices, your result appears above the scoreboard. A win adds one house piece. Return to the world or play again.

**Review a choice.** Choose Review moves from a result, or open Match history from the portrait. Try exchanging two cards in Crown & Ash or retry one of the five-question puzzles. See [the table critique](docs/TABLE.md) and [recording, privacy and training](docs/RECORDS.md). Human participation in training exports starts off.

**Find a partner.** Walk close to one of the masked residents until their name appears. They give clues, remember your results and can sit opposite you in practice. In The Covenant, the bot usually reciprocates your last choice. A previous betrayal can follow you to another match with that resident. These are rule-driven characters with limited memories.

**Try the other side.** At a turn-based practice table choose First or Second next to Bot level. At Bagh-Chal, choose the goats or the tigers. False Witness and The Masquerade let you choose your opening role. In Constellation, choose Suns to plan the first path or Moons to finish the chart your partner starts. The numbers count steps on each path. You win or lose together. Play again keeps your selection so you can repeat a matchup or switch sides. A fresh visit starts you in the first seat.

**Watch a lesson.** Choose Watch how to play at a table, in the journal or under Rules. The three chapters let you jump to the example or outcome. Every lesson has narration, open captions and a transcript. Use the [film library](public/lessons/index.html) for the full collection. The live turn clock continues while a film is open.

**Play together.** Open a public or private multiplayer table. Choose an available player and press Invite. You can withdraw a pending invitation. Guests have two minutes to accept or decline. Copy link lets you send an invitation outside the game. The short code also works in the players panel. Use different browser profiles or devices for different guests. A normal table starts when the second player arrives. Solo challenges use one seat, cooperative tables need two partners, and a season can seat three to eight players. The host can fill missing season seats with bots. Shared decisions have a 90-second deadline. In a two-player game, agree on a rematch to swap seats.

**Talk and trade.** Use the default channel for your current room, table or season. House chat reaches all connected guests. In Private Council, room messages are limited to the same quadrant. Whisper directly for a one-to-one conversation. In P, propose an alliance, accept a proposal, end the alliance or transfer one piece. Gifts take effect immediately. Alliances are social agreements. They do not compel cooperation.

**Find the hidden door.** Visit the north walls of the Library, Living Quarters and Prison Wing. The residents know where to look. Follow the steps down to the Undercroft. The door remembers its owner.

## Survival

1. At Crown & Ash, choose **Survival tournament**. Pick 3–8 contestants, starting pieces, three rotating daily games, an elimination rule, an exile option and a final. Start with bots, invite friends, or open a public lobby. The host starts a shared season. Bots fill empty seats.
2. The guests playing in the next stage ready up. Other guests can watch the scores and clock. Explore, negotiate or trade spare tournament pieces before a main match. The standings button or E returns you to the season. Separate house balances stay intact.
3. By default, Crown & Ash brings all 3–8 survivors to the same table on its main-match days. The leaders earn two pieces, the lowest scorers lose one, and a complete tie leaves balances unchanged. Auto-play can cover your seat. Other daily games and optional paired Crown & Ash use duels. If the field is odd one contestant faces the Keeper. A main win earns two pieces and a loss costs one, down to zero. A draw changes neither total. Standings use pieces, then main wins, then lower starting seed. Zero alone does not end a run.
4. The bottom two play in the Death Room unless direct elimination is selected. The survivor earns one piece. A tied elimination or final goes to the player with the better standing. If exile is enabled, each contestant has one chance to return by beating the Keeper at Order of Nine. A tie favors the Keeper. A return restores a minimum balance of two.
5. The last two play the configured final. The winner earns ten house pieces. Eliminated guests can advance the remaining stages and see results. Leaving between stages hands your seat to a bot if other people remain.

## Project guide

* [61 playable entries, grouped by room](docs/GAMES.md)
* [Source research and differences for all three seasons](docs/RESEARCH.md)
* [Architecture, persistence and adding a game](docs/ARCHITECTURE.md)
* [Tests, validation record and open issues](docs/STATUS.md)
* [Measured delivery and interaction](docs/BROWSER-PAIRS.md) · [Engineering scorecard](docs/ENGINEERING-EVIDENCE.md)
* [Server and browser benchmarks](bench/README.md) · [100 guest storage tests](docs/STORAGE-PROFILE.md)

Local play defaults to SQLite on disk. Existing JSON saves migrate on first use. For Vercel, configure a private PostgreSQL database with `DATABASE_URL` to share games across servers. A temporary preview can recover individual browser progress. See [storage and recovery](docs/VERCEL.md) before inviting a group.

## Development checks

Run `npm ci` to install the pinned development tools when working from the runtime archive. Run `npm test` for engine, tournament and real socket tests. They start isolated servers on ephemeral ports. For browser checks, start a disposable server and run `npm run check` and `npm run explore` in a second terminal with the same port. These checks create guests and play matches. They use Chromium at `/usr/bin/chromium` by default. Set `CHROME` to a different executable if needed. Set `SHOTS` to an existing folder to capture test views. Run `npm run visual` for a WebGL benchmark, a room sweep and a mobile card layout check. Run `npm run registry` to regenerate the game register.


Run `npm run layouts` to check the seating and first-turn layouts of each game. Run `npm run stability` to exercise peer movement, asset retry, WebGL context loss, hand sizing and Room view. Run `npm run pan` to compare five reprojected views against fresh renders. Use a separate local server without other clients for reproducible timings.

Use `npm run itinerary` for the guided guest route and `npm run controls` for keyboard and travel options. Run `npm run slow-boot` to play through a blocked workshop download. Run `npm run light` to verify the packed light and visibility data without a browser. The two database endurance harnesses require a **disposable** test instance. See [Continuity](docs/CONTINUITY.md).

## Engineering trials

Run `npm run check:engine` for visibility, residency, wear and light checks. Use `npm run swarm` for 10,000 deterministic guest journeys, `npm run balance` for the policy comparison and `npm run effects` for the separate vehicle load test. See [the experiment log](docs/EXPERIMENTS.md) for running the 3D renderer against the archived control, [the effects report](docs/checks/FX/index.html) for individual samples, and [the release report](docs/STATUS.md) for evidence, limitations and open tradeoffs. These tests use isolated profiles. Keep load tests off shared or production servers.
