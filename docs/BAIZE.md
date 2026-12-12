# Printed pieces and contact light

The display tables are visible from the walkable rooms. Their cards and coins illustrate the game before anyone sits down. Match state, scores, live choices and secret cards continue to come from the rules engine. The display cannot reveal a player's hand.

There are 60 stepped cloth surfaces, 32 raised boards and 54 engraved designs. Thirteen games have printed hands and five have minted pieces. Each trio has its own example. Velvet River displays a pair and a discard, Twenty One has 7 + 4 + 10, and The Ticker shows its three possible share values. The Masquerade has a sun, moon and star. Both ends of a card carry the same index, rotated by half a turn. The typography and ornaments are vector strokes, so the baker needs no fonts or external art. The small companion chips use the concealed part of each chart behind the solid centre pip.

## Source and rebuild

The C++17 tool uses Embree 4 headers and libembree4.so.4. The Node driver uses the project's canvas dependency. Keep the raw triangle export and intermediate files outside the served directory.

```sh
export STUDIO="$(mktemp -d)"
node studio/geometry.js
node studio/baize.js
node tests/baize.js
node tests/glazing.js
```

For one room, append its id to both studio commands. If the model changes, regenerate all affected room lighting too. The export records triangle offsets per table, so changing a room's mesh order requires a fresh export. Leave BAIZE_REUSE unset after changing geometry.

Each light chart starts at 384 × 384 with 64 cosine-weighted short diffuse rays and 21 soft key rays per sampled texel. The C++ source traces the table's own triangles at the exact height of each receiver. Occlusion falls off over short distances. The key approximates the warm overhead fixture, with a separate direction in the glazed nave. The result is a static aid to contact and depth. It cannot follow moving hands or substitute for room illumination. The crown keeps its separate lighting, and the safe has no cloth.

BAIZE_SOURCE and BAIZE_RAYS select the source dimensions and diffuse count. BAIZE_SIZE selects the packaged square, 192 pixels by default. BAIZE_OUT selects a different output directory. BAIZE_REUSE=1 repacks matching raw files after a print-only edit. BAIZE_CONTACT_ONLY=1 blacks out engraving slots for controlled shadow measurements.

## Cost and checks

The deployed charts use one WebP per furnished room. All 20 files together take 668,142 bytes in the measured build. The largest is 101,184 bytes in the Card Salon. The maps load with their rooms and leave with them. If every image were resident together, four channels with mipmaps would take approximately 27.6 MiB, before driver overhead. The largest chart measures 1920 × 384. This stays within the 2048-pixel minimum for WebGL2.

No scene triangles, draws or fragment samplers are added by this pass. It uses the idle parquet slot in the Arena, and the Crown lighting slot in other rooms. It adds 907,844 bytes of normalized two-component UVs across all 60 table meshes. The high half of the vertical range marks printed faces, so the GPU can preserve ink density through the mip chain while leaving the contact strength alone. The atlas files, layout and shader must be deployed together. Unmapped surfaces and missing images contribute zero darkening. The full-detail renderer carries the marks. Simplified distant table meshes omit them.

The geometry test checks upper faces and materials, triangle membership, chip and card orientation in each of six arrangements, and atlas bounds. It covers 234 printed cards, 168 chips and the seals and page edges of 33 decks. The largest measured receiver registration error was 0.241 mm. The camera test supports a walkable standing point, the nearest clear point one centimetre outside the table collision disc, the normal seat camera and a downward look from that same seat. It also checks two Arena sightlines.

```sh
PORT=3000 SHOTS="$STUDIO/views" WIDTH=988 node tests/lightwalk.js \
  crown-shaft crown-roof twenty-near twenty-seat twenty-bend river-near bid-bend
```

Run the game on the same local port first. The comparison below needs a 3840 × 2160 drawing buffer and sufficient time for software rendering.

```sh
for n in 128 192 256 384
do
  BAIZE_SIZE="$n" BAIZE_REUSE=1 BAIZE_CONTACT_ONLY=1 BAIZE_OUT="$STUDIO/game-$n" \
    node studio/baize.js arena cards
done
PORT=3000 SHOTS="$STUDIO/4k" SWAP="$STUDIO" WIDTH=3840 node tests/lightwalk.js orbit river
node tests/baize-focus.js "$STUDIO/4k"
```

The original contact-only comparison used Chromium SwiftShader before printing, the final atlas repack and the revised window light. The test chose pixels below row 500 where the 384-pixel chart darkened mean RGB by more than four levels. The table gives mean absolute channel error on the resulting mask, in 8-bit levels against 384. The same camera stayed at 1.81 m throughout each comparison. These measurements cover stills. Real-time 4K frame rates depend on the device.

| Surface | Affected pixels | No contact | 128 | 192 | 256 | 192 p99 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Meridian | 112,283 | 8.502 | 1.311 | 0.892 | 0.694 | 7 |
| Velvet River | 226,626 | 10.285 | 0.922 | 0.555 | 0.465 | 4 |
