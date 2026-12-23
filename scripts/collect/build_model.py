"""Turn the per-face measurements into the model the app ships with.

Only averages leave this script: mean shapes, the main directions in which
faces vary, and presets that are each the average of many similar faces.
No single person's measurements are written out.
"""
import json, os, sys
import numpy as np

# Each drawing line as (name, landmarks on the image-left side, their mirror partners).
# Points that sit on the midline are their own partner.
LINES = [
    ("oval",  [10, 109, 67, 103, 54, 21, 162, 127, 234, 93, 132, 58, 172, 136, 150, 149, 176, 148, 152],
              [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152]),
    ("eyeU",  [33, 246, 161, 160, 159, 158, 157, 173, 133], [263, 466, 388, 387, 386, 385, 384, 398, 362]),
    ("eyeL",  [33, 7, 163, 144, 145, 153, 154, 155, 133],   [263, 249, 390, 373, 374, 380, 381, 382, 362]),
    ("browU", [70, 63, 105, 66, 107], [300, 293, 334, 296, 336]),
    ("browL", [46, 53, 52, 65, 55],   [276, 283, 282, 295, 285]),
    ("noseM", [168, 6, 197, 195, 5, 4, 1, 19, 94, 2], [168, 6, 197, 195, 5, 4, 1, 19, 94, 2]),
    ("noseS", [45, 220, 115, 48, 64, 98, 97], [275, 440, 344, 278, 294, 327, 326]),
    ("lipOU", [61, 185, 40, 39, 37, 0],   [291, 409, 270, 269, 267, 0]),
    ("lipOL", [61, 146, 91, 181, 84, 17], [291, 375, 321, 405, 314, 17]),
    ("lipIU", [78, 191, 80, 81, 82, 13],  [308, 415, 310, 311, 312, 13]),
    ("lipIL", [78, 95, 88, 178, 87, 14],  [308, 324, 318, 402, 317, 14]),
]
FEATURES = {  # feature -> (lines, number of presets to look for, keep position relative to the eyes?)
    "face":  (["oval"], 120, True),
    "eyes":  (["eyeU", "eyeL"], 160, False),
    "brows": (["browU", "browL"], 100, False),
    "nose":  (["noseM", "noseS"], 140, False),
    "lips":  (["lipOU", "lipOL", "lipIU", "lipIL"], 140, False),
}
OFFSET, at = {}, 0
for name, left, _ in LINES:
    OFFSET[name] = (at, at + len(left)); at += len(left)
POINTS = at


def line(X, name):
    a, b = OFFSET[name]
    return X[:, a:b, :]


def measures(X):
    """Named sizes used to describe a preset in words. Returns {feature: [(low word, high word, values)]}."""
    oval, eu, el = line(X, "oval"), line(X, "eyeU"), line(X, "eyeL")
    bu, bl, nm, ns = line(X, "browU"), line(X, "browL"), line(X, "noseM"), line(X, "noseS")
    ou, ol = line(X, "lipOU"), line(X, "lipOL")
    return {
        "face": [("narrow", "wide", -oval[:, 8, 0]), ("tapered jaw", "square jaw", -oval[:, 12, 0] / -oval[:, 8, 0]),
                 ("short", "long", oval[:, 18, 1] - oval[:, 0, 1]), ("pointed chin", "broad chin", -oval[:, 15, 0])],
        "eyes": [("short", "long", eu[:, 8, 0] - eu[:, 0, 0]), ("narrow", "open", (el[:, 3:6, 1] - eu[:, 3:6, 1]).mean(1)),
                 ("downturned", "upturned", eu[:, 8, 1] - eu[:, 0, 1])],
        "brows": [("thin", "thick", (bl[:, :, 1] - bu[:, :, 1]).mean(1)), ("straight", "arched", (bu[:, [0, 4], 1].mean(1) - bu[:, 1:4, 1].min(1))),
                  ("falling", "rising", bu[:, 4, 1] - bu[:, 0, 1]), ("short", "long", bu[:, 4, 0] - bu[:, 0, 0])],
        "nose": [("narrow", "broad", -ns[:, 4, 0]), ("short", "long", nm[:, 9, 1] - nm[:, 0, 1]),
                 ("upturned tip", "low tip", nm[:, 6, 1] - nm[:, 9, 1])],
        "lips": [("small", "wide", -ou[:, 0, 0]), ("thin", "full", ol[:, 5, 1] - ou[:, 5, 1]),
                 ("thin upper", "full upper", (line(X, "lipIU")[:, 5, 1] - ou[:, 5, 1]) / (ol[:, 5, 1] - ou[:, 5, 1] + 1e-6))],
    }


