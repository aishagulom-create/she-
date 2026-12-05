# Generates a soft ambient chord pad used as quiet background music.
import numpy as np, soundfile as sf, sys

SR = 44100
DUR = float(sys.argv[1]) if len(sys.argv) > 1 else 116.0
BAR = 4.0  # seconds per chord
# C maj9, A min7, F maj7, G6 (Hz, mid-low register)
CHORDS = [
    [130.81, 196.00, 246.94, 293.66, 329.63],
    [110.00, 164.81, 220.00, 261.63, 329.63],
    [87.31, 174.61, 220.00, 261.63, 329.63],
    [98.00, 196.00, 246.94, 293.66, 329.63],
]
t = np.arange(int(SR * DUR)) / SR
out = np.zeros((len(t), 2))
n_bars = int(np.ceil(DUR / BAR)) + 1
for b in range(n_bars):
    start = b * BAR - 0.8
    seg = (t >= start) & (t < start + BAR + 1.6)
    tt = t[seg] - start
    env = np.minimum(1, tt / 1.2) * np.minimum(1, np.maximum(0, (BAR + 1.6 - tt) / 1.4))
    for i, f in enumerate(CHORDS[b % 4]):
        for det, pan in ((-0.6, 0.3), (0.6, 0.7)):
            ph = 2 * np.pi * (f + det) * tt
            tone = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.05 * np.sin(3 * ph)
            amp = 0.05 / (1 + i * 0.35)
            out[seg, 0] += tone * env * amp * (1 - pan)
            out[seg, 1] += tone * env * amp * pan
# slow gentle tremolo and master fades
out *= (0.85 + 0.15 * np.sin(2 * np.pi * 0.11 * t))[:, None]
fade = np.minimum(1, t / 2.5) * np.minimum(1, (DUR - t) / 3.0)
out *= fade[:, None]
out /= np.max(np.abs(out)) / 0.5
sf.write(sys.argv[2] if len(sys.argv) > 2 else 'pad.wav', out.astype(np.float32), SR)
print('ok', DUR)
