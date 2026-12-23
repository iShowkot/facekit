/** A face outline in eye units: the left half of the face as flat [x0, y0, x1, y1, ...]. */
export type Shape = number[];
export interface Look {
  /** Cheekbone relief, eyelid fold, brow darkness, nose bridge height and age, each 0 to 1. */
  cheek: number; lid: number; browDark: number; bridge: number; age: number;
  hair: number; beard: number;
  /** Moustache style, marks by name, and hair fullness, hairline height, greyness and parting side. */
  stache?: number; marks?: string[]; hairVol?: number; hairline?: number; grey?: number; flip?: boolean;
  /** Which average appearance to start from, and this face's weights on the main variations. */
  group: 'sa_m' | 'sa_f'; tex: number[];
  mole: boolean; scar: boolean; glasses: boolean; seed: number;
}
export interface Face extends Look { shape: Shape }
export type Stage = 'sketch' | 'shaded' | 'colour';
/** Centre x, centre y and width of a close-up, in drawing units. */
export type View = [number, number, number];
export interface RenderOptions extends Partial<Face> { shape: Shape; stage?: Stage; view?: View }
export function render(canvas: HTMLCanvasElement, options: RenderOptions, width: number, height: number): void;
export function setAppearance(data: unknown): void;
export const HAIR: string[];
export const BEARD: string[];
