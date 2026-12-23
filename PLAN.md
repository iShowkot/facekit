# Facekit plan

**The one goal:** get as near as possible to the unseen person's face. Every item below is judged by that.

A composite helps an investigation when someone who knows the person recognises them. So Facekit aims for likeness, not polish, and it never presents a composite as a photograph.

## Principles

- **Likeness first.** Head shape, proportions, hairline and the one or two features that stand out matter more than skin detail.
- **Whole face first, then correct.** The witness picks from whole faces, and the officer fixes details after.
- **Real faces set the range.** Shapes come from measurements of tens of thousands of real faces, with South Asian faces first in line.
- **No photo leaves the pipeline.** Only measurements are kept, and only averages are shipped. A preset is always the average of many people.
- **Case data stays on the officer's machine.**
- **Adults only** in the data.

## Stages

### 1. Data (done)
- Measure open face data (FairFace, CC BY 4.0) in GitHub Actions: `scripts/collect/measure.py`.
- Build the shape model and preset library: `scripts/collect/build_model.py` writes `src/data/shape-model.json`.

### 2. Engine drawn from real shapes (done)
- Face outline, eyes, brows, nose and lips are drawn from measured contours.
- Each feature can be moved, resized and tilted, so any placement can be reached.
- Hundreds of presets per feature, named in plain words, most common South Asian shapes first.
- Hair, beard and marks stay procedural for now.

### 2b. Appearance from real faces (done)
- The shading of every face comes from the averaged appearance of real faces, starting from the South Asian average, plus 48 main variations.
- `scripts/collect/appearance.py` builds it; `data/mean-faces.png` shows the averages.

### 3. Getting near the face faster (done)
- Witness rounds sample believable faces from the model and mix the picks.
- Reference image (a CCTV frame) under the sketch, with opacity, size, position and rotation.
- Variants of one face: beard, glasses, hair, older.
- Blend the faces built with several witnesses.

### 4. The record (done)
- Change log, witness confidence per feature, public notice in Bangla and English.
- Case file saved to and loaded from disk, with a password.

### 5. Later
- Bengali-specific data (Bengal-HP_RU and others, once licences are checked).
- Likeness tests: rebuild the faces of consenting people and measure the gap.
- Tablet layout.
- More hair, headwear and beard shapes.
- Trial with a working unit.

## What Facekit will not do
- Sharpen or "enhance" CCTV faces with AI. That invents features.
- Match composites against ID or photo databases.
- Show a composite without its "not a photograph" label.
