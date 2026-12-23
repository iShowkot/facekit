# Facekit

A browser tool for building a facial composite from a witness's description, for missing-person and suspect cases. It is built for South Asian faces first, starting with Bangladesh.

Faces are drawn from measurements of real faces. Facekit measured about 28,800 adult, front-facing faces in the open FairFace dataset, kept the 12,500 with a neutral expression, and turned them into averages: a face-shape model and 660 presets for face outline, eyes, brows, nose and lips. South Asian shapes come first. No photo is stored, and every preset is the average of many people, never one person.

The same face can be shown as a pencil sketch, a tonal drawing or a colour drawing. See [PLAN.md](PLAN.md) for the direction.

## Three modes

- **Build**: the officer shapes the face with presets and sliders, can lay a CCTV frame or photo under the sketch, and records how sure the witness is of each feature.
- **Witness**: the witness picks the closest of eight faces, round after round. In English or Bangla.
- **Case**: case details, the change log, password-protected case files, and export of the image, a sheet of variants or a public notice.

## Safeguards

- A composite is an approximation. Every export is labelled "Composite, not a photograph" inside the image.
- Public notices always use the sketch.
- Case data stays in the browser on the officer's machine. Nothing is sent to a server, and no case data belongs in this repository.

## Status

Early, and not yet tried on a real case. Hair, moustaches, beards and marks are drawn by rule, not measured: 21 hair and headwear options with fullness, hairline, grey and parting controls, 7 moustaches, 12 beards and 24 marks. The face data is labelled "Indian" in FairFace and stands in for South Asian faces until Bengali-specific data is added. The browser copy of a case is not encrypted; a saved case file is.

## Data and credit

Face measurements come from FairFace (Karkkainen and Joo, WACV 2021), licensed CC BY 4.0, measured with Google's MediaPipe Face Landmarker. `scripts/collect` holds the pipeline, which runs in GitHub Actions. People under 20 are left out.

## Develop

```
npm install
npm run dev
npm run build
```

Pushing to `main` builds the app and publishes it to GitHub Pages.
