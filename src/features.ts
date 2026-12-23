import { HAIR, BEARD, type Look, type View } from './engine/face';
import type { Feature } from './engine/shape';

export interface Category {
  name: string;
  icon: string;
  /** Close-up used for this category's preset thumbnails. */
  view: View;
  thumb: number;
  /** Set when the presets are measured shapes from the model. */
  feature?: Feature;
  /** Extra sliders that change how the feature is drawn, not its outline. */
  lookSliders?: [keyof Look, string][];
  toggles?: ['mole' | 'scar' | 'glasses', string][];
  /** Presets that are settings, not shapes (hair, beard, marks). */
  lookPresets?: [string, Partial<Look>][];
}

const hairOrder = ['Crop', 'Side part', 'Swept back', 'Curly', 'Receding', 'Fringe', 'Long', 'Cap', 'Bald'];

export const CATEGORIES: Category[] = [
  { name: 'Face', feature: 'face', icon: 'M13 3c5 0 7.500 3.500 7.500 8.500S17 23 13 23s-7.500-6.500-7.500-11.500S8 3 13 3z', view: [0, 126, 176], thumb: 150, lookSliders: [['cheek', 'Cheekbones']] },
  { name: 'Eyes', feature: 'eyes', icon: 'M2.500 13S6.500 6.500 13 6.500 23.500 13 23.500 13 19.500 19.500 13 19.500 2.500 13 2.500 13zM16 13a3 3 0 11-6 0 3 3 0 016 0z', view: [-28, 111, 47], thumb: 122, lookSliders: [['lid', 'Lid fold']] },
  { name: 'Brows', feature: 'brows', icon: 'M3 16c3-6 10-8.500 20-4.500-7-.5-14 .5-20 4.500z', view: [-30, 99, 52], thumb: 122, lookSliders: [['browDark', 'Darkness']] },
  { name: 'Nose', feature: 'nose', icon: 'M14.500 3c0 6-5.500 10-6.500 14.500-.5 3 2.500 4 5 3.500s5 .5 5-2.500', view: [0, 134, 62], thumb: 122, lookSliders: [['bridge', 'Bridge']] },
  { name: 'Lips', feature: 'lips', icon: 'M2.500 13c4-1 6-5 8-5 1.200 0 1.500 1 2.500 1s1.300-1 2.500-1c2 0 4 4 8 5-3 4.500-6.500 6.500-10.500 6.500S5.500 17.500 2.500 13zM2.500 13h21', view: [0, 173, 66], thumb: 122 },
  { name: 'Hair', icon: 'M4 17C3 8 7 3 13 3s10 5 9 14c-1.500-2-2-4-2.500-6.500C15 11 11 10 9 7.500 8.500 11 6 14 4 17z', view: [0, 88, 178], thumb: 122,
    lookPresets: hairOrder.map((n) => [n, { hair: HAIR.indexOf(n) }]) },
  { name: 'Beard', icon: 'M4.500 8c0 9 3 15 8.500 15s8.500-6 8.500-15c-2 4-4 5-8.500 5s-6.500-1-8.500-5zM10.500 17h5', view: [0, 168, 132], thumb: 150,
    lookPresets: BEARD.map((n, i) => [n, { beard: i }]) },
  { name: 'Marks', icon: 'M13 3v3M13 20v3M3 13h3M20 13h3M17 13a4 4 0 11-8 0 4 4 0 018 0z', view: [0, 128, 160], thumb: 150,
    toggles: [['mole', 'Mole, left cheek'], ['scar', 'Scar, right cheek'], ['glasses', 'Glasses']],
    lookPresets: [['Clear', { mole: false, scar: false, glasses: false }], ['Mole', { mole: true }], ['Scar', { scar: true }], ['Glasses', { glasses: true }]] },
];
