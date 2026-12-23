export interface Face {
  faceW: number; jaw: number; chin: number; cheek: number;
  eyeSize: number; eyeTilt: number; eyeGap: number; lid: number;
  browY: number; browThick: number; browArch: number;
  noseW: number; noseL: number; bridge: number;
  lip: number; mouthW: number;
  age: number; hair: number; beard: number;
  mole: boolean; scar: boolean; glasses: boolean; seed: number;
}
export type Stage = 'sketch' | 'shaded' | 'colour';
/** Centre x, centre y and width of a close-up, in face units. */
export type View = [number, number, number];
export interface RenderOptions extends Partial<Face> { stage?: Stage; view?: View }
export function render(canvas: HTMLCanvasElement, options: RenderOptions, width: number, height: number): void;
export const HAIR: string[];
export const BEARD: string[];
export const DEF: Face & { stage: Stage };
