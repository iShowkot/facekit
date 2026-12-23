# Facekit

A browser tool for building a facial composite from a witness's description, for missing-person and suspect cases. It is built for South Asian faces first, starting with Bangladesh.

Every face is generated from numbers by one engine, so there are no drawn parts. The same face can be shown as a pencil sketch, a tonal drawing or a colour drawing.

## Three modes

- **Build**: the officer shapes the face with presets and sliders, and records how sure the witness is of each feature.
- **Witness**: the witness picks the closest of eight faces, round after round. In English or Bangla.
- **Case**: case details, the change log and export.

## Safeguards

- A composite is an approximation. Every export is labelled "Composite, not a photograph" inside the image.
- Public notices always use the sketch.
- Case data stays in the browser on the officer's machine. Nothing is sent to a server, and no case data belongs in this repository.

## Status

Early. The face engine is a first prototype, each feature has only a handful of presets, and the case is stored in the browser's local storage without encryption. Do not use it on real cases yet.

## Develop

```
npm install
npm run dev
npm run build
```

Pushing to `main` builds the app and publishes it to GitHub Pages.
