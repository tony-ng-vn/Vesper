# Surface maps and CPU checks

The physical maps retain their original dimensions. All are linear WebGL data textures, including the image encodings of roughness, light visibility and material colour. They retain the existing wrapping, mipmaps and anisotropy policy. The new pack requires no extra texture fetch or draw call.

## Stone

The green roughness channel in the stone scan averages 224.65 with a standard deviation of 2.59 in 8-bit units. The previous WebP packed the two tangent slopes and roughness directly into RGB. WebP shares chroma across nearby pixels. Bright high-frequency slope changes then leaked into the almost uniform roughness, introducing false highlights.

In the replacement, red and green still store X and Y. Blue stores the red and green mix of the WebP blue-difference channel plus twice the roughness residual from 225. The material recovers the residual with one dot product. This affine mapping commutes with filtering, so mips and fractional texture lookups require the same decoder. The old and new layouts have distinct filenames for deployment and cache safety.

The new names are loaded by the room renderer. The old stone file remains valid for earlier scenes. The original 640-square baked felt PNG remains the reference and the WebP derivative contains all three original light channels. Repack it after changing the Crown table, props or lights. The granite normal map uses the original channel layout.

## Rebuild

Run the complete bake from [STUDIO.md](STUDIO.md) after changing geometry. If the source scans and original felt bake are already cached, the derivative-only rebuild is

```sh
export STUDIO="$HOME/vesper-studio-cache"
node studio/materials.js ashlar tiles
node studio/pack-felt.js
node tests/surfaces.js
```

The test checks dimensions, bytes, light-map error and stone roughness. It also measures the actual 1k scans against decoded outputs from full resolution down through five mip levels when STUDIO is set. It works without downloads. The generator can fetch missing scans from Poly Haven.

## Inputs

The [Stone Block Wall](https://polyhaven.com/a/stone_block_wall) and [Granite Tile 04](https://polyhaven.com/a/granite_tile_04) scans are [Poly Haven CC0](https://polyhaven.com/license). Their 1k JPEG SHA-256 checksums for this comparison are below. The felt source is Vesper's procedural bake from studio/felt.py.

```text
b9398f9d9a2b0aa66cb869bbcff4582a686f90aaefb1b03dea872db15369de61  tex/granite_tile_04-Diffuse.jpg
ca6e89cd74746435614a361b97a167a037873bb92e980176ba97e1d9e9ab26ad  tex/granite_tile_04-arm.jpg
985ee06cbf14c8cfdcead64761bc8eaeebe489a5b5572f846d4d5de60407a075  tex/granite_tile_04-nor_gl.jpg
00a7acbcc46db2917a4d42640cab860031714ff5ab51a7397b4f70aa6d63ea72  tex/stone_block_wall-Diffuse.jpg
93f575e5cff17faeda4026a4d5e0bb25cbec41515313f50d94cc29e0b2e4df73  tex/stone_block_wall-arm.jpg
a676e1f7e99207c60f1c75539f1bc19402867cf9393956a6cd02aefd45855507  tex/stone_block_wall-nor_gl.jpg
835f0c29304ee6f2b614b2db638a91d181245cebc7e58352df60425a8a69b55c  orig/felt.png
```

## Measurements

| Requested material | Previous bytes | New bytes |
| --- | ---: | ---: |
| Stone normals and roughness | 544,018 | 477,032 |
| Granite normals and roughness | 230,948 | 121,844 |
| Granite colour | 301,446 | 301,446 |
| Felt visibility and lighting | 235,871 | 34,774 |
| **Four textures** | **1,312,283** | **935,096** |

This saves 377,187 response-body bytes across these four requests, or 28.74%. The old stone map and source PNG remaining on disk have no effect on the current client's transfer. GPU texture memory for these four resources is unchanged.

| Error against original scans, RMS in 8-bit units | Previous | New |
| --- | ---: | ---: |
| Stone XY at 1024 | 5.894 | 5.752 |
| Stone roughness at 1024 | 10.481 | 2.072 |
| Stone roughness at 512 | 5.255 | 1.232 |
| Stone roughness at 256 | 2.430 | 0.790 |
| Stone roughness at 128 | 1.027 | 0.441 |
| Stone roughness at 64 | 0.566 | 0.219 |
| Granite XY at 1024 | 3.414 | 4.218 |
| Granite roughness at 1024 | 6.625 | 7.181 |

Filtered stone normal errors are slightly higher at 256 and smaller, at most 0.08 unsigned-byte units higher in these five levels. The felt's three channels have RMS errors of 1.57, 1.04 and 2.18 against the original PNG. These derivatives are lossy. The granite colour remains byte-identical because reducing its quality changed the fine floor grain in the close-up comparison.

The median summed process CPU to decode and draw the four maps with Node 24 and @napi-rs/canvas was 94.7 ms before and 88.8 ms after across twelve alternating pairs after warmup. This measures offline decode on one shared Linux CPU. Client decoding and graphics performance vary by hardware.

## Native browser comparison

A private Chromium page froze each legal eye pose with the room light field active, then drew the same scene three ways. The reference sampled the original decoded source maps as uncompressed RGBA in the shader. The other two runs sampled the previous and current encoded maps with their corresponding GLSL decoders. The full renderer, reflection and post-processing ran into a 1536 × 960 drawing buffer at each pose. The table reports whole-frame luminance SSIM on non-overlapping 8 × 8 blocks. The 99th percentile is the rounded mean absolute RGB change from the previous build in 8-bit units.

| View | Previous vs source | New vs source | New vs previous | 99th percentile | Draws | Triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Close stone pier | .99870 | .99886 | .99892 | 1 | 48 | 44,284 |
| Inlaid granite | .98866 | .98834 | .99898 | 2 | 22 | 48,376 |
| Crown table | .99992 | .99971 | .99975 | 1 | 69 | 329,964 |

The pier gains definition. Its gradient magnitude ratio to the uncompressed source improved from .9828 to .9934. Larger differences on a few isolated pixels of the cloth and the polished floor remain. The original motion shader rendered byte-identical PNGs for both material sets at all three matching 644 × 402 travel poses. These checks compare the materials on an isolated production-renderer snapshot. They do not measure performance after subsequent scene or lighting changes.

The camera tuples are X, Z in metres followed by yaw and pitch in radians.

```text
Pier      10.2   2.5     -1.79   -0.16
Granite   -0.1   5.4     -2.72   -1.09
Felt       2.62  1.796    1.09   -0.49
```

The new maps differed from the previous build by more than eight mean absolute RGB levels on 0 pier pixels, 53 floor pixels and 6 Crown pixels out of 1,474,560 each. Static geometry counts remained unchanged. The largest deviations were at reflective highlights and a candle base.

To check for a cost increase in the stone branch, the test alternated the order of old and new programs in warmed pairs. It forced a GPU readback after the reflection and composite draws. On a single low-priority CPU core with Chromium SwiftShader, four 1536 × 960 pairs measured 13.90 s median before and 14.32 s after, with means of 14.72 s and 14.62 s. Fourteen 768 × 480 pairs measured 3.44 s and 3.39 s median with means of 3.52 s and 3.46 s. Changes are small relative to run-to-run variation on this shared host. These forced full redraw timings do not establish a speedup or predict frame rates on a hardware GPU.
