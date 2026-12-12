"""Diffuse visibility on the two sides of an articulated costume.

The assembled pose arrives over stdin. Cast a deterministic spiral of
rays about each normal. Retain the lighter hemisphere on open fabric and
closed shells alike, since the Blender sleeve winding is reversed. Limit
the ray range to contact shadows that should travel with the surface.
"""

from struct import unpack
import sys

import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh


def visibility(vertices, triangles, samples=70):
    p = np.ascontiguousarray(vertices[:, :3])
    n = np.ascontiguousarray(vertices[:, 3:])
    scene = EmbreeScene()
    mesh = TriangleMesh(scene, p[triangles])
    tangent = np.cross(n, np.eye(3, dtype="f")[np.argmin(np.abs(n), axis=1)])
    tangent /= np.maximum(.0001, np.linalg.norm(tangent, axis=1, keepdims=True))
    bitangent = np.cross(n, tangent)
    # Give each repeated surface a constant rotation, rather than random
    # shading on mirrored sleeves. Weight by the projected solid angle.
    occlusion = np.ones(len(p), dtype="f")
    for side in (-1, 1):
        shadow = np.zeros(len(p), dtype="f")
        start = p + side * n * .0012
        for i in range(samples):
            angle = 2.39996323 * i
            radius = ((i + .5) / samples) ** .5
            direction = tangent * (radius * np.cos(angle))
            direction += bitangent * (radius * np.sin(angle))
            direction += n * (side * (1 - radius * radius) ** .5)
            distance = scene.run(start, np.asarray(direction, dtype="f"), query="DISTANCE")
            shadow += .61 * np.exp(-distance * 20) + .39 * np.exp(-distance * 7)
        occlusion = np.minimum(occlusion, shadow / samples)
    # A single adjacency pass hides quantization bands on the lower lod.
    a = triangles.ravel()
    b = triangles[:, [1, 2, 0]].ravel()
    degree = np.bincount(a, minlength=len(p))
    smooth = np.bincount(a, occlusion[b], minlength=len(p)) / np.maximum(1, degree)
    return np.clip((occlusion * .78 + smooth * .22) * 1.19, 0, 1)


stream = sys.stdin.buffer
out = sys.stdout.buffer
out.write(b"VCA1")
for _ in range(16):
    header = stream.read(12)
    signature, count, index_count = unpack("<III", header)
    vertices = np.frombuffer(stream.read(count * 24), dtype="<f4").reshape((-1, 6))
    triangles = np.frombuffer(stream.read(index_count * 2), dtype="<u2").reshape((-1, 3))
    values = (visibility(vertices, triangles) * 15 + .5).astype("u1")
    if len(values) % 2:
        values = np.append(values, np.uint8(0))
    out.write(header[:8])
    out.write((values[::2] + (values[1::2] << 4)).tobytes())
