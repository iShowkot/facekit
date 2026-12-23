// Loads the appearance model (how faces look, learned from the data) and hands it to the engine.
import meta from '../data/appearance.json';
import mesh from '../data/appearance-mesh.json';
import binUrl from '../data/appearance.bin?url';
import { setAppearance } from './face';

type Group = 'sa_m' | 'sa_f';
const COEF = meta.coef as Record<string, { mean: number[]; std: number[] }>;
let ready = false;
const waiting = new Set<() => void>();
export const appearanceReady = () => ready;
export function onAppearance(fn: () => void) { waiting.add(fn); return () => { waiting.delete(fn); }; }

const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
/** A believable mix of appearance variations for a group. Zero everywhere is the group's average. */
// Extremes are cut off: far-out mixes give harsh, unreal faces.
const mild = () => Math.max(-1.8, Math.min(1.8, gauss()));
export const sampleTex = (g: Group, spread = 1) => COEF[g].std.map((sd) => mild() * sd * spread);
export const mixTex = (parents: number[][], g: Group, spread: number) =>
  COEF[g].std.map((sd, k) => (parents[Math.floor(Math.random() * parents.length)][k] ?? 0) + gauss() * sd * spread);
export const varyTex = (tex: number[], g: Group, amount: number) => COEF[g].std.map((sd, k) => (tex[k] ?? 0) + gauss() * sd * amount);

fetch(binUrl).then((r) => r.arrayBuffer()).then((buf) => {
  const all = new Int8Array(buf), n = meta.pixels, means: Record<string, Int8Array> = {};
  (meta.groups as string[]).forEach((g, i) => { means[g] = all.subarray(i * n, (i + 1) * n); });
  setAppearance({ w: meta.w, h: meta.h, half: Int32Array.from(meta.half as number[]), means, comps: all.subarray((meta.groups as string[]).length * n),
    scale: meta.scale, meanRange: meta.meanRange, modes: meta.modes, tex: mesh.tex, mirror: mesh.mirror, tris: mesh.tris });
  ready = true;
  waiting.forEach((fn) => fn());
}).catch(() => { /* without it the engine falls back to its plain relief shading */ });
