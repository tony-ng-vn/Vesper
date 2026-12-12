"""Rebuild or verify the WebP assets selected in docs/SURFACES.md.

Always start from the original 2.4 release. Never recompress an optimized release.
Requires Python 3.12, Pillow with WebP, NumPy and FFmpeg with libwebp.
"""

import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import struct
import subprocess

import numpy as np
from PIL import Image


MANIFEST = json.loads(Path(__file__).with_name("surfaces.json").read_text())
CROPS = {
    "ivory-card.webp": (48, 0, 672, 1024),
    "ivory-ash.webp": (720, 128, 816, 768),
}


def check(data, expected, name):
    if sha256(data).hexdigest() != expected:
        raise ValueError(f"Unexpected SHA-256 for {name}. Check release and codec versions.")


def chunks(webp):
    """Read the RIFF chunk payloads of one static WebP image."""
    if webp[:4] != b"RIFF" or webp[8:12] != b"WEBP":
        raise ValueError("Expected WebP")
    pos = 12
    result = {}
    while pos < len(webp):
        tag = webp[pos:pos + 4]
        n = struct.unpack_from("<I", webp, pos + 4)[0]
        start = pos + 8
        if tag in result or start + n > len(webp):
            raise ValueError("Unexpected chunk in static image")
        result[tag] = webp[start:start + n]
        pos = start + n + n % 2
    return result


def pack(parts):
    payload = bytearray(b"WEBP")
    for key, data in parts.items():
        payload.extend(key + struct.pack("<I", len(data)) + data)
        if len(data) % 2:
            payload.append(0)
    return b"RIFF" + struct.pack("<I", len(payload)) + payload


def vp8(path, quality, crop=None):
    """Keep the original YUV sampling phase and avoid a round trip through RGB."""
    args = [
        "ffmpeg", "-v", "error", "-nostdin", "-threads", "1", "-filter_threads", "1",
        "-i", str(path),
    ]
    if crop:
        x, y, w, h = crop
        args.extend(["-vf", f"crop={w}:{h}:{x}:{y}"])
    args.extend([
        "-pix_fmt", "yuv420p", "-frames:v", "1", "-c:v", "libwebp",
        "-quality", str(quality), "-compression_level", "5", "-threads", "1",
        "-f", "webp", "pipe:1",
    ])
    return chunks(subprocess.check_output(args))[b"VP8 "]


def split_atlas(path, crop):
    x, y, w, h = crop
    with Image.open(path) as source:
        a = np.array(source.getchannel("A").crop((x, y, x + w, y + h)))
    a[a == 252] = 253
    # WebP stores compressed alpha as a headerless VP8L green channel.
    zero = Image.new("L", (w, h))
    green = Image.merge("RGB", (zero, Image.fromarray(a), zero))
    output = BytesIO()
    green.save(output, "WEBP", lossless=True, method=4, quality=65)
    header = b"\x10\0\0\0" + (w - 1).to_bytes(3, "little") + (h - 1).to_bytes(3, "little")
    encoded = pack({
        b"VP8X": header,
        b"ALPH": b"\x01" + chunks(output.getvalue())[b"VP8L"][5:],
        b"VP8 ": vp8(path, 92, crop),
    })
    with Image.open(BytesIO(encoded)) as check_image:
        if not np.array_equal(np.array(check_image.getchannel("A")), a):
            raise ValueError("Failed to preserve the atlas alpha")
    return encoded


def optimize(root, name):
    if name in CROPS:
        return split_atlas(root / "ivory.webp", CROPS[name])
    path = root / name
    parts = chunks(path.read_bytes())
    if name.startswith("rooms/"):
        # These 21 input hashes identify ordinary sRGB, independently
        # verified in Chromium. Never strip arbitrary source profiles.
        return pack({b"VP8 ": parts[b"VP8 "]})
    quality = 91 if name == "royal.webp" else MANIFEST["props"][path.stem]
    parts[b"VP8 "] = vp8(path, quality)
    return pack(parts)


def verify(root, items):
    for name, digest in items.items():
        check((root / name).read_bytes(), digest, name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="Path to pristine public/materials")
    parser.add_argument("--output", type=Path, help="New directory to receive the 44 files")
    parser.add_argument("--verify", type=Path, help="Verify an optimized public/materials")
    args = parser.parse_args()
    release = MANIFEST["release"]
    if args.verify:
        if args.source or args.output:
            parser.error("Choose verify or rebuild")
        verify(args.verify, release)
    else:
        if not args.source or not args.output:
            parser.error("Provide --source and --output or use --verify")
        verify(args.source, MANIFEST["source"])
        args.output.mkdir(parents=True, exist_ok=False)
        for name, expected in release.items():
            data = optimize(args.source, name)
            check(data, expected, name)
            path = args.output / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
    print(f"Verified all {len(release)} WebP files")


if __name__ == "__main__":
    main()
