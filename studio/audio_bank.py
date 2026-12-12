"""Build Vesper's original sound banks from physical models and filtered noise.

Run python3 studio/audio_bank.py at the project root. Requires numpy, scipy and
FFmpeg with libmp3lame. No audio samples, MIDI library or remote API are used.
The bank order and slice widths match the sampler in public/acoustics.js.
"""

from pathlib import Path
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 44_100
DEST = Path(__file__).resolve().parents[1] / "public" / "materials" / "audio"
rng = np.random.default_rng(866106)
pi2 = 2 * np.pi


def time(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def wave(t, hz, phase=0):
    return np.sin(pi2 * t * hz + phase)


def sweep(hz):
    return np.sin(np.cumsum(hz) * pi2 / RATE)


def normal(x, db=-2):
    return x * (10 ** (db / 20) / np.max(np.abs(x)))


def band(t, lo, hi):
    # Independent broadband excitation, also used as the air under the organ.
    sos = butter(2, [lo, hi], btype="bandpass", fs=RATE, output="sos")
    air = sosfilt(sos, rng.standard_normal(len(t)))
    return air / np.std(air)


def env(t, hit, attack, decay):
    dt = np.maximum(t - hit, 0)
    return -np.expm1(-dt / attack) * np.exp(-dt / decay)


def impact(t, hit, modes, shift=1):
    # A component describes its resonant frequency (Hz), strength and ring
    # time (seconds to 1/e). Harder materials retain high modes for longer.
    dt = t - hit
    return sum(
        amp * wave(dt, hz * shift) * env(t, hit, 0.00042, decay)
        for hz, amp, decay in modes
    )


def rub(t, hit, attack, decay, lo, hi, amp):
    return amp * env(t, hit, attack, decay) * band(t, lo, hi)


OAK = [(148, 0.65, 0.034), (258, 0.67, 0.015), (444, 0.36, 0.027), (902, 0.21, 0.015)]
BONE = [(415, 0.73, 0.031), (806, 0.67, 0.021), (1664, 0.33, 0.019), (2361, 0.21, 0.008)]
COIN = [(1138, 0.70, 0.077), (2026, 0.65, 0.131), (2285, 0.53, 0.047), (3591, 0.22, 0.052)]
BELL = [(293.66, 0.62, 0.32), (587.33, 0.87, 0.28), (589.60, 0.22, 0.23),
        (698, 0.21, 0.16), (879.8, 0.18, 0.16), (1179, 0.55, 0.29),
        (1725, 0.13, 0.25), (2371, 0.09, 0.075), (3011, 0.1, 0.035)]


def card(t, length, strength):
    # Two edges part, paper glides over felt, a corner flexes and lies flat.
    # Modulating several overlapping bands suggests a change in velocity.
    q = t / length
    x = rub(q, 0, 0.011, 0.021, 3700, 10000, 0.14)
    for n, (lo, hi) in enumerate([(2800, 6300), (1200, 4200), (420, 1800)]):
        x += rub(q, 0.016 + n * 0.025, 0.021, 0.056, lo, hi, 0.13 + n * 0.08)
    x *= 1 + 0.26 * sweep(90 + 178 * q)
    x += strength * impact(q, 0.14, OAK, 1.29) * 0.49
    x += strength * rub(q, 0.142, 0.00053, 0.011, 780, 4200, 0.53)
    x += strength * rub(q, 0.159, 0.0011, 0.018, 510, 1700, 0.19)
    return x


def step(t, surface, side):
    modes, heels, sole, grit, toe, shift = {
        "stone": (BONE, 2870, 920, 0.3, 0.089, 0.86),
        "wood": (OAK, 1530, 720, 0.16, 0.083, 0.83),
        "steel": (COIN, 3490, 1150, 0.15, 0.091, 0.39),
        "rug": (OAK, 810, 460, 0.04, 0.097, 0.65),
        "path": (BONE, 2020, 660, 0.76, 0.075, 0.74),
    }[surface]
    shift *= 1.036 if side else 0.982
    lift = 0.013
    toe += 0.007 * side
    x = rub(t, 0, 0.0039, 0.031, 1200, 3700, 0.082)
    # The heel transmits low energy to the floor. The outsole flexes into
    # a broader, softer second contact. Vary the gap between shoes.
    for hit, amp in [(lift, 1), (toe, 0.49 + side * 0.09)]:
        dt = np.maximum(t - hit, 0)
        x += amp * (
            sweep(69 + 117 * np.exp(-dt * 86)) * env(t, hit, 0.002, 0.034)
            + rub(t, hit, 0.00085, 0.018, 90, heels, 0.4)
            + rub(t, hit, 0.0088, 0.038, 56, sole, 0.32)
            + 0.21 * impact(t, hit, modes, shift)
        )
    for _ in range(19):
        q = rng.uniform(0.016, 0.123)
        x += rub(t, q, 0.00055, rng.uniform(0.0025, 0.014), 1250, 5130, rng.uniform(0.05, grit + 0.05))
    x += rub(t, toe + 0.024, 0.026, 0.043, 920, 2450, 0.12 + grit / 2)
    if surface == "wood":
        x += env(t, 0.035, 0.043, 0.063) * sweep(520 + 64 * np.sin(t * 31)) * 0.06
    return x


def clatter(t, times, modes, tuning):
    x = np.zeros_like(t)
    for i, hit in enumerate(times):
        pitch = rng.uniform(0.95, 1.045) * tuning
        amp = 0.8 ** i
        x += amp * (
            impact(t, hit, modes, pitch)
            + impact(t, hit, OAK, pitch) * 0.56
            + rub(t, hit, 0.00037, 0.009, 740, 5400, 0.58)
            + rub(t, hit, 0.0015, 0.032, 112, 740, 0.23)
        )
    return x


def bird(t):
    x = np.zeros_like(t)
    for hit, f0, f1, length in [(0, 2017, 2690, 0.127), (0.192, 2510, 3150, 0.055),
                                 (0.326, 2640, 1930, 0.193)]:
        q = np.clip((t - hit) / length, 0, 1)
        osc = sweep(f0 + (f1 - f0) * q + 68 * wave(q, 1.2))
        x += (osc + 0.049 * osc ** 2) * np.sin(np.pi * q) ** 1.6
    return x


def foley():
    t = time(1.18)
    return {
        "card": card(t, 1.09, 0.91),
        "leaf": card(t, 0.78, 0.77),
        "page": card(t, 1.9, 0.22) + 0.41 * card(t - 0.121, 1.56, 0.35),
        "click": clatter(t, [0], OAK, 1.725) + 0.49 * clatter(t, [0.021], BONE, 1.65),
        "tile": clatter(t, [0.005, 0.021], BONE, 1.27),
        "die": clatter(t, [0.008, 0.107, 0.182, 0.235, 0.267, 0.286, 0.311], BONE, 0.85),
        "brass": clatter(t, [0.003, 0.069, 0.095], COIN, 0.96),
        "bell": impact(t, 0, BELL) + rub(t, 0, 0.00074, 0.025, 1800, 4960, 0.44),
        "porcelain": clatter(t, [0.006, 0.064], BELL, 2.117),
        "tick": clatter(t, [0.001], BONE, 1.88) + 0.24 * clatter(t, [0.029], COIN, 1.63),
        "chain": clatter(t, [0.002, 0.076, 0.134, 0.261, 0.354, 0.423], COIN, 0.65),
        "bird": bird(t),
        "drop": sum(
            env(t, start, 0.0009, 0.044) * sweep(pitch * (2.4 - 1.4 * np.exp(-np.maximum(0, t - start) * 70)))
            + rub(t, start, 0.0004, 0.028, 540, 2490, 0.32)
            for start, pitch in [(0, 442), (0.078, 708)]
        ),
        **{
            surf + str(side): step(t, surf, side)
            for surf in ["stone", "wood", "steel", "rug", "path"]
            for side in range(2)
        },
    }


def bubbles(t):
    # Short resonating air cavities. A high density of shallow impacts sits
    # above the waterfall noise. Scattered low bubbles move the foreground.
    x = np.zeros_like(t)
    q = time(0.068)
    for _ in range(3300):
        start = rng.integers(0, len(x) - len(q))
        freq = 330 * 2 ** rng.uniform(0, 3.25)
        duration = rng.uniform(0.003, 0.015)
        x[start : start + len(q)] += (
            rng.uniform(0.07, 0.9) * env(q, 0, 0.00033, duration)
            * sweep(freq * (1.32 - 0.32 * np.exp(-q * 71)))
        )
    return x


def textures():
    t = time(6.8)
    breeze = 0.74 + 0.21 * wave(t, 0.42) + 0.052 * wave(t, 1.73)
    water = 0.67 * band(t, 140, 600) + 0.38 * band(t, 900, 2800)
    water += 0.22 * band(t, 1800, 9100) + 0.53 * bubbles(t)
    water *= 0.82 + 0.14 * wave(t, 0.63) + 0.042 * wave(t, 4.4)
    air = breeze * (0.74 * band(t, 77, 211) + 0.32 * band(t, 430, 1200))
    air += 0.22 * band(t, 123, 1900)
    wind = 0.41 * band(t, 125, 295) + breeze ** 2 * band(t, 235, 430)
    wind += 0.53 * band(t, 570, 1690) + 0.11 * band(t, 1600, 4500)
    forge = (
        0.31 * wave(t, 72) + 0.27 * wave(t, 146.83 + 0.1 * wave(t, 0.23))
        + 0.26 * wave(t, 353, 0.79 * wave(t, 1.25)) + 0.69 * band(t, 83, 171)
        + 0.32 * band(t, 600, 1760) * (0.6 + 0.4 * wave(t, 7.529))
    ) * (0.8 + 0.16 * wave(t, 2.115))
    murmur = 0.39 * band(t, 115, 218)
    # No recognisable speech. Filtered resonances suggest a group at a distance.
    for f0 in [127, 143, 155, 204, 214, 187, 158, 176, 168]:
        f = f0 * (1 + 0.067 * wave(t, rng.uniform(2.3, 3.34), rng.uniform(0, 6.28)))
        formants = 0.14 * sum(sweep(f * n) / np.sqrt(n) for n in [1, 2, 3, 4, 8, 9])
        murmur += (0.71 + 0.29 * wave(t, rng.uniform(1, 4))) * formants * band(t, 0.65, 3.7)
    return dict(air=air, water=water, wind=wind, forge=forge, hall=murmur)


def piano(t, hz):
    # Soft felt strikes two imperfect strings. High modes decay faster. The
    # inharmonicity coefficient widens the spacing of partials at the top.
    x = rub(t, 0, 0.0009, 0.011, 943, 2631, 0.073)
    x += 0.081 * impact(t, 0.002, OAK, 0.88)
    for i, strength in enumerate([1.0, 0.59, 0.21, 0.22, 0.083, 0.046, 0.037, 0.014, 0.018, 0.009], 1):
        mode = i * hz * np.sqrt(1 + i * i * 0.00017)
        notes = wave(t, mode) + 0.62 * wave(t, mode * 1.0017)
        x += notes * strength * env(t, 0, 0.0018 / i, 1.23 / i ** 0.71)
    return x


def string(t, hz):
    # Bow noise and staggered vibrato under a cluster of three strings.
    x = band(t, 1270, 3490) * 0.035
    for i, offset in enumerate([-0.0044, 0, 0.0057]):
        f = hz * (1 + offset + 0.0027 * wave(t, 4.89 + i * 0.82, i) + 0.0016 * wave(t, 0.64, i))
        for k in range(1, 18):
            strength = 0.74 / k ** 1.52
            x += sweep(k * f) * strength * (1 + 0.095 * wave(t, 1.14 + i * 0.649))
    return x * env(t, 0, 0.57, 3.57) * np.minimum(1, (t[-1] - t) / 1.93)


def organ(t, hz):
    # Quiet stopped flute and a slightly sharp open rank.
    rate = wave(t, 1.7)
    x = band(t, 240, 1380) * 0.032
    for k, volume in enumerate([1, 0.12, 0.39, 0.05, 0.11, 0.02, 0.03], 1):
        x += volume * wave(t, hz * k, 0.049 * rate)
        x += 0.41 * volume * wave(t, hz * k * 1.0042)
    return x * env(t, 0, 0.15, 6.1) * np.minimum(1, (t[-1] - t) / 1.3)


def crystal(t, hz):
    return impact(t, 0, [
        (hz, 1.0, 1.16), (hz * 1.002, 0.22, 1.07), (hz * 2.717, 0.31, 0.58),
        (hz * 4.71, 0.056, 0.4), (hz * 6.31, 0.036, 0.3),
    ])


def keys():
    t = time(4.42)
    d = 146.832384
    return dict(bass=string(t, d / 2), bow=string(t, 1.5 * d), pipe=organ(t, d),
                felt=piano(t, d), ivory=piano(t, d * 2), glass=crystal(t, d * 4))


def save(name, clips, stride, loop=False):
    slots = []
    for label, track in clips.items():
        # A 25 ms guard protects short attacks against transform pre-echo.
        start = round(0.025 * RATE)
        slot = np.zeros(round(RATE * stride))
        if loop:
            overlap = len(track) - len(slot)
            q = np.linspace(0, np.pi / 2, overlap)
            track[:overlap] = track[-overlap:] * np.cos(q) + track[:overlap] * np.sin(q)
            slot[:] = track[:len(slot)]
        else:
            track[-882:] *= np.linspace(1, 0, 882)
            slot[start:start + len(track)] = track
        slot = normal(slot, -3)
        if name == 'objects-short':
            # Keep the attack and the entire sampler envelope. Trim only
            # whole MP3 frames so the next impact keeps its codec phase.
            if label in ('bell', 'porcelain', 'chain'):
                frames = 0
            elif label in ('page', 'die', 'brass', 'bird'):
                frames = 15
            else:
                frames = 27
            if frames:
                slot = slot[:-1152 * frames]
                slot[-1764:-882] *= np.linspace(1, 0, 882)
                slot[-882:] = 0
        if name.startswith("spaces-"):
            # Guard one turn of the loop with its own preceding and
            # following samples. No MP3 start/end padding is played.
            guard = round(RATE * 0.08)
            slot = np.concatenate([slot[-guard:], slot, slot[:guard]])
        slots.append(slot)
    DEST.mkdir(parents=True, exist_ok=True)
    path = DEST / f'{name}.mp3'
    title = 'objects' if name == 'objects-short' else name
    subprocess.run([
        'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(RATE),
        '-ac', '1', '-i', 'pipe:0', '-codec:a', 'libmp3lame', '-q:a', '3',
        '-metadata', 'artist=Vesper', '-metadata', f'title={title}', str(path),
    ], input=np.concatenate(slots).astype("<f4").tobytes(), check=True)
    print(f"{name}   {path.stat().st_size} bytes, {sum(map(len, slots))/RATE:.3f}s total   {' '.join(clips)}")


if __name__ == '__main__':
    effects = foley()
    # Old clients have a fixed-width sampler. Keep its URL and timeline.
    save('objects', {key: track.copy() for key, track in effects.items()}, 1.25)
    save('objects-short', effects, 1.25)
    scenes = textures()
    # Preserve the full pack for cached players and older deployments.
    save('spaces', {key: track.copy() for key, track in scenes.items()}, 6, True)
    for key, track in scenes.items():
        save('spaces-' + key, {key: track}, 6, True)
    save('ivory', keys(), 4.5)
