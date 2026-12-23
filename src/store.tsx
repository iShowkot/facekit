import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react';
import type { Face, Stage } from './engine/face';

export type Mode = 'build' | 'witness' | 'case';
export type Sure = 'Guessing' | 'Fairly' | 'Certain';
export type Who = 'officer' | 'witness';
export interface LogEntry { t: number; what: string; who: Who; face: Face }

export interface State {
  theme: 'light' | 'dark';
  lang: 'en' | 'bn';
  mode: Mode;
  stage: Stage;
  face: Face;
  past: Face[];
  future: Face[];
  version: number;
  /** Preset currently chosen in each feature category, if any. */
  picked: Record<string, string>;
  /** How sure the witness is of each feature category. */
  sure: Record<string, Sure>;
  log: LogEntry[];
  caseId: string;
  kind: string;
  witness: string;
  description: string;
  confirmed: boolean;
  round: number;
  close: number;
  pool: Face[];
  chosen: number[];
  lastKey?: string;
  lastT: number;
}

export type Action =
  | { type: 'set'; patch: Partial<State> }
  | { type: 'put'; patch: Partial<Face>; what: string; key?: string; who?: Who; extra?: Partial<State> }
  | { type: 'note'; what: string; who?: Who; extra?: Partial<State> }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset' };

export const SHAPE_KEYS = ['faceW', 'jaw', 'chin', 'cheek', 'eyeSize', 'eyeTilt', 'eyeGap', 'lid', 'browY', 'browThick', 'browArch', 'noseW', 'noseL', 'bridge', 'lip', 'mouthW'] as const;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const newSeed = () => 10 + Math.floor(Math.random() * 900);

export const START_FACE: Face = {
  faceW: .5, jaw: .5, chin: .5, cheek: .5, eyeSize: .5, eyeTilt: .5, eyeGap: .5, lid: .4,
  browY: .5, browThick: .55, browArch: .5, noseW: .5, noseL: .5, bridge: .5, lip: .5, mouthW: .5,
  age: .3, hair: 1, beard: 0, mole: false, scar: false, glasses: false, seed: 7,
};

/** Eight varied faces that keep the base's hair, beard and marks. */
export function freshPool(base: Face): Face[] {
  return Array.from({ length: 8 }, () => {
    const f: Face = { ...base, age: clamp01(base.age + (Math.random() - .5) * .3), seed: newSeed() };
    SHAPE_KEYS.forEach((k) => { f[k] = clamp01(.5 + (Math.random() - .5) * 1.15); });
    return f;
  });
}

/** Keep the picked faces and fill the rest with mixes of them. */
export function breed(parents: Face[], spread: number): Face[] {
  const pick = () => parents[Math.floor(Math.random() * parents.length)];
  return Array.from({ length: 8 }, (_, i) => {
    if (i < parents.length) return parents[i];
    const a = pick(), b = pick();
    const f: Face = { ...a, beard: b.beard, age: clamp01((a.age + b.age) / 2 + (Math.random() - .5) * .12), seed: newSeed() };
    SHAPE_KEYS.forEach((k) => { f[k] = clamp01((Math.random() < .5 ? a : b)[k] + (Math.random() - .5) * spread); });
    return f;
  });
}

const fresh = (): State => ({
  theme: 'light', lang: 'en', mode: 'build', stage: 'sketch', face: START_FACE, past: [], future: [], version: 1,
  picked: {}, sure: {}, log: [], caseId: '', kind: 'Missing person', witness: '', description: '', confirmed: false,
  round: 1, close: 5, pool: freshPool(START_FACE), chosen: [], lastT: 0,
});

function reduce(s: State, a: Action): State {
  switch (a.type) {
    case 'set': return { ...s, ...a.patch };
    case 'put': {
      // Rapid changes to the same control (a slider drag) count as one step.
      const now = Date.now(), same = a.key !== undefined && a.key === s.lastKey && now - s.lastT < 1500;
      const face = { ...s.face, ...a.patch };
      const entry: LogEntry = { t: now, what: a.what, who: a.who ?? 'officer', face };
      return {
        ...s, ...a.extra, face, confirmed: false, future: [], lastKey: a.key, lastT: now,
        past: same ? s.past : [...s.past.slice(-80), s.face],
        log: [entry, ...(same ? s.log.slice(1) : s.log)].slice(0, 200),
      };
    }
    case 'note': return { ...s, ...a.extra, log: [{ t: Date.now(), what: a.what, who: a.who ?? 'officer', face: s.face }, ...s.log].slice(0, 200) };
    case 'undo': return s.past.length ? { ...s, face: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.face, ...s.future], lastKey: undefined } : s;
    case 'redo': return s.future.length ? { ...s, face: s.future[0], future: s.future.slice(1), past: [...s.past, s.face], lastKey: undefined } : s;
    case 'reset': return { ...fresh(), theme: s.theme, lang: s.lang };
  }
}

// The case lives only in this browser. Nothing is sent anywhere.
const KEY = 'facekit.case.v1';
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
