"""Sensitivity checks for tests/yaw.py. Run python tests/yaw_test.py."""
import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np

from crown_detail import compare, plate, resolved
from salon_detail import reveal
from yaw import capture_pairs, critical, measure, validate, warp


H, W, focal = 129, 193, 100


def camera(i, scale=1, pitch=0.):
    yaw = i * .004
    cr, sr = np.cos(yaw/2), np.sin(yaw/2)
    cp, sp = np.cos(pitch/2), np.sin(pitch/2)
    p = np.array([[2*focal/W, 0, 0, 0], [0, 2*focal/H, 0, 0],
                  [0, 0, -1.01, -.09], [0, 0, -1, 0]])
    return dict(angle=[sp*cr, cp*sr, -sp*sr, cp*cr], eye=[0., 1.81, 0.],
                face=[0., 0., yaw, pitch], eyeProjection=p.T.ravel().tolist(),
                room='test', w=W*scale, h=H*scale, sample=f'yaw{i}'+('ref' if scale > 1 else ''),
                pendingMaps=0, triangles=120, light=True, mirror=1, guard='16F', software=True)


def scene(i):
    # A moving grid, a smooth gradient and an intentionally moving object
    # on a plain wall. Both resolutions see the same simulation time.
    y, x = np.mgrid[:H, :W]
    a = np.where(x < 90, 94 + 55*np.sin(.91*x + i*.37), 90 + .1*y)
    a[20:45, 99+7*i:112+7*i] = 215
    return np.repeat(a[..., None], 3, axis=2).astype('f')


class AngularChecks(unittest.TestCase):
    def setUp(self):
        self.old = measure(scene(0), scene(0), camera(0), None)[1]

    def test_optical_axis_and_horizon(self):
        y, x = np.mgrid[:H, :W]
        xy = np.stack([x, y], axis=2).astype('f')
        transformed, ok = warp(camera(0), camera(1, pitch=.007), xy)
        a, b = W//2, H//2
        self.assertTrue(ok[b, a])
        np.testing.assert_allclose(transformed[b, a],
            [a - focal*np.tan(.004), b - focal*np.tan(.007)/np.cos(.004)], atol=1e-5)
        self.assertFalse(ok[b, 0])

    def test_intentional_motion(self):
        row, _ = measure(scene(1), scene(1), camera(1), self.old)
        self.assertEqual(row['flat'], 0.)
        self.assertEqual(row['rms'], 0.)
        self.assertEqual(critical(row), [])

    def test_local_colour_flicker(self):
        bad = scene(1)
        bad[66:70, 151:155, 2] += 75
        row, _ = measure(bad, scene(1), camera(1), self.old)
        self.assertLess(row['rms'], 1)
        self.assertEqual(row['peak4'][1:], [151, 66])
        self.assertTrue(any(s.startswith('peak4') for s in critical(row)))

    def test_integer_shift_and_blur(self):
        a = scene(1)
        shifted = np.roll(a, 1, axis=1)
        soft = (np.roll(a, -1, axis=1) + a + shifted)/3
        for bad in [shifted, soft]:
            row, _ = measure(bad, a, camera(1), self.old)
            self.assertIn('edge contrast', critical(row))

    def test_reveal_coordinates(self):
        row = camera(0)
        row['eye'] = [-2., 1.81, 17.6]
        row['face'][:2] = [-2., 17.6]
        mask = reveal(row)
        # Project y=.25 m on the right jamb at z=11.8, 12.0 and 12.2.
        # The centre belongs to the existing reveal, outside the repair.
        self.assertTrue(mask[91, 173])
        self.assertFalse(mask[92, 176])
        self.assertTrue(mask[93, 179])
        self.assertFalse(mask[82, 179])

    def test_crown_bands(self):
        # Stand in the Card Salon facing the far table. On the horizon
        # the crown and the plinth lie outside the narrow band of interest.
        row = camera(0, 4)
        row.update(room='cards', eye=[0., 1.81, 18.], face=[0., 18., 0., 0.])
        mask = plate(row)
        self.assertTrue(mask[278, 386])
        self.assertFalse(mask[260, 386])
        self.assertFalse(mask[289, 386])
        self.assertFalse(mask[278, 460])
        # Even a ray through the middle of the tabletop can be blocked
        # by the jamb. The wall hides the centre from four metres off axis.
        side = dict(row, eye=[4., 1.81, 18.], face=[4., 18., 0., 0.])
        self.assertFalse(plate(side)[274, 297])
        bars = np.where(np.indices(mask.shape)[0] % 2, 112., 142.).astype('f')
        target = np.repeat(bars[..., None], 3, axis=2)
        # Either exposure alone is within the absolute tolerance.
        # Alternating them on the same ray must still trigger the motion gate.
        good, prior = compare(row, target+8, target, None)
        self.assertTrue(resolved(good))
        self.assertFalse(resolved(compare(row, target-8, target, prior)[0]))
        # Muting the bar contrast also keeps pixel RMS below tolerance.
        muted = 127 + .62*(target-127)
        self.assertFalse(resolved(compare(row, muted, target, None)[0]))

    def test_target_density(self):
        with TemporaryDirectory() as root:
            def record(name, scale, offset=0):
                d = Path(root) / name
                d.mkdir()
                rows = [camera(i+offset, s) for s in (1, scale) for i in range(3)]
                for i, row in enumerate(rows):
                    row['sample'] = 'yaw' + str(i % 3) + ('ref' if i >= 3 else '')
                data = dict(layer='room', yawStep=.004, turnCount=3, referenceScale=scale,
                            samples=rows, errors=[])
                (d/'salon.json').write_text(json.dumps(data))
                return d
            lo, hi = record('two', 2), record('three', 3)
            pairs = capture_pairs(lo, 'salon', hi)
            self.assertEqual(pairs[-1][1]['w'], W*3)
            with self.assertRaises(ValueError):
                capture_pairs(hi, 'salon', lo)
            with self.assertRaises(ValueError):
                capture_pairs(lo, 'salon', record('offset', 3, 1))

    def test_reference_integrity(self):
        rows = [camera(i, scale) for scale in (1, 2) for i in range(3)]
        data = dict(layer='room', yawStep=.004, turnCount=3, referenceScale=2,
                    samples=rows, errors=[])
        validate(data)
        for key, bad in [('h', rows[-1]['h']-1), ('angle', camera(2, pitch=.005)['angle']),
                         ('eye', [0., 1.82, 0.]), ('sample', 'yaw0'), ('pendingMaps', 1)]:
            with self.subTest(key=key):
                old = rows[-1][key]
                rows[-1][key] = bad
                with self.assertRaises(ValueError):
                    validate(data)
                rows[-1][key] = old


if __name__ == '__main__':
    unittest.main()
