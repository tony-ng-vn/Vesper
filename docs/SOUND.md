# Sound in Vesper

## A listening walk

Use a keyboard, tap or click once to enable audio. In Settings, **Game sounds** starts at 80%, **Room ambience** at 65% and **Music** at zero. The speaker button mutes the house without forgetting these levels. The mix follows this browser profile. All games can be played with sound off.

Start in [South Gardens](http://localhost:3000/#gardens). Approach one fountain and turn away. The water crosses from one ear to the other. Walk through the doorway into the Orangery. The same two streams continue playing, softer and more muffled. The impact of a shoe changes from gravel to stone. In the Grand Arena, the carpet around Crown & Ash absorbs the heel strike.

Raise Music to about 60% to hear *At the door*. The first movement sets a felt piano against a quiet organ. [Clock Court](http://localhost:3000/#season-2) introduces bowed strings and a repeated left-hand figure under the clock. In [the Mint](http://localhost:3000/#season-3), a glass melody answers the bass. Each movement has sixteen bars. Later passes drop notes or move the melody between registers. Taking a seat softens the room and thins the melody. The pulse quickens from round five. Results bring the instruments down behind the outcome chime.

## Tea and company

Sit down and listen for the fabric first, then the chair taking your weight. Stand up, wave, nod, bow and clap. The four claps follow the hands at 0.54, 0.92, 1.30 and 1.68 seconds. Serve tea, raise a toast, take a sip, try a bite and return the cup. Two slightly different notes ring together in the glass. The cup sounds lower when it touches the table.

**Game sounds** controls these actions. A nearby player's gestures follow your viewing direction and fade within eight metres. If a message arrives partway through a gesture, its timestamp lets the sound start at the corresponding point. **Room ambience** controls passing visitors. Their steps use actual foot contacts within five metres and the material under the visitor's shoe. Both kinds of sound respect room boundaries.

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
| objects.mp3 | 23 sounds including cards, steps, bells, dice and pages | 185,474 bytes |
| spaces.mp3 | Five continuous textures for air, water, wind, machinery and distant voices without words | 317,821 bytes |
| ivory.mp3 | Six instrument samples used to perform the score | 204,105 bytes |

Files load after interaction. The default mix requests 503,295 bytes. The instrument samples are requested when Music is raised. At 48 kHz the decoded mono samples take about 10.8 MiB by default, or 15.7 MiB with the instruments. This excludes decoder, reverb and device buffers. Turning a slider to zero stops its voices. The browser keeps decoded samples for reuse during the visit.

The [gesture sounds](../public/foley.js) use filtered noise for cloth, damped resonances for wood, glass and ceramic, and short pitch sweeps for moving liquid. The mixer builds each 24 kHz mono sample on first use and reuses it at slightly different speeds. The eleven cached samples together occupy about 1.6 MiB.

The [recital](../public/organ.js) uses individual oscillators for four pipe colours. Three groups of pipes follow the bay spacing in the live Orangery. Each stereo reflection path combines ten pairs of direct and delayed signals. The two paths have different timing. The browser schedules several seconds ahead and releases the graph after the recital. Neither the gestures nor the recital require a separate media download.

The background score schedules notes up to 1.21 seconds ahead on the audio clock. Late frames skip missed clock ticks. Room profiles set the floor, air, position and timing of incidental sounds and the amount of reflected sound. A short synthetic stereo impulse models six early reflections and a diffuse tail. A 24 Hz filter removes low-frequency drift. A soft peak limiter leaves quiet passages linear.

A network failure or unsupported MP3 decode leaves synthesized cues available. A rejected audio context leaves the visual game usable. The room model uses horizontal stereo panning, attenuation and filtering. It approximates reflections and obstruction. It has no tracked head position or acoustic ray tracing. Music uses a short lookahead and can briefly pause on a long browser stall.

## Reproduce the checks

Start a disposable development server first. The live check creates three test guests and a practice match. Use Node 24, the development dependencies and Chromium. Set PORT and CHROME for a different local server port and browser path.

```sh
node tests/sound.js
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

The [fallback check](../tests/sound.js) rendered cues with no samples. It also simulated an aborted request, a 503 response and a damaged MP3. Local synthesis remained audible in each case. The [mix test](../tests/sound-mix.js) exercised all 21 spaces, 13 effect cues, a legal first action from each of 61 real game states, three score movements and timed warnings. Facing away from a nearby fountain changed right/left RMS from 1.59 to 0.60. Moving from the first to the last column of Gomoku changed that ratio from 0.34 to 2.53. Rejected and inactive test inputs were silent. Deliberately stacking every effect with the sliders at maximum produced a sample peak below 0.88 on a scale of one. Master mute then yielded zero.

The [live check](../tests/sound-live.js) used a 390 × 844 Chromium viewport in Room view and measured the game output with an analyser. It checked user activation, optional loading, each control, mute, a simulated visibility change, the actual lesson, saved levels and the first played card. Two fresh browser profiles then entered the Orangery. Both registered the applause. Only the guest requesting the organ heard the music. That guest stopped the recital, replayed it and opened a lesson. The house reached zero during speech. Closing the lesson left the recital stopped. Physical speakers, headphones, mobile Safari and background operating-system interruptions still need listening checks.

The [social checks](../tests/sound-social.js) rendered all eleven actions, turned toward and away from a clapping guest, tested late messages and measured footsteps, the entire private performance, room changes, stopping and replay at 44.1 and 48 kHz. At the hall centre, facing the pipes with other sound off, the 58% recording measured **−26.3 LUFS integrated** and **−15.1 dB true peak**. The actions recording spaces the gestures 2.5 seconds apart. Both recordings come from the same mixer used by the game.

The optional [real-time rehearsal](../tests/sound-recital.js) takes a little over one minute. It runs the live scheduling code at 48 kHz in Chromium without any game frames. A meter checks the music, natural ending, replay and mute. Its output goes to a silent destination.

To rebuild the banks, install Python, NumPy, SciPy and FFmpeg with libmp3lame, then run `python3 studio/audio_bank.py`. It replaces the three generated files under `public/materials/audio`. Keep the slot order and lengths in sync with the mixer. The packaged game already includes these banks.
