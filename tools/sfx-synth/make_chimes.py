"""Synthesizes the level-up chimes into public/sounds/packs/default/.

Run from the repo root: python3 tools/sfx-synth/make_chimes.py
Needs only the Python standard library and ffmpeg (for the mp3 encode).
The output is our own work, released as CC0 like the rest of the pack.
"""
import math
import random
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

SR = 44100
OUT = Path("public/sounds/packs/default")
TAU = 2 * math.pi


def bell(freq, t, decay, vibrato=0.0):
    """A soft bell: a sine with a few fading overtones and a 4 ms attack."""
    if t < 0:
        return 0.0
    f = freq * (1 + vibrato * math.sin(TAU * 5.5 * t))
    attack = min(1.0, t / 0.004)
    return attack * (
        math.sin(TAU * f * t) * math.exp(-t / decay)
        + 0.35 * math.sin(TAU * 2 * f * t) * math.exp(-t / (decay * 0.5))
        + 0.18 * math.sin(TAU * 3.01 * f * t) * math.exp(-t / (decay * 0.3))
        + 0.08 * math.sin(TAU * 4.2 * f * t) * math.exp(-t / (decay * 0.2))
    )


def sparkles(rng, count, start, end):
    """Tiny high blips after the notes, like glitter."""
    return [(rng.uniform(start, end), rng.uniform(2600, 5200), rng.uniform(0.06, 0.14)) for _ in range(count)]


def render(length, voices, glitter):
    n = int(SR * length)
    out = []
    for i in range(n):
        t = i / SR
        s = sum(amp * bell(f, t - on, dec, vib) for on, f, dec, amp, vib in voices)
        s += sum(a * bell(f, t - on, 0.035) for on, f, a in glitter)
        out.append(s)
    # A short fade at the end, so the file never stops on a click.
    fade = int(SR * 0.05)
    for i in range(fade):
        out[n - fade + i] *= 1 - i / fade
    peak = max(abs(x) for x in out) or 1.0
    return [x / peak * 0.89 for x in out]


def write_mp3(name, samples):
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        with wave.open(tmp.name, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(b"".join(struct.pack("<h", int(x * 32767)) for x in samples))
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name, "-codec:a", "libmp3lame", "-b:a", "128k", str(OUT / name)],
            check=True,
        )
    print("wrote", OUT / name)


def creature_level_up():
    # G5 C6 E6, quick and rising. The reward screen plays it once for each creature,
    # a whole tone higher each time.
    rng = random.Random(7)
    voices = [
        (0.00, 783.99, 0.22, 0.7, 0),
        (0.07, 1046.50, 0.25, 0.8, 0),
        (0.14, 1318.51, 0.45, 1.0, 0.002),
    ]
    write_mp3("creature-level-up.mp3", render(0.95, voices, sparkles(rng, 9, 0.16, 0.6)))


def player_level_up():
    # C5 E5 G5, then a ringing C major chord with a low root, timed to the stamp slam.
    rng = random.Random(11)
    chord = 0.30
    voices = [
        (0.00, 523.25, 0.18, 0.6, 0),
        (0.08, 659.25, 0.18, 0.6, 0),
        (0.16, 783.99, 0.20, 0.7, 0),
        (chord, 261.63, 1.00, 0.45, 0),
        (chord, 523.25, 0.90, 0.6, 0.003),
        (chord, 659.25, 0.90, 0.5, 0.003),
        (chord, 783.99, 0.90, 0.5, 0.003),
        (chord, 1046.50, 0.80, 0.7, 0.003),
    ]
    write_mp3("level-up.mp3", render(1.9, voices, sparkles(rng, 16, chord, 1.2)))


if __name__ == "__main__":
    creature_level_up()
    player_level_up()
