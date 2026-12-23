"""Measure faces in the FairFace dataset.

For every adult, near-frontal face this stores the positions of 478 face
landmarks, lined up so the eyes always sit in the same place. Photos are read,
measured and thrown away: none are saved, and nothing here identifies anyone.

FairFace: Karkkainen & Joo, WACV 2021, CC BY 4.0, https://github.com/joojs/fairface
"""
import argparse, glob, io, json, math, os, time, urllib.request
import numpy as np
import pyarrow.parquet as pq
from PIL import Image
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision
from huggingface_hub import snapshot_download

MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task"
AGES = ["0-2", "3-9", "10-19", "20-29", "30-39", "40-49", "50-59", "60-69", "70+"]
GENDERS = ["Male", "Female"]
RACES = ["East Asian", "Indian", "Black", "White", "Middle Eastern", "Latino_Hispanic", "Southeast Asian"]
ADULT_FROM = 3          # index into AGES: skip everyone under 20
MAX_TURN = 15.0         # degrees of head turn, nod or tilt still counted as frontal
L_EYE, R_EYE = (33, 133), (362, 263)


def label(value, names):
    """FairFace labels arrive as class numbers or as text, depending on the copy."""
    if isinstance(value, (int, np.integer)):
        return int(value)
    text = str(value).replace("more than 70", "70+")
    return names.index(text) if text in names else -1


def angles(m):
    """Head rotation in degrees from MediaPipe's 4x4 face transform."""
    r = np.asarray(m)[:3, :3]
    sy = math.hypot(r[0, 0], r[1, 0])
    return [math.degrees(a) for a in (math.atan2(r[2, 1], r[2, 2]), math.atan2(-r[2, 0], sy), math.atan2(r[1, 0], r[0, 0]))]


def align(pts):
    """Rotate, scale and move the landmarks so the eye centres land on (-0.5, 0) and (0.5, 0)."""
    a, b = pts[list(L_EYE)].mean(0), pts[list(R_EYE)].mean(0)
    d = b - a
    dist = float(np.hypot(*d))
    c, s = d[0] / dist, d[1] / dist
    rot = np.array([[c, s], [-s, c]])
    return ((pts - (a + b) / 2) @ rot.T) / dist, dist


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0, help="stop after reading this many photos (0 = all)")
    ap.add_argument("--out", default="work/measurements.npz")
    ap.add_argument("--summary", default="data/collection-summary.json")
    args = ap.parse_args()
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    os.makedirs(os.path.dirname(args.summary), exist_ok=True)

    model = "work/face_landmarker.task"
    if not os.path.exists(model):
        urllib.request.urlretrieve(MODEL_URL, model)
    detector = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=model), num_faces=1,
        output_face_blendshapes=True, output_facial_transformation_matrixes=True))

    folder = snapshot_download("HuggingFaceM4/FairFace", repo_type="dataset", allow_patterns=["1.25/*"])
    files = sorted(glob.glob(os.path.join(folder, "1.25", "*.parquet")))
    print("parquet files:", [os.path.basename(f) for f in files], flush=True)

    shapes, depth, meta = [], [], []
    seen = dict(read=0, minors=0, no_face=0, turned=0, small=0, kept=0)
    start = time.time()
    for path in files:
        pf = pq.ParquetFile(path)
        for batch in pf.iter_batches(batch_size=256):
            for row in batch.to_pylist():
                if args.limit and seen["read"] >= args.limit:
                    break
                seen["read"] += 1
                age, gender, race = label(row["age"], AGES), label(row["gender"], GENDERS), label(row["race"], RACES)
                if age < ADULT_FROM:
                    seen["minors"] += 1
                    continue
                rgb = np.asarray(Image.open(io.BytesIO(row["image"]["bytes"])).convert("RGB"))
                h, w = rgb.shape[:2]
                res = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
                if not res.face_landmarks:
                    seen["no_face"] += 1
                    continue
                turn = angles(res.facial_transformation_matrixes[0])
                if max(abs(t) for t in turn) > MAX_TURN:
                    seen["turned"] += 1
                    continue
                lm = res.face_landmarks[0]
                pts = np.array([[p.x * w, p.y * h] for p in lm], dtype=np.float64)
                flat, eye_px = align(pts)
                if eye_px < 40:   # too few pixels between the eyes to measure well
                    seen["small"] += 1
                    continue
                blend = {c.category_name: c.score for c in res.face_blendshapes[0]}
                smile = (blend.get("mouthSmileLeft", 0) + blend.get("mouthSmileRight", 0)) / 2
                shapes.append(flat.astype(np.float16))
                depth.append((np.array([p.z for p in lm]) * w / eye_px).astype(np.float16))
                meta.append([age, gender, race, *turn, smile, blend.get("jawOpen", 0), eye_px])
                seen["kept"] += 1
                if seen["read"] % 5000 == 0:
                    print(seen, f"{time.time() - start:.0f}s", flush=True)
            if args.limit and seen["read"] >= args.limit:
                break

    meta = np.array(meta, dtype=np.float32).reshape(-1, 9)
    np.savez_compressed(args.out, shapes=np.array(shapes), depth=np.array(depth), meta=meta,
                        columns=np.array(["age", "gender", "race", "pitch", "yaw", "roll", "smile", "jaw_open", "eye_px"]))

    def count(col, names):
        return {n: int((meta[:, col] == i).sum()) for i, n in enumerate(names)}
    neutral = (meta[:, 6] < .35) & (meta[:, 7] < .1) if len(meta) else np.array([], bool)
    summary = dict(source="FairFace (CC BY 4.0), padding 1.25", seen=seen, seconds=round(time.time() - start),
                   kept_by_group=count(2, RACES), kept_by_gender=count(1, GENDERS), kept_by_age=count(0, AGES),
                   neutral_expression=int(neutral.sum()),
                   neutral_by_group={n: int((neutral & (meta[:, 2] == i)).sum()) for i, n in enumerate(RACES)})
    with open(args.summary, "w") as f:
        json.dump(summary, f, indent=2)
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
