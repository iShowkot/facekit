import { HAIR, BEARD, type Face, type View } from './engine/face';

export interface Category {
  name: string;
  icon: string;
  /** Close-up used for this category's preset thumbnails. */
  view: View;
  thumb: number;
  sliders: [keyof Face, string][];
  toggles?: ['mole' | 'scar' | 'glasses', string][];
  /** Extra settings for thumbnails, so the feature is not hidden. */
  keep?: Partial<Face>;
  presets: [string, Partial<Face>][];
}

const hairOrder = ['Side part', 'Crop', 'Swept back', 'Curly', 'Receding', 'Fringe', 'Long', 'Bald'];

export const CATEGORIES: Category[] = [
  { name: 'Face', icon: 'M13 3c5 0 7.500 3.500 7.500 8.500S17 23 13 23s-7.500-6.500-7.500-11.500S8 3 13 3z', view: [0, 126, 176], thumb: 150, keep: { hair: 0 },
    sliders: [['faceW', 'Width'], ['jaw', 'Jaw'], ['chin', 'Chin'], ['cheek', 'Cheekbones']],
    presets: [['Oval', { faceW: .45, jaw: .42, chin: .5, cheek: .5 }], ['Round', { faceW: .95, jaw: .78, chin: .1, cheek: .15 }], ['Square', { faceW: .7, jaw: 1, chin: .4, cheek: .5 }], ['Long', { faceW: .15, jaw: .4, chin: 1, cheek: .55 }], ['Heart', { faceW: .8, jaw: .02, chin: .45, cheek: .75 }], ['Gaunt', { faceW: .35, jaw: .3, chin: .65, cheek: 1 }]] },
  { name: 'Eyes', icon: 'M2.500 13S6.500 6.500 13 6.500 23.500 13 23.500 13 19.500 19.500 13 19.500 2.500 13 2.500 13zM16 13a3 3 0 11-6 0 3 3 0 016 0z', view: [-28, 111, 47], thumb: 122,
    sliders: [['eyeSize', 'Size'], ['eyeTilt', 'Tilt'], ['eyeGap', 'Spacing'], ['lid', 'Lid']],
    presets: [['Almond', { eyeSize: .5, eyeTilt: .62, lid: .4 }], ['Round', { eyeSize: 1, eyeTilt: .5, lid: .05 }], ['Hooded', { eyeSize: .55, eyeTilt: .42, lid: 1 }], ['Narrow', { eyeSize: .1, eyeTilt: .6, lid: .8 }], ['Upturned', { eyeSize: .6, eyeTilt: 1, lid: .35 }], ['Downturned', { eyeSize: .6, eyeTilt: 0, lid: .45 }], ['Large', { eyeSize: 1, eyeTilt: .66, lid: .4 }], ['Small', { eyeSize: 0, eyeTilt: .45, lid: .3 }]] },
  { name: 'Brows', icon: 'M3 16c3-6 10-8.500 20-4.500-7-.5-14 .5-20 4.500z', view: [-28, 101, 48], thumb: 122,
    sliders: [['browThick', 'Thickness'], ['browArch', 'Arch'], ['browY', 'Height']],
    presets: [['Natural', { browThick: .5, browArch: .5, browY: .5 }], ['Thick', { browThick: 1, browArch: .4, browY: .4 }], ['Thin', { browThick: .05, browArch: .65, browY: .55 }], ['Straight', { browThick: .55, browArch: 0, browY: .3 }], ['Arched', { browThick: .4, browArch: 1, browY: .6 }], ['Low, heavy', { browThick: 1, browArch: .15, browY: 0 }], ['High', { browThick: .4, browArch: .7, browY: 1 }], ['Bushy flat', { browThick: .9, browArch: .1, browY: .5 }]] },
  { name: 'Nose', icon: 'M14.500 3c0 6-5.500 10-6.500 14.500-.5 3 2.500 4 5 3.500s5 .5 5-2.500', view: [0, 134, 62], thumb: 122,
    sliders: [['noseW', 'Width'], ['noseL', 'Length'], ['bridge', 'Bridge']],
    presets: [['Medium', { noseW: .5, noseL: .5, bridge: .5 }], ['Broad', { noseW: 1, noseL: .5, bridge: .2 }], ['Narrow', { noseW: 0, noseL: .55, bridge: .9 }], ['Long', { noseW: .4, noseL: 1, bridge: .8 }], ['Short', { noseW: .5, noseL: 0, bridge: .4 }], ['Flat bridge', { noseW: .75, noseL: .35, bridge: 0 }], ['High bridge', { noseW: .35, noseL: .7, bridge: 1 }], ['Broad, long', { noseW: .9, noseL: .9, bridge: .5 }]] },
  { name: 'Lips', icon: 'M2.500 13c4-1 6-5 8-5 1.200 0 1.500 1 2.500 1s1.300-1 2.500-1c2 0 4 4 8 5-3 4.500-6.500 6.500-10.500 6.500S5.500 17.500 2.500 13zM2.500 13h21', view: [0, 175, 66], thumb: 122,
    sliders: [['lip', 'Fullness'], ['mouthW', 'Width']],
    presets: [['Medium', { lip: .5, mouthW: .5 }], ['Full', { lip: 1, mouthW: .6 }], ['Thin', { lip: 0, mouthW: .5 }], ['Wide', { lip: .45, mouthW: 1 }], ['Small', { lip: .5, mouthW: 0 }], ['Small, full', { lip: 1, mouthW: .1 }], ['Wide, thin', { lip: .05, mouthW: 1 }], ['Wide, full', { lip: .95, mouthW: 1 }]] },
  { name: 'Hair', icon: 'M4 17C3 8 7 3 13 3s10 5 9 14c-1.500-2-2-4-2.500-6.500C15 11 11 10 9 7.500 8.500 11 6 14 4 17z', view: [0, 88, 178], thumb: 122, sliders: [],
    presets: hairOrder.map((n) => [n, { hair: HAIR.indexOf(n) }]) },
  { name: 'Beard', icon: 'M4.500 8c0 9 3 15 8.500 15s8.500-6 8.500-15c-2 4-4 5-8.500 5s-6.500-1-8.500-5zM10.500 17h5', view: [0, 168, 132], thumb: 150, sliders: [],
    presets: BEARD.map((n, i) => [n, { beard: i }]) },
  { name: 'Marks', icon: 'M13 3v3M13 20v3M3 13h3M20 13h3M17 13a4 4 0 11-8 0 4 4 0 018 0z', view: [0, 128, 160], thumb: 150, sliders: [],
    toggles: [['mole', 'Mole, left cheek'], ['scar', 'Scar, right cheek'], ['glasses', 'Glasses']],
    presets: [['Clear', { mole: false, scar: false, glasses: false }], ['Mole', { mole: true }], ['Scar', { scar: true }], ['Glasses', { glasses: true }]] },
];
