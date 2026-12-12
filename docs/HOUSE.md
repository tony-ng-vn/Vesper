# A guest's route through Vesper

Open the game on a running server. The standard door leads straight to Crown & Ash in the Grand Arena. To begin outside, open [South Gardens](http://localhost:3000/#gardens) in a fresh tab. For a hosted game, append the same fragment to its address. These entrances are applied on connection. An existing table or invitation takes priority.

| Season | Entrance | Games | Architectural cues |
| --- | --- | ---: | --- |
| 1 · The Invitation | [The Orangery](http://localhost:3000/#season-1) | 22 | A glass nave, divided lights, fountain courts, a pleated canopy and the pipe organ. Warm light continues into the velvet Card Salon and timber library. |
| 2 · The Council | [Clock Court](http://localhost:3000/#season-2) | 19 | Cold arches with brass escapements and a suspended clock. Beyond are the grilled Exchange counters, the tiled arcades, private wooden partitions and the blue steel Death Room. |
| 3 · The Reliquary | [The Mint](http://localhost:3000/#season-3) | 20 | A red octagon with an overhead sun. Look for the scroll cabinets, belt drives, concrete ribs, the planetary model and the eclipsed light below the prison. |

The seasons organize the 61 tables by place and theme. A separate survival run can use games from across the house. The [catalogue](GAMES.md) describes the games actually available. The [research notes](RESEARCH.md) distinguish source material, related mechanisms and omissions.

## First circuit

1. Face the clock between the towers. Hold W between the fountains. Pass through the open centre, then release W once the location reads The Orangery. In Room view use Enter the Orangery.
2. Press J, choose Season 1 and expand Brass Balance. Select its table. Watch the film and close it with Escape. A bot can fill the second seat.
3. To find the star, add the top and bottom readings, subtract the middle reading and halve the difference. Play five rounds. Open Review moves and try one question again. A retry leaves the recorded result intact.
4. Return to the house. Use the journal to visit Borrowed Time in Season 2 and The Ledger in Season 3. Each seat introduction shows the room and the players needed. M opens the map. Select South Gardens to return.
5. Open Crown & Ash from the journal. Play one match, review a decision and pick another rank to see how swapping the two rounds changes the final score with all other cards held fixed.
6. For a shared table, open a second guest in another browser profile. Host a private game. Choose the guest and press Invite. Alternatively, copy the table link. The recipient can check the game and accept or decline. These invitations work within the same deployment. Human clocks continue during lessons and disconnects.
7. To find the optional route, visit the north walls of the Library, Living Quarters and Prison Wing in that order. Follow the stairs under the prison. Inspect the gate and use the three marks.

For accessibility or a weak graphics device, open Settings and choose Room view. The navigation and games use the same server. A saved room image supplies context in this mode. For a still, try the 4K rendering option at a large viewport and hide the interface with H. Output is limited by viewport, pixel ratio and the quality setting.

## Repeating the checks

Use a disposable server in a second terminal. Install development dependencies first. Set PORT on the server and client if it differs from 3000.

```sh
SHOTS=captures/route npm run house
MOBILE=1 ROOMS=1 SHOTS=captures/phone npm run house
npm run invitations
npm run review
npm run all-reviews
npm run sweep
WIDTH=3840 SHOTS=captures/large npm run palace -- approach organ
```

The route test uses the public controls and a real match. The room sweep places a test camera at an accessible point and turns it through 24 headings. The library-wide review test skips the walk using a test-only hook, clicks legal decisions and compares the downloaded record against the submitted sequence for each ruleset. None of these hooks ship to the browser.

## A shorter visit

The journal's Journeys tab offers three games per season. Finish a match yourself at all three to earn a seal. You can lose and still earn the seal. The record tab keeps your personal totals. If you prefer to choose an opponent first, use Players & tables → Meet the residents. Approach a portrait's destination and select that resident as your practice partner. Room view supports the same introductions.

On the keyboard, turn with Q and R, tilt with Page Up and Page Down, and level the camera with Home. Use **Arrive now** on a guided route to skip the walk. Settings → Guided travel → Arrive instantly remembers that preference on this device.

## Taking a break

Press **C** to use an available nearby chair. Press it again to rise. Choose **G → Choose a seat** to pick a particular place. Occupied seats show a guest name. Physical seats and game slots are separate. If a table's visible chairs are all in use, the overhead view remains playable. At Crown & Ash the view control switches between the overhead surface and the perspective from your chair. The prize rule, legal ranks, sealed response and review are the same in both.

Choose **G → Tea & supper** and follow a counter route. Select jasmine tea, black coffee, iced water or honey cake. Walk back to a sofa or a place in the Refectory. Use the same menu to raise a glass, take a sip or eat. The person across from you can see your choice and gestures. Neither service nor a chair spends house pieces.

From the portrait, open the wardrobe and choose a coat. In 3D, stand up and use the pose camera for a portrait or photograph the scene from House actions. The picture is saved to your device. **G → First Light** takes you to the organ for a private minute of music. Stop it from the same menu. A teaching film has priority over house sounds.

A full route, two-guest interactions, invitations, slow assets, display recovery and a custom season have independent browser checks. Run them against disposable local saves. See [the verification record](STATUS.md).
