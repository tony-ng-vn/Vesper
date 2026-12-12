"""Read the in-game hints and record one opt-in English line per resident."""
import json
import os
from pathlib import Path
import subprocess
import tempfile

from kokoro_onnx import Kokoro
import numpy as np
import onnxruntime as ort


VOICES = {
    "Mara": ("af_heart", .95),
    "Silas": ("bm_george", .96),
    "Rook": ("am_onyx", .97),
    "Iris": ("bf_emma", 1.00),
    "Juno": ("af_bella", .98),
    "Sable": ("bf_lily", .97),
    "Noor": ("af_sarah", .98),
    "Sol": ("am_michael", .96),
    "Perrin": ("bm_fable", .96),
    "Edda": ("bf_isabella", .97),
    "Mercer": ("bm_daniel", 1.00),
    "Iona": ("af_nicole", 1.02),
}


def record():
    roster = json.loads(subprocess.check_output([
        "node", "--input-type=module", "-e",
        "import { residents } from './public/plan.js';console.log(JSON.stringify(residents))",
    ]))
    if set(VOICES) != {r["name"] for r in roster}:
        raise ValueError("Update the voice list to match public/plan.js")
    folder = Path(os.environ["STUDIO"]) / "voice"
    options = ort.SessionOptions()
    options.intra_op_num_threads = options.inter_op_num_threads = 1
    options.add_session_config_entry("session.intra_op.allow_spinning", "0")
    model = ort.InferenceSession(
        str(folder / "kokoro-v1.0.int8.onnx"), sess_options=options,
        providers=["CPUExecutionProvider"],
    )
    engine = Kokoro.from_session(model, str(folder / "voices-v1.0.bin"))
    destination = Path("public/materials/voices")
    destination.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=destination.parent) as workspace:
        for resident in roster:
            name, hint = resident["name"], resident["hint"]
            voice, speed = VOICES[name]
            lang = "en-gb" if voice.startswith("b") else "en-us"
            text = hint.replace("175", "one hundred and seventy-five")
            samples, sr = engine.create(text, voice=voice, speed=speed, lang=lang)
            if not np.isfinite(samples).all() or not 2 <= len(samples)/sr <= 13:
                raise ValueError("Unexpected output for " + name)
            # Ease the edges before normalization. The original caption in ID3
            # lets the release check catch a stale recording after a text edit.
            n = int(sr * .012)
            samples[:n] *= np.linspace(0,1,n)
            samples[-n:] *= np.linspace(1,0,n)
            target = Path(workspace) / (resident["id"] + ".mp3")
            subprocess.run([
                "ffmpeg", "-loglevel", "error", "-threads", "1", "-filter_threads", "1",
                "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "pipe:0",
                "-af", "highpass=f=72,loudnorm=I=-18:LRA=7:TP=-2.5,aresample=24000",
                "-c:a", "libmp3lame", "-b:a", "64k", "-id3v2_version", "4",
                "-metadata", "title=" + hint, "-metadata", "artist=Vesper · " + name,
                str(target),
            ], input=samples.astype("<f4").tobytes(), check=True)
            print(name, round(len(samples)/sr,2), target.stat().st_size,flush=True)
        for target in Path(workspace).glob("*.mp3"):
            target.replace(destination / target.name)


if __name__ == "__main__":
    record()
