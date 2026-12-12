"""Exercise the measurement, including failures too small for frame averages."""
from unittest import TestCase, main
import numpy as np
from PIL import Image, ImageFilter
from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from sightline import stats, critical, hot_patch, run


class Sensitivity(TestCase):
    def setUp(self):
        # Deliberately odd dimensions and a deterministic band of fine detail.
        y, x = np.indices((275, 433))
        grey = np.uint8(64 + (x + 2*y) % 78 + (x % 7 == 0) * 51)
        self.data = np.repeat(grey[:, :, None], 3, axis=2)
        self.image = Image.fromarray(self.data)

    def check(self, candidate):
        return stats(self.image, candidate, (0, 0, *self.image.size))

    def test_no_change(self):
        self.assertFalse(critical(self.check(self.image.copy())))

    def test_thin_light_on_right_boundary(self):
        a = self.data.copy()
        a[-6:, -1:, :] = 255
        row = self.check(Image.fromarray(a))
        self.assertGreater(row['structure8'], .99)
        self.assertIn("patch", critical(row))

    def test_colour_only_blink(self):
        a = self.data.copy()
        a[11:19, 13:21] = self.data[11:19, 13:21] + np.array([47, -24, 0])
        row = self.check(Image.fromarray(a))
        self.assertLess(row["luma_mae"], .002)
        self.assertAlmostEqual(row["peak8"], 47)
        self.assertEqual((row["left"], row["top"]), (13, 11))
        self.assertIn("patch", critical(row))

    def test_blur_and_raster_scale(self):
        for test in (self.image.filter(ImageFilter.GaussianBlur(.75)),
                     self.image.resize((216, 137)).resize(self.image.size)):
            self.assertIn("detail", critical(self.check(test)))

    def test_dim_and_frozen_frame(self):
        shift = self.check(Image.fromarray(np.roll(self.data, 1, axis=1)))
        self.assertIn("structure", critical(shift))
        dim = self.check(Image.fromarray(self.data - 2))
        self.assertIn("illumination", critical(dim))

    def test_invalid_reports_are_rejected(self):
        with TemporaryDirectory() as folder, redirect_stdout(StringIO()):
            d = Path(folder)
            frames = []
            for sample in ("rest", "turn", "settled", "end", "stop"):
                self.image.save(d / ("test-" + sample + ".png"))
                frames.append(dict(sample=sample, w=433, h=275, room="test", face=[1],
                                   eye=[1], angle=[1], eyeProjection=[1], triangles=1,
                                   pendingMaps=0, software=False, adaptive=True,
                                   light=True, guard="16F", mirror=1))
            def grade(**kw):
                metadata = dict(errors=[], samples=frames, quality="auto", pressure=True)
                (d / "test.json").write_text(json.dumps(metadata))
                return run(d, "test", True, False, True, **kw)

            self.assertEqual(grade(minimum=(433, 275)), [])
            with self.assertRaisesRegex(ValueError, "below required"):
                grade(minimum=(434, 275))
            with self.assertRaisesRegex(ValueError, "sequence is missing"):
                grade(require_sweep=True)
            for key, defect in [("software", True), ("eye", [0]), ("pendingMaps", 1),
                                ("triangles", 0), ("adaptive", False), ("w", 434)]:
                saved = frames[1][key]
                frames[1][key] = defect
                with self.subTest(key=key), self.assertRaises(ValueError):
                    grade()
                frames[1][key] = saved
            frames[1]["light"] = False
            self.assertIn(("turn", "missing indirect light"), grade())
            frames[1]["light"] = True
            photo = self.image.convert("RGBA")
            photo.putpixel((200, 100), (0, 0, 0, 0))
            photo.save(d / "test-turn.png")
            with self.assertRaisesRegex(ValueError, "incomplete drawing"):
                grade()

    def test_small_crop(self):
        self.assertEqual(hot_patch(np.ones((3, 5)), 8), (1., 0, 0))


if __name__ == "__main__":
    main()
