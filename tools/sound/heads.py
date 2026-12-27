"""Makes the ears in assets/ears, and src/audio/ear-kin.json which says how alike they are.

They are the SADIE II database of the University of York (Apache License 2.0, https://zenodo.org/records/12092466).
Unpack the `*_HRIR_SOFA.zip` of every subject into one folder. The browser's own ears are measured with
an impulse through a PannerNode from each direction of the grid, 2048 samples apart, the first at 4800.

    pip install numpy scipy h5py
    python3 tools/sound/heads.py <folder of sadie> <usual.json> [how many to keep]

A file has, for each direction (from 75 degrees down to straight up in steps of 15, and round clockwise in
steps of 10), the left and the right ear, and 72 tones for each: quarters of a decibel, 160 is none. After all
of them comes, for each direction, by how many times 8 microseconds the right ear is later. `heads.ts` reads it.
"""

import glob
import json
import os
import sys

import numpy as np
from scipy.signal import butter, resample_poly, sosfiltfilt

RATE = 48000
SIZE = 2048
BANDS = 72
ROUND = 36
UP = list(range(-75, 91, 15))
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")


def bark(hertz):
    return 21.4 * np.log10(1 + 0.00437 * hertz)


ROW = np.linspace(bark(200), bark(20000), BANDS)
CENTRES = (10 ** (ROW / 21.4) - 1) / 0.00437
TONES = np.fft.rfftfreq(SIZE, 1 / RATE)
# Each band is a triangle that ends at the middle of its neighbours, and is never narrower than what was measured.
SHAPE = np.maximum(0, 1 - np.abs(bark(TONES)[None, :] - ROW[:, None]) / (ROW[1] - ROW[0]))
for i, centre in enumerate(CENTRES):
    SHAPE[i] = np.maximum(SHAPE[i], np.maximum(0, 1 - np.abs(TONES - centre) / 120))
SHAPE /= SHAPE.sum(1, keepdims=True)
LOW = butter(4, 3000, "low", fs=RATE, output="sos")


def sofa(path):
    import h5py

    with h5py.File(path) as file:
        place = file["SourcePosition"][:]
        sound = file["Data.IR"][:].astype(np.float32)
        assert float(file["Data.SamplingRate"][:][0]) == RATE
    chosen = []
    for up in UP:
        ring = np.where(np.abs(place[:, 1] - min(up, 90)) < 0.6)[0]
        for k in range(ROUND):
            # They count to the left, and the game to the right.
            off = np.abs((place[ring, 0] + 10 * k + 180) % 360 - 180) if up < 90 else np.zeros(len(ring))
            assert len(ring) and off.min() < 1.5, (path, up, k)
            chosen.append(ring[np.argmin(off)])
    return sound[chosen]


def usual(path):
    both = np.array(json.load(open(path)), np.float32)
    return np.stack([both[:, 4700 + SIZE * n : 4700 + SIZE * n + 1024] for n in range(len(UP) * ROUND)])


def delay(ear):
    """Seconds until it begins: by how much it is later than the same tones would be if none of them waited."""
    log = np.log(np.abs(np.fft.fft(ear, 4 * SIZE)) + 1e-6 * np.abs(ear).max())
    half = np.fft.ifft(log).real
    half[1 : 2 * SIZE] *= 2
    half[2 * SIZE + 1 :] = 0
    first = np.fft.ifft(np.exp(np.fft.fft(half))).real[: len(ear)]
    fine, first = [resample_poly(sosfiltfilt(LOW, x), 10, 1) for x in (ear, first)]
    return (np.argmax(np.correlate(fine, first, "full")) - len(first) + 1) / 10 / RATE


def measure(sound):
    """Decibels for each direction, ear and tone, and seconds by which the right ear is later."""
    power = np.abs(np.fft.rfft(sound, SIZE)) ** 2 @ SHAPE.T
    # What is the same from everywhere belongs to the microphone and the loudspeaker, and to no direction.
    rings = np.cos(np.radians(np.repeat(UP, ROUND)))
    rings[np.repeat(UP, ROUND) == 90] = 0.03
    weight = rings / rings.sum()
    around = (power * weight[:, None, None]).sum((0, 1)) / 2
    level = 10 * np.log10(power / around + 1e-9)
    # A small loudspeaker says little down there, and a head does little.
    level *= np.interp(CENTRES, [200, 550], [0.45, 1])
    late = np.array([[delay(ear) for ear in each] for each in sound])
    apart = (late[:, 1] - late[:, 0]).reshape(len(UP), ROUND)
    # One onset that was missed must not be a jump.
    near = np.stack([np.roll(apart, k, 1) for k in (-1, 0, 1)])
    apart = np.where(np.abs(apart - np.median(near, 0)) > 6e-5, np.median(near, 0), apart)
    return level, apart.ravel(), weight


def main():
    folder, browser = sys.argv[1:3]
    keep = int(sys.argv[3]) if len(sys.argv) > 3 else 12
    heads = {"usual": measure(usual(browser))}
    paths = glob.glob(os.path.join(folder, "**", "H*_48K_24bit_256tap_FIR_SOFA.sofa"), recursive=True)
    for path in sorted(paths):
        name = os.path.basename(path).split("_")[0].lower()
        heads[name] = measure(sofa(path))
        print(name, "latest", round(1e6 * np.abs(heads[name][1]).max()), "us", "levels", *np.round(np.percentile(heads[name][0], [0, 5, 50, 95, 100]), 1))
    names = list(heads)

    def unlike(one, other):
        (a, s, weight), (b, t, _) = heads[one], heads[other]
        high = (CENTRES > 1000) & (CENTRES < 14000)
        tones = ((a - b)[:, :, high] ** 2).mean((1, 2))
        # Ten microseconds are about as plain as a decibel is.
        return float(np.sqrt((weight * (tones + ((s - t) / 2e-5) ** 2)).sum()))

    table = np.array([[unlike(a, b) for b in names] for a in names])
    # Those that are left out are always like one that stays.
    kept = [0]
    while len(kept) < min(keep, len(names)):
        gap = table[:, kept].min(1)
        best = min((np.maximum(0, np.minimum(gap, table[:, i])).sum(), i) for i in range(len(names)) if i not in kept)
        kept.append(best[1])
    kept.sort()
    out = os.path.join(HERE, "assets", "ears")
    for old in glob.glob(os.path.join(out, "*.bin")):
        os.remove(old)
    for i in kept[1:]:
        level, apart, _ = heads[names[i]]
        tones = np.clip(np.round(level * 4) + 160, 0, 255).astype(np.uint8)
        late = np.clip(np.round(apart / 8e-6), -106, 106).astype(np.int8)
        with open(os.path.join(out, names[i] + ".bin"), "wb") as file:
            file.write(tones.tobytes() + late.tobytes())
    kin = {"names": [names[i] for i in kept], "unlike": np.round(table[np.ix_(kept, kept)], 1).tolist()}
    with open(os.path.join(HERE, "src", "audio", "ear-kin.json"), "w") as file:
        json.dump(kin, file)
    print(names, np.round(table, 1), kin["names"], sep="\n")


main()
