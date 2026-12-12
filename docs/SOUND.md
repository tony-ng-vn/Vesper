# Sound in Vesper

## A listening walk

Use a keyboard, tap or click once to enable audio. In Settings, **Game sounds** starts at 80%, **Room ambience** at 65%, **Nearby guests** at 100% and **Music** at zero. The speaker button mutes the house without forgetting these levels. The mix follows this browser profile. All games can be played with sound off.

For quieter play, lower **Nearby guests**. At zero you still hear your own hands, your footsteps and decision cues. Other guests’ gestures follow **Game sounds** and their footsteps follow **Room ambience**. The additional slider affects both. You can still press **Listen** to hear a resident’s hint. While the hint plays, the house fades down by about 11 dB. If it buffers, ends or is dismissed, the house returns to its previous level.

Start in [South Gardens](http://localhost:3000/#gardens). Approach one fountain and turn away. The water crosses from one ear to the other. Walk through the doorway into the Orangery. The same two streams continue playing, softer and more muffled. The impact of a shoe changes from gravel to stone. In the Grand Arena, the carpet around Crown & Ash absorbs the heel strike. Follow the stairs from the Prison Wing to the Undercroft. The iron treads ring under a shoe and the stone landing damps the sound. All four descents use the same change of material for you and nearby guests.

Raise Music to about 60% to hear *At the door*. The first movement sets a felt piano against a quiet organ. [Clock Court](http://localhost:3000/#season-2) introduces bowed strings and a repeated left-hand figure under the clock. In [the Mint](http://localhost:3000/#season-3), a glass melody answers the bass. Each movement has sixteen bars. Later passes drop notes or move the melody between registers. Taking a seat softens the room and thins the melody. The pulse quickens from round five. Results bring the instruments down behind the outcome chime.

Stand beside one of the four cases in Clock Court and turn around. The nearest escapement changes sides as you turn. The paired Grand Arena dials, Scriptorium wall clocks, Observatory orrery and Annex drive assemblies use their positions in the house. These accents fall silent at a game table to keep turn warnings distinct. The room ambience never plays another guest's card, coin or cup sounds on a timer.

At the top of each Chicago hour, the nearest dial in the Grand Arena or Scriptorium sounds once. The large dial has a deeper voice than the gallery clocks. Its position, height and distance set the stereo balance and brightness. The chime follows the server-adjusted clock. It plays under **Room ambience** during free exploration. Arriving after the hour, leaving a game or returning from a hidden tab never queues a missed strike. The pocket watch on the game table stays silent.

Stand in the Library and approach the east arch. Its opening carries a muffled layer of the Grand Arena. The same recording does not pass through a closed wall, the hidden threshold or a game table. Only one such layer can play at a time. Crossing the threshold reuses that sound on the near side of the new room. The old room becomes the sound in the doorway behind you. Your stride continues across the sill. Walk slowly on the iron stairs to hear one step per 20 cm riser. A running player skips treads to keep up with the camera’s cadence.

## Tea and company

Sit down and listen for the fabric first, then the chair taking your weight. Stand up, wave, nod, bow and clap. The four claps follow the hands at 0.54, 0.92, 1.30 and 1.68 seconds. Serve tea, raise a toast, take a sip, try a bite and return the cup. Two slightly different notes ring together in the glass. The cup sounds lower when it touches the table.

Try a sofa or a bed after a dining chair. The soft landing follows the same pose with a fabric sound. The paper liner on a slice of cake rustles when lifted. Two nearby guests can clap in unison. Each voice follows its own bearing, and a duplicate message from the same guest within 90 ms is ignored. The eight-voice limit favors a nearby guest over a much more distant one. The local player's actions have their own channel budget. During group applause, the mixer trims the combined sound of the nearby hands and eases the level back up as the crowd subsides.

**Game sounds** controls these actions. A nearby player's gestures follow your viewing direction and fade within eight metres. If a message arrives partway through a gesture, its timestamp lets the sound start at the corresponding point. **Room ambience** controls passing visitors. Their steps use actual foot contacts within five metres and the material under the visitor's shoe. Both kinds of sound respect room boundaries. In Private Council, stand on opposite sides of a screen. The distant guest should sound softer and less distinct. Face each other in the aisle to hear the full sound. A group walking in step produces only the closest heel strike in the same frame. Reduced motion suppresses those animated footsteps.

## First Light

Open **House actions** with G or the chair icon, then select **First Light**. From another room this takes you to the Orangery. Face the pipes above the Card Salon arch and walk across the room while listening. This original one-minute recital plays only for you. A soft flute opens the piece. The higher pipes and a deeper pedal join as the music builds. The last chord resolves from D minor to D major.

The organ replaces the background score for one performance. If Music is off, deliberately starting the recital uses a private listening level of 58% without changing your saved preferences. If Music is on, the recital uses its current level. Adjusting Music changes the playing level. Bringing the slider down to zero stops the piece. Stopping it, leaving the room or entering a match fades the organ away. Muting the house, hiding the page or opening a lesson ends the performance. Return to the Orangery to play it again.

## Listening to a turn

* Pick a card in Crown & Ash. Its edge flexes and the card lands. The two paper sounds after a reveal come from opposite sides of the table. A win, draw and loss have different cadences.
* Place a stone at either edge of a board. The column determines its stereo position. A wooden peg, a relay switch and a handful of seeds have different contact sounds. A die rolls through successive, shortening impacts. Banking produces a pair of coin contacts.
* The press sound acknowledges local input. The server decides whether the move counts. The sound picker uses the legal actions already visible to the current seat. It never checks the solution, an opponent's pending choice or the undealt portion of a deck.
* When the local seat still needs to act, the last ten seconds of a timed decision carry a single quiet tap. A higher tap follows at five. They follow the same server-adjusted deadline as the visible clock. No reminders play while a decision is sealed, a bot has taken control, the table has finished, a film is open or the tab is hidden. The clock itself continues.
* The house goes silent during an instructional film. Narration has its own speaker control. Hiding a tab pauses the lesson. On return, press Play to resume it.

## How the sound is made

The [browser mixer](../public/acoustics.js) and [sound generator](../studio/audio_bank.py) are original to Vesper. The generator starts with seeded noise, oscillators and physical models. There are no stock recordings, commercial sample packs, external music services or voice clips in the house mix. The separate [narrated films](FILMS.md) have their own source and license notes.

| Bank | Contents | Transfer size |
| --- | --- | ---: |
| objects-short.mp3 | 23 effects including cards, steps, bells, dice and pages | 133,238 bytes |
| spaces-hall.mp3 | Grand hall and distant murmurs | 60,503 bytes |
| spaces-air.mp3 | Quieter enclosed rooms | 67,325 bytes |
| spaces-forge.mp3 | Machinery and workshop | 69,353 bytes |
| spaces-wind.mp3 | Open spaces | 68,470 bytes |
| spaces-water.mp3 | Fountains | 65,923 bytes |
| ivory.mp3 | Six instruments for the optional score | 204,105 bytes |

Audio files load after interaction. A click or key press can precede the first listener update. That press starts only the shared effects bank. The first location then selects the room recording. Only the offline mixer can request every room before it has a location. The default Grand Arena mix requests 193,741 bytes. A new arrival outdoors in South Gardens requests 267,631 bytes for effects, wind and water. Entering the Orangery reuses both outdoor recordings and changes their filtering. The recordings can also come into earshot through an open doorway. All five room textures and the effects together cost 464,812 bytes. The instrument bank loads only when Music is raised. A completely muted visit starts no requests.

Each six-second room loop starts and ends inside 80 ms of matching audio from the opposite end. MP3 edge padding stays outside playback. The temporary sound in each room uses a noise band matched to the recording. The mixer adjusts its level for the device sample rate. When a loop arrives or a room changes, the old loop fades from its actual playing level. A local click uses the same two-stage oak contact as the recording while the effects bank loads. The compact effects pack cuts 492 complete MP3 frames from unused tails, preserving the original onset and playback duration. The original 185,474-byte `objects.mp3` and 317,821-byte `spaces.mp3` keep earlier players working. The current version falls back to these packs on a missing asset during a rolling deployment. A failed or damaged response leaves local synthesis available. Requests have a nine-second fetch timeout and a thirty-second retry interval.

At 48 kHz decoded mono samples occupy about 4.04 MiB for the initial Arena, 8.55 MiB after all rooms or 13.49 MiB with the optional instruments. This excludes legacy fallbacks, decoder, reverb and device buffers. A zero slider stops its voices. The browser keeps decoded samples for reuse during the visit.

The [gesture sounds](../public/foley.js) use filtered noise for cloth, damped resonances for wood, glass and ceramic, and short pitch sweeps for moving liquid. The mixer builds each 24 kHz mono sample on first use and reuses it at slightly different speeds. The eleven base samples occupy about 1.6 MiB. Four optional cloth and pastry variants add about 0.4 MiB if all are heard.

The [recital](../public/organ.js) uses individual oscillators for four pipe colours. Three groups of pipes follow the bay spacing in the live Orangery. Each stereo reflection path combines ten pairs of direct and delayed signals. The two paths have different timing. The browser schedules several seconds ahead and releases the graph after the recital. Neither the gestures nor the recital require a separate media download.

The background score schedules notes up to 1.21 seconds ahead on the audio clock. Late frames skip missed clock ticks. Room profiles set the floor, air, position and timing of incidental sounds and the amount of reflected sound. A short synthetic stereo impulse models six early reflections and a diffuse tail. The first interactive cue takes the direct path immediately. The mixer prepares convolution in an idle slot with a 450 ms timeout, then brings reflections in over 120 ms. On browsers without idle callbacks it schedules the work after 64 ms. Muting cancels pending work. Offline renders install the impulse synchronously. A 24 Hz filter removes low-frequency drift. A soft peak limiter leaves quiet passages linear.

Muting releases the old reverb and output graph after the fade. A network failure or unsupported MP3 decode leaves synthesized cues available. A rejected audio context leaves the visual game usable. The room model uses horizontal stereo panning, attenuation and filtering. It approximates reflections and obstruction. It has no tracked head position or acoustic ray tracing. Music uses a short lookahead and can briefly pause on a long browser stall.

## Reproduce the checks

Start a disposable development server first. The live check creates three test guests and a practice match. Use Node 24, the development dependencies and Chromium. Set PORT and CHROME for a different local server port and browser path.

```sh
node tests/sound.js
node tests/sound-places.js
node tests/sound-scenes.js
node tests/sound-hour.js
node --test tests/guest-heels.test.js tests/resident-voice.test.js
REPORT=/tmp/vesper-comfort.json node tests/sound-comfort.js
REPORT=/tmp/vesper-audio.json node tests/sound-mix.js
node tests/sound-live.js
REPORT=/tmp/vesper-people.json PCM=/tmp/vesper node tests/sound-social.js
SAMPLE_RATE=48000 node tests/sound-social.js
node tests/sound-recital.js
ffmpeg -f s16le -ar 44100 -ac 2 -i /tmp/vesper-performance.pcm -c:a libmp3lame -q:a 1 /tmp/First-Light.mp3
ffmpeg -f s16le -ar 44100 -ac 2 -i /tmp/vesper-actions.pcm -c:a libmp3lame -q:a 1 /tmp/Tea.mp3
node studio/audio_demo.js /tmp/vesper-sound.mp3
ffmpeg -i /tmp/vesper-sound.mp3 -af ebur128=peak=true -f null -
```

The [listening excerpt](../studio/audio_demo.js) performs a 28-second sequence in the actual Web Audio graph at 44.1 kHz with Music set to 62%. It uses scripted positions and actions. It covers a fountain approach, entry into the glass hall, a balance, stone, die, clock, coin and card. The encoded excerpt measured **−23.9 LUFS integrated** and **−7.7 dB true peak**. This measurement applies to the excerpt at that mix. Local play varies.

The [fallback check](../tests/sound.js) rendered cues with no samples. It also simulated an aborted request, a 503 response and a damaged MP3. Local synthesis remained audible in each case. The [mix test](../tests/sound-mix.js) exercised all 21 spaces, 13 effect cues, a legal first action from each of 61 real game states, three score movements and timed warnings. Facing away from a nearby fountain changed right/left RMS from 1.60 to 0.60. Moving from the first to the last column of Gomoku changed that ratio from 0.34 to 2.53. Rejected and inactive test inputs were silent. Deliberately stacking every effect with the sliders at maximum produced a sample peak below 0.88 on a scale of one. Master mute then yielded zero.

The [scene check](../tests/sound-scenes.js) starts with an unplaced listener, a click, a first arrival in the garden and a return to the Arena after muting. It also holds back downloads while a guest serves tea and plays a card. It measures the level through the Library doorway and across a delayed decode. It verifies selective loading, the shared playback cursor across the garden threshold, all five loop boundaries, a failed request, a successful retry and legacy support. The [position check](../tests/sound-places.js) compares the listener and a visitor crossing metal and stone. The [clock check](../tests/sound-hour.js) measures both sides of a spatial chime. It checks the repeated autumn hour, clock corrections, late arrivals, room changes, matches, menus and mute.

The [live check](../tests/sound-live.js) used a 390 × 844 Chromium viewport in Room view and measured the game output with an analyser. It checked zero requests before the first touch, only effects and hall audio after tapping Settings, optional loading, each control, mute, a simulated visibility change, the actual lesson, saved levels and the first played card. Two fresh browser profiles then entered the Orangery. Both registered the applause. Only the guest requesting the organ heard the music. That guest stopped the recital, replayed it and opened a lesson. The house reached zero during speech. Closing the lesson left the recital stopped. Physical speakers, headphones, mobile Safari and background operating-system interruptions still need listening checks.

The [social checks](../tests/sound-social.js) rendered all eleven actions, turned toward and away from a clapping guest, tested late messages and measured footsteps, the entire private performance, room changes, stopping and replay at 44.1 and 48 kHz. At the hall centre, facing the pipes with other sound off, the 58% recording measured **−26.3 LUFS integrated** and **−15.1 dB true peak**. The actions recording spaces the gestures 2.5 seconds apart. Both recordings come from the same mixer used by the game.

The [crowd check](../tests/sound-comfort.js) runs a burst from 100 simulated guests through the same state-change handler as live play. It measures levels in stereo, summed mono and a 250 Hz–6 kHz band. These are numerical checks of the mix. They cannot predict the response of a particular phone or headset. The check also covers door crossings, stair cadence, screened applause, voice focus and slider isolation. The [contact check](../tests/guest-heels.test.js) verifies heel coordinates, range and quiet conditions on animated figures.

The optional [real-time rehearsal](../tests/sound-recital.js) takes a little over one minute. It runs the live scheduling code at 48 kHz in Chromium without any game frames. A meter checks the music, natural ending, replay and mute. Its output goes to a silent destination.

To rebuild the banks, install Python, NumPy, SciPy and FFmpeg with libmp3lame, then run `python3 studio/audio_bank.py`. It regenerates nine files including the two compatibility packs under `public/materials/audio`. Keep the slot order and lengths in sync with the mixer. The packaged game already includes these banks.
