"""Learn how faces look, not just where their features sit.

Every adult, front-facing, neutral face is warped so its landmarks sit on the
average positions, then the grey values are averaged and their main variations
found. That keeps eyelids, nose forms, lips and relief as they are in real faces.
Only averages and blends of thousands of faces are written out.
"""
import glob, io, json, os, sys
import numpy as np, cv2
import pyarrow.parquet as pq
from PIL import Image
from scipy.spatial import Delaunay
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision
from huggingface_hub import snapshot_download
sys.path.insert(0, os.path.dirname(__file__))
from measure import AGES, GENDERS, RACES, ADULT_FROM, MAX_TURN, label, angles, align

W, H, PX, CX, CY = 160, 200, 45.6, 80.0, 91.0   # texture size; pixels per eye distance; where the eye midpoint sits


def warp_plan(target):
    """For every texture pixel inside the face: which triangle it is in, and its weights there."""
    tri = Delaunay(target)
    gx, gy = np.meshgrid(np.arange(W, dtype=np.float64), np.arange(H, dtype=np.float64))
    grid = np.stack([gx.ravel(), gy.ravel()], 1)
    simplex = tri.find_simplex(grid)
    inside = simplex >= 0
    t = tri.transform[simplex[inside]]
    b = np.einsum("nij,nj->ni", t[:, :2], grid[inside] - t[:, 2])
    bary = np.concatenate([b, 1 - b.sum(1, keepdims=True)], 1).astype(np.float32)
    return tri.simplices[simplex[inside]], bary, inside.reshape(H, W)


def warp(img, pts, corners, bary, inside):
    """Pull the photo's pixels onto the average face layout."""
    src = (pts[corners] * bary[:, :, None]).sum(1).astype(np.float32)
    mx, my = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
    mx[inside], my[inside] = src[:, 0], src[:, 1]
    return cv2.remap(img, mx, my, cv2.INTER_LINEAR)


