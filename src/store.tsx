import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import type { Face, Look, Shape, Stage } from './engine/face';
import { mixTex, sampleTex } from './engine/appearance';
import { adjusted, meanShape, mixCodes, sampleCode, shapeFromCode, type Adjust } from './engine/shape';

type Group = 'sa_m' | 'sa_f';

export type Mode = 'build' | 'witness' | 'case';
export type Sure = 'Guessing' | 'Fairly' | 'Certain';
export type Who = 'officer' | 'witness';
/** The face being built: a measured outline, the officer's corrections, and how it is drawn. */
export interface Sketch { shape: Shape; adj: Adjust; look: Look }
export interface LogEntry { t: number; what: string; who: Who; sketch: Sketch }
/** A face offered to the witness, kept as weights on the model's modes. */
export interface Candidate { code: number[]; tex: number[]; seed: number }
/** A photo or CCTV frame shown under the sketch. Sizes and offsets are relative to the sheet. */
export interface Reference { src: string; show: boolean; opacity: number; size: number; rot: number; x: number; y: number }

export interface State {
  theme: 'light' | 'dark';
  lang: 'en' | 'bn';
  mode: Mode;
  stage: Stage;
  sketch: Sketch;
  past: Sketch[];
  future: Sketch[];
  version: number;
  /** Preset currently chosen in each feature category, if any. */
  picked: Record<string, string>;
  /** How sure the witness is of each feature category. */
  sure: Record<string, Sure>;
  log: LogEntry[];
  caseId: string;
  kind: string;
  sex: 'male' | 'female';
  witness: string;
  description: string;
  contact: string;
  confirmed: boolean;
  round: number;
  close: number;
  pool: Candidate[];
  chosen: number[];
  ref: Reference | null;
  lastKey?: string;
  lastT: number;
}

export type Action =
  | { type: 'set'; patch: Partial<State> }
  | { type: 'put'; shape?: Shape; adj?: Adjust; freshAdj?: boolean; look?: Partial<Look>; what: string; key?: string; who?: Who; extra?: Partial<State> }
  | { type: 'note'; what: string; who?: Who; extra?: Partial<State> }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'load'; state: Partial<State> }
  | { type: 'reset' };

export const faceOf = (k: Sketch): Face => ({ ...k.look, shape: adjusted(k.shape, k.adj) });
/** Which part of the data a case draws on. South Asian faces, split by sex. */
export const groupOf = (s: Pick<State, 'sex'>): Group => (s.sex === 'female' ? 'sa_f' : 'sa_m');
const newSeed = () => 10 + Math.floor(Math.random() * 900);

export const freshPool = (g: Group): Candidate[] => Array.from({ length: 8 }, () => ({ code: sampleCode(g, 1.15), tex: sampleTex(g, .45), seed: newSeed() }));
/** Keep the picked faces and fill the rest with mixes of them. */
export const breed = (parents: Candidate[], g: Group, spread: number): Candidate[] =>
  Array.from({ length: 8 }, (_, i) => parents[i] ?? { code: mixCodes(parents.map((p) => p.code), spread), tex: mixTex(parents.map((p) => p.tex ?? []), g, spread * .4), seed: newSeed() });
export const candidateFace = (c: Candidate, look: Look): Face => ({ ...look, seed: c.seed, tex: c.tex ?? [], shape: shapeFromCode(c.code) });

const START_LOOK: Look = { cheek: .55, lid: .3, browDark: .68, bridge: .68, group: 'sa_m', tex: [], age: .3, hair: 1, beard: 0, mole: false, scar: false, glasses: false, seed: 7 };
const fresh = (): State => ({
  theme: 'light', lang: 'en', mode: 'build', stage: 'sketch', sketch: { shape: meanShape('sa_m'), adj: {}, look: START_LOOK },
  past: [], future: [], version: 1, picked: {}, sure: {}, log: [], caseId: '', kind: 'Missing person', sex: 'male', witness: '',
  description: '', contact: '', confirmed: false, round: 1, close: 5, pool: freshPool('sa_m'), chosen: [], ref: null, lastT: 0,
});

function reduce(s: State, a: Action): State {
  switch (a.type) {
    case 'set': return { ...s, ...a.patch };
    case 'put': {
      // Rapid changes to the same control (a slider drag) count as one step.
      const now = Date.now(), same = a.key !== undefined && a.key === s.lastKey && now - s.lastT < 1500;
      const sketch: Sketch = {
        shape: a.shape ?? s.sketch.shape,
        adj: a.freshAdj ? { ...a.adj } : a.adj ? { ...s.sketch.adj, ...a.adj } : s.sketch.adj,
        look: a.look ? { ...s.sketch.look, ...a.look } : s.sketch.look,
      };
      const entry: LogEntry = { t: now, what: a.what, who: a.who ?? 'officer', sketch };
      return {
        ...s, ...a.extra, sketch, confirmed: false, future: [], lastKey: a.key, lastT: now,
        past: same ? s.past : [...s.past.slice(-40), s.sketch],
        log: [entry, ...(same ? s.log.slice(1) : s.log)].slice(0, 80),
      };
    }
    case 'note': return { ...s, ...a.extra, log: [{ t: Date.now(), what: a.what, who: a.who ?? 'officer', sketch: s.sketch }, ...s.log].slice(0, 80) };
    case 'undo': return s.past.length ? { ...s, sketch: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.sketch, ...s.future], lastKey: undefined } : s;
    case 'redo': return s.future.length ? { ...s, sketch: s.future[0], future: s.future.slice(1), past: [...s.past, s.sketch], lastKey: undefined } : s;
    case 'load': return { ...fresh(), ...a.state, theme: s.theme, mode: 'case' };
    case 'reset': return { ...fresh(), theme: s.theme, lang: s.lang };
  }
}

/** What a saved case file holds: everything except undo history and screen settings. */
export function caseData(s: State): Partial<State> {
  const { past: _p, future: _f, theme: _t, mode: _m, lastKey: _k, lastT: _l, ...rest } = s;
  return rest;
}

// The case lives only in this browser. Nothing is sent anywhere.
const KEY = 'facekit.case.v3';
function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...fresh(), ...(JSON.parse(raw) as Partial<State>) };
  } catch { /* storage unavailable or corrupt: start a new case */ }
  return fresh();
}

const Ctx = createContext<[State, Dispatch<Action>] | null>(null);

export function CaseProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, undefined, load);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
  }, [state]);
  return <Ctx.Provider value={[state, dispatch]}>{children}</Ctx.Provider>;
}

export function useCase(): [State, Dispatch<Action>] {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCase must be used inside CaseProvider');
  return v;
}
