// Works on face shapes using the model built from open face data (see scripts/collect).
import model from '../data/shape-model.json';
import type { Shape } from './face';

export type Feature = 'face' | 'eyes' | 'brows' | 'nose' | 'lips';
export type Group = 'all' | 'm' | 'f' | 'sa' | 'sa_m' | 'sa_f';
export interface Preset { name: string; n: number; sa: number; p: number[] }
/** Corrections on top of a shape. Every value runs 0 to 1 and 0.5 means "as measured". */
export type Adjust = Record<string, number>;

const LINES = model.lines as [string, number][];
const START: Record<string, number> = {};
{ let at = 0; for (const [name, n] of LINES) { START[name] = at; at += n; } }
const COUNT: Record<string, number> = Object.fromEntries(LINES);
const FEATURE_LINES: Record<Feature, string[]> = { face: ['oval'], eyes: ['eyeU', 'eyeL'], brows: ['browU', 'browL'], nose: ['noseM', 'noseS'], lips: ['lipOU', 'lipOL', 'lipIU', 'lipIL'] };
/** Point numbers that make up a feature. */
const points = (f: Feature) => FEATURE_LINES[f].flatMap((l) => Array.from({ length: COUNT[l] }, (_, k) => START[l] + k));

const PCA = model.pca as { components: number[][]; std: number[]; groups: Record<Group, { mean: number[]; std: number[] }> };
export const MODES = PCA.components.length;
export const PRESETS = model.presets as Record<Feature, Preset[]>;
export const DATA = { faces: model.faces as number, southAsian: (model.facesByGroup as Record<string, number>).sa, source: model.source as string };
export const meanShape = (g: Group): Shape => (model.mean as Record<Group, number[]>)[g].slice();

const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };

/** A believable random face for a group, as mode weights. Spread 1 matches how real faces vary. */
export function sampleCode(g: Group, spread = 1): number[] {
  const d = PCA.groups[g];
  return d.mean.map((m, k) => m + gauss() * d.std[k] * spread);
}
/** Mix parents mode by mode and add a little variation. */
export function mixCodes(parents: number[][], spread: number): number[] {
  return PCA.std.map((sd, k) => parents[Math.floor(Math.random() * parents.length)][k] + gauss() * sd * spread);
}
export function shapeFromCode(code: number[]): Shape {
  const s = (model.mean as Record<Group, number[]>).all.slice();
  code.forEach((c, k) => { const comp = PCA.components[k]; for (let i = 0; i < s.length; i++) s[i] += c * comp[i]; });
  return s;
}
export function codeFromShape(shape: Shape): number[] {
  const mean = (model.mean as Record<Group, number[]>).all;
  return PCA.components.map((comp) => comp.reduce((a, v, i) => a + v * (shape[i] - mean[i]), 0));
}
/** Nudge a shape in a random believable direction. */
export function vary(shape: Shape, amount: number): Shape {
  const s = shape.slice();
  PCA.components.forEach((comp, k) => { const c = gauss() * PCA.std[k] * amount; for (let i = 0; i < s.length; i++) s[i] += c * comp[i]; });
  return s;
}

function centre(shape: Shape, idx: number[]): [number, number] {
  let x = 0, y = 0;
  for (const i of idx) { x += shape[i * 2]; y += shape[i * 2 + 1]; }
  return [x / idx.length, y / idx.length];
}

/** Put a preset's shape where the feature currently sits. The face outline is placed as measured. */
export function applyPreset(shape: Shape, f: Feature, preset: Preset): Shape {
  const s = shape.slice(), idx = points(f);
  let [ox, oy] = f === 'face' ? [0, 0] : centre(shape, idx);
  // The nose and lips straddle the midline: line their middle point up with x = 0.
  if (f === 'nose') ox = -preset.p[0];
  if (f === 'lips') ox = -preset.p[10];
  idx.forEach((i, k) => { s[i * 2] = preset.p[k * 2] + ox; s[i * 2 + 1] = preset.p[k * 2 + 1] + oy; });
  recentreMidline(s);
  return s;
}
const MIDLINE = [START.oval, START.oval + 18, ...Array.from({ length: 10 }, (_, k) => START.noseM + k), START.lipOU + 5, START.lipOL + 5, START.lipIU + 5, START.lipIL + 5];
function recentreMidline(s: Shape) { for (const i of MIDLINE) s[i * 2] = 0; }

