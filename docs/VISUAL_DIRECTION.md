# Vesper · Building a believable house

## What the two pictures teach us

The city frame works because the ground responds to its surroundings. Water reflects the buildings at the correct angle. A layer of dust breaks up the middle distance. Every object in the foreground has scale, weight and contact with another surface. In Vesper, follow a brass reflection as you walk around the table. Let a chair leg interrupt it. Make the well-used edge of the table smoother and lighter than its underside.

The coastal photograph puts a very large building in context. Different distances have different contrast. Repeating structural bays are interrupted by vents, ladders, repairs, open windows and people. Low sunlight grazes the side of the building while the shadowed side picks up the cool sky. In the house, the tall windows, gallery, people and chairs should give the clock its scale. Keep the kitchen and bedrooms at an intimate scale. Let the light source change across the threshold to the underground wing.

## Three seasons in one building

Each season has an architectural cue that should be visible from the adjoining room. The first opens in daylight. The vaulted iron frame repeats from the facade through the Orangery. The organ closes that view, with a foot passage beneath the pipes. Garden footsteps change when you pass into the hall. In the second season, Clock Court suspends a great weight above the tables. The windows turn cold blue, the light strikes the brass and a watch becomes the focus of the bid. The Mint has a lower rim, eight sides, vermilion piers and a warm central lantern. A player sees the colours of the precious stones again when taking a seat.

Beyond those landmarks, follow the functions. The Card Salon gathers heavy fabric between piers. The Exchange protects valuables behind grilles. The library turns warm light towards the books. The Annex exposes the machinery. Below the prison, steel and concrete close around the route. Keep family resemblances in the door hardware, masks and gold trim.

The [production brief](DIRECTOR.md) and [source log](STUDIO.md) describe the direction and supplies. The [capture album](House.html) presents the finished work from a guest's eye height.

## Next visual targets

| Priority | Evidence from the game | Technique and acceptance check |
| --- | --- | --- |
| People | Robes, masks and posture repeat at close range. | Fit skeletons to a few residents in Blender and author specific actions. A hand should reach a book, the book should move with it and the feet should stay planted. Check movement from both sides at normal eye height. |
| Material detail | Large areas of floors read as evenly polished. | Blend scanned roughness, seal wear and dirt around contact points. Check that a chair leg interrupts its reflection and that the rubbed front edge differs from the underside. Inspect a moving view at low and high quality. |
| Light | The chandelier and parts of the sky lose surface detail at their brightest. | Bake additional bounced light and exposure references with Cycles. Compare the floor, dark fabric and metal at a fixed exposure while walking from the court to the organ. |
| Room shape | Several quieter rooms follow the same structural grid and ceiling ring. | Introduce changes in section through stepped ceilings, built-in alcoves and lintels. Build them from measured pieces. Check collision bounds and rerun every route after moving a wall. |
| Frame delivery | Software WebGL can stall when entering an expensive view. | Profile shader compilation and uploads on a hardware GPU. Budget texture transfers and prepare adjacent room data in idle time. Check the slowest doorway and 95th percentile frame interval on desktop and a physical phone. |

The current build uses original Blender meshes, scanned materials, baked light and occlusion, mirrored scene rendering, contact shading and reduced detail in motion. The [measured results](STATUS.md) describe the limits of this cloud machine. No external rendering service is needed to play.