def main():
    d = np.load("work/measurements.npz")
    M = d["meta"]
    neutral = (M[:, 6] < .35) & (M[:, 7] < .1)
    mean = d["shapes"][neutral].astype(np.float32).mean(0)
    target = mean * PX + np.array([CX, CY], np.float32)
    corners, bary, inside = warp_plan(target.astype(np.float64))
    half = inside[:, : W // 2] & inside[:, ::-1][:, : W // 2]      # left-half pixels inside the face on both sides
    print("pixels in the half face:", int(half.sum()), flush=True)

    detector = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path="work/face_landmarker.task"), num_faces=1,
        output_face_blendshapes=True, output_facial_transformation_matrixes=True))
    folder = snapshot_download("HuggingFaceM4/FairFace", repo_type="dataset", allow_patterns=["1.25/*"])
    rows, tags = [], []
    colour = {g: [np.zeros((H, W, 3)), 0] for g in ("sa_m", "sa_f")}
    for path in sorted(glob.glob(os.path.join(folder, "1.25", "*.parquet"))):
        for batch in pq.ParquetFile(path).iter_batches(batch_size=256):
            for row in batch.to_pylist():
                age, gender, race = label(row["age"], AGES), label(row["gender"], GENDERS), label(row["race"], RACES)
                if age < ADULT_FROM:
                    continue
                rgb = np.ascontiguousarray(np.asarray(Image.open(io.BytesIO(row["image"]["bytes"])).convert("RGB")))
                h, w = rgb.shape[:2]
                res = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
                if not res.face_landmarks or max(abs(t) for t in angles(res.facial_transformation_matrixes[0])) > MAX_TURN:
                    continue
                blend = {c.category_name: c.score for c in res.face_blendshapes[0]}
                if (blend.get("mouthSmileLeft", 0) + blend.get("mouthSmileRight", 0)) / 2 >= .35 or blend.get("jawOpen", 0) >= .1:
                    continue
                pts = np.array([[p.x * w, p.y * h] for p in res.face_landmarks[0]], np.float32)
                if align(pts.astype(np.float64))[1] < 40:
                    continue
                g = warp(cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY).astype(np.float32), pts, corners, bary, inside)
                g = (g - g[inside].mean()) / (g[inside].std() + 1e-6)     # even out exposure and skin tone
                g = (g + g[:, ::-1]) / 2                                   # and the side the light came from
                rows.append(g[:, : W // 2][half].astype(np.float16))
                tags.append((gender, race))
                key = ("sa_m" if gender == 0 else "sa_f") if race == 1 else None
                if key:
                    c = warp(rgb.astype(np.float32), pts, corners, bary, inside)
                    colour[key][0] += (c + c[:, ::-1]) / 2; colour[key][1] += 1
                if len(rows) % 2000 == 0:
                    print("faces:", len(rows), flush=True)

    X = np.array(rows, np.float32); tags = np.array(tags)
    sa, male = tags[:, 1] == 1, tags[:, 0] == 0
    groups = {"all": np.ones(len(X), bool), "m": male, "f": ~male, "sa": sa, "sa_m": sa & male, "sa_f": sa & ~male}
    means = {g: X[m].mean(0) for g, m in groups.items()}

    def picture(vec):
        full = np.zeros((H, W), np.float32); left = np.zeros((H, W // 2), np.float32)
        left[half] = vec; full[:, : W // 2] = left; full[:, W // 2:] = left[:, ::-1]
        return full
    os.makedirs("data", exist_ok=True); os.makedirs("src/data", exist_ok=True)
    tiles = [np.clip(150 + 55 * picture(means[g]), 0, 255) for g in ("sa_m", "sa_f", "m", "f")]
    grey = cv2.cvtColor(np.concatenate(tiles, 1).astype(np.uint8), cv2.COLOR_GRAY2BGR)
    col = np.concatenate([cv2.cvtColor((colour[g][0] / max(1, colour[g][1])).astype(np.uint8), cv2.COLOR_RGB2BGR) for g in ("sa_m", "sa_f")], 1)
    sheet = np.concatenate([grey, np.pad(col, ((0, 0), (0, grey.shape[1] - col.shape[1]), (0, 0)), constant_values=255)], 0)
    cv2.imwrite("data/mean-faces.png", cv2.resize(sheet, None, fx=3, fy=3, interpolation=cv2.INTER_CUBIC))

    # Main variations in appearance, around the all-faces mean.
    from sklearn.utils.extmath import randomized_svd
    K = 48
    Xc = X - means["all"]
    _, sing, vt = randomized_svd(Xc, K, random_state=3)
    coef = Xc @ vt.T
    scale = np.abs(vt).max(1)
    comps = np.round(vt / scale[:, None] * 127).astype(np.int8)
    mean8 = {g: np.round(np.clip(v, -4, 4) / 4 * 127).astype(np.int8) for g, v in means.items()}
    with open("src/data/appearance.bin", "wb") as f:
        for g in groups:
            f.write(mean8[g].tobytes())
        f.write(comps.tobytes())
    r = lambda a: np.round(np.asarray(a, np.float64), 4).ravel().tolist()
    skin = {g: r((colour[g][0] / max(1, colour[g][1]))[inside].mean(0)) for g in colour}
    meta = {"w": W, "h": H, "px": PX, "cx": CX, "cy": CY, "faces": int(len(X)), "byGroup": {g: int(m.sum()) for g, m in groups.items()},
            "pixels": int(half.sum()), "half": np.flatnonzero(half.ravel()).tolist(), "groups": list(groups), "modes": K, "meanRange": 4,
            "scale": r(scale), "target": r(target), "triangles": Delaunay(target.astype(np.float64)).simplices.ravel().tolist(), "skin": skin,
            "explained": r(np.cumsum(sing ** 2) / (Xc ** 2).sum()),
            "coef": {g: {"mean": r(coef[m].mean(0)), "std": r(coef[m].std(0))} for g, m in groups.items()}}
    with open("src/data/appearance.json", "w") as f:
        json.dump(meta, f, separators=(",", ":"))
    print(json.dumps({"faces": meta["faces"], "byGroup": meta["byGroup"], "pixels": meta["pixels"], "explained": meta["explained"][::8], "skin": skin}))


if __name__ == "__main__":
    main()