const span = (v: number | undefined, lo: number, hi: number) => { const t = v ?? .5; return t < .5 ? lo + (1 - lo) * (t / .5) : 1 + (hi - 1) * ((t - .5) / .5); };
const shift = (v: number | undefined, range: number) => ((v ?? .5) - .5) * 2 * range;

/** The sliders each feature offers: [key, label]. */
export const CONTROLS: Record<Feature, [string, string][]> = {
  face: [['faceWidth', 'Width'], ['faceLength', 'Length'], ['jaw', 'Jaw'], ['forehead', 'Forehead']],
  eyes: [['eyeSize', 'Size'], ['eyeOpen', 'Opening'], ['eyeGap', 'Spacing'], ['eyeY', 'Height'], ['eyeTilt', 'Tilt']],
  brows: [['browY', 'Height'], ['browGap', 'Spacing'], ['browTilt', 'Tilt'], ['browThick', 'Thickness'], ['browLength', 'Length']],
  nose: [['noseWidth', 'Width'], ['noseLength', 'Length']],
  lips: [['lipWidth', 'Width'], ['lipFull', 'Fullness'], ['lipY', 'Height']],
};

function transform(s: Shape, idx: number[], o: { sx?: number; sy?: number; dx?: number; dy?: number; rot?: number; about?: [number, number] }) {
  const [cx, cy] = o.about ?? centre(s, idx), cos = Math.cos(o.rot ?? 0), sin = Math.sin(o.rot ?? 0);
  for (const i of idx) {
    const x = (s[i * 2] - cx) * (o.sx ?? 1), y = (s[i * 2 + 1] - cy) * (o.sy ?? 1);
    s[i * 2] = cx + x * cos - y * sin + (o.dx ?? 0);
    s[i * 2 + 1] = cy + x * sin + y * cos + (o.dy ?? 0);
  }
}

/** The shape to draw: the base shape with the officer's corrections applied. */
export function adjusted(base: Shape, a: Adjust): Shape {
  const s = base.slice();
  const oval = points('face');
  for (const i of oval) {
    const y = s[i * 2 + 1];
    s[i * 2] *= span(a.faceWidth, .86, 1.14);
    if (y > .9) s[i * 2] *= 1 + (span(a.jaw, .8, 1.2) - 1) * Math.min(1, (y - .9) / .5);   // below the mouth
    if (y > 0) s[i * 2 + 1] = y * span(a.faceLength, .88, 1.12);
    else s[i * 2 + 1] = y * span(a.forehead, .78, 1.22);
  }
  const eyes = points('eyes'), eyeSize = span(a.eyeSize, .8, 1.25);
  transform(s, eyes, { sx: eyeSize, sy: eyeSize * span(a.eyeOpen, .6, 1.5), dx: -shift(a.eyeGap, .09), dy: -shift(a.eyeY, .08), rot: shift(a.eyeTilt, .17) });
  const brows = points('brows');
  const mid = brows.slice(0, 5).map((u, k) => (s[u * 2 + 1] + s[brows[5 + k] * 2 + 1]) / 2), thick = span(a.browThick, .5, 1.8);
  brows.forEach((i, k) => { s[i * 2 + 1] = mid[k % 5] + (s[i * 2 + 1] - mid[k % 5]) * thick; });
  transform(s, brows, { sx: span(a.browLength, .85, 1.2), dx: -shift(a.browGap, .08), dy: -shift(a.browY, .12), rot: shift(a.browTilt, .21) });
  const nose = points('nose'), top = s[START.noseM * 2 + 1];
  transform(s, nose, { sx: span(a.noseWidth, .75, 1.35), sy: span(a.noseLength, .85, 1.18), about: [0, top] });
  transform(s, points('lips'), { sx: span(a.lipWidth, .8, 1.25), sy: span(a.lipFull, .6, 1.6), dy: -shift(a.lipY, .1), about: [0, centre(s, points('lips'))[1]] });
  recentreMidline(s);
  return s;
}