def kmeans(V, k, rng, rounds=40):
    centres = V[rng.choice(len(V), k, replace=False)].copy()
    for _ in range(rounds):
        d = (V ** 2).sum(1)[:, None] - 2 * V @ centres.T + (centres ** 2).sum(1)[None]
        who = d.argmin(1)
        for j in range(k):
            m = who == j
            if m.any():
                centres[j] = V[m].mean(0)
    return centres, who


def main(src="work/measurements.npz", out="src/data/shape-model.json"):
    d = np.load(src)
    S, M = d["shapes"].astype(np.float32), d["meta"]
    # Make every face symmetric: average each side with the mirror image of the other.
    parts = []
    for _, left, right in LINES:
        parts.append((S[:, left, :] + S[:, right, :] * np.array([-1, 1], np.float32)) / 2)
    X = np.concatenate(parts, 1)
    neutral = (M[:, 6] < .35) & (M[:, 7] < .1)
    # Drop the few faces where the landmark finder clearly failed.
    dist = np.sqrt(((X - X[neutral].mean(0)) ** 2).sum((1, 2)))
    keep = neutral & (dist < dist[neutral].mean() + 4 * dist[neutral].std())
    X, M = X[keep], M[keep]
    n = len(X)
    sa, male = M[:, 2] == 1, M[:, 1] == 0
    groups = {"all": np.ones(n, bool), "m": male, "f": ~male, "sa": sa, "sa_m": sa & male, "sa_f": sa & ~male}
    r = lambda a: np.round(np.asarray(a, np.float64), 4).ravel().tolist()

    mean = X.mean(0)
    flat = (X - mean).reshape(n, -1)
    _, sing, vt = np.linalg.svd(flat, full_matrices=False)
    K = 32
    comp, std = vt[:K], sing[:K] / np.sqrt(n - 1)
    coef = flat @ comp.T
    model = {
        "source": "FairFace (Karkkainen & Joo, WACV 2021), CC BY 4.0. Measured with MediaPipe Face Landmarker.",
        "faces": int(n), "facesByGroup": {g: int(m.sum()) for g, m in groups.items()},
        "lines": [[name, len(left)] for name, left, _ in LINES],
        "mean": {g: r(X[m].mean(0)) for g, m in groups.items()},
        "pca": {"components": [r(c) for c in comp], "std": r(std), "explained": r(np.cumsum(sing[:K] ** 2) / (sing ** 2).sum()),
                "groups": {g: {"mean": r(coef[m].mean(0)), "std": r(coef[m].std(0))} for g, m in groups.items()}},
        "presets": {},
    }

    rng = np.random.default_rng(7)
    words = measures(X)
    for feat, (lines, k, absolute) in FEATURES.items():
        P = np.concatenate([line(X, l) for l in lines], 1)
        if not absolute:
            P = P - P.mean(1, keepdims=True)   # shape only: where it sits is a separate control
        V = P.reshape(n, -1)
        centres, who = kmeans(V, k, rng)
        z = [(lo, hi, (v - v.mean()) / v.std()) for lo, hi, v in words[feat]]
        found = []
        for j in range(k):
            m = who == j
            if m.sum() < 15:      # a preset must be the average of many people, never one person
                continue
            scores = sorted(((float(zz[m].mean()), lo, hi) for lo, hi, zz in z), key=lambda t: -abs(t[0]))
            tags = [("very " if abs(s) > 1.5 else "") + (hi if s > 0 else lo) for s, lo, hi in scores if abs(s) > .55][:3]
            if not tags and abs(scores[0][0]) > .25:   # nothing stands out: name the strongest lean
                tags = ["slightly " + (scores[0][2] if scores[0][0] > 0 else scores[0][1])]
            found.append({"name": ", ".join(tags) or "average", "n": int(m.sum()), "sa": int((m & sa).sum()), "p": r(V[m].mean(0))})
        # Most common among South Asian faces first.
        found.sort(key=lambda c: (-c["sa"], -c["n"]))
        model["presets"][feat] = found

    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w") as f:
        json.dump(model, f, separators=(",", ":"))
    print(json.dumps({"faces": model["faces"], "byGroup": model["facesByGroup"], "explained": model["pca"]["explained"][::4],
                      "presets": {k: len(v) for k, v in model["presets"].items()}, "bytes": os.path.getsize(out)}, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:])
