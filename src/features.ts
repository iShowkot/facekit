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
  /** Switches: a yes/no setting, or a named mark. */
  toggles?: [string, string][];
  /** Presets that are settings, not shapes (hair, beard, marks). */
  lookPresets?: [string, Partial<Look>][];
}

const hairOrder = ['Side part', 'Thick side part', 'Middle part', 'Crop', 'Buzz cut', 'Swept back', 'Slicked back', 'Full swept back', 'Fringe', 'Heavy fringe', 'Curly', 'Tight curls', 'Big curls', 'Receding', 'Deep receding', 'Thinning', 'Bald on top', 'Bald', 'Long', 'Cap', 'Headscarf'];
const MOUSTACHES = ['None', 'Pencil', 'Natural', 'Wide', 'Heavy', 'Horseshoe', 'Handlebar', 'Thin, wide'];

export const CATEGORIES: Category[] = [
  { name: 'Face', feature: 'face', icon: 'M13 3c5 0 7.500 3.500 7.500 8.500S17 23 13 23s-7.500-6.500-7.500-11.500S8 3 13 3z', view: [0, 126, 176], thumb: 150, lookSliders: [['cheek', 'Cheekbones']] },
  { name: 'Eyes', feature: 'eyes', icon: 'M2.500 13S6.500 6.500 13 6.500 23.500 13 23.500 13 19.500 19.500 13 19.500 2.500 13 2.500 13zM16 13a3 3 0 11-6 0 3 3 0 016 0z', view: [-28, 111, 47], thumb: 122, lookSliders: [['lid', 'Lid fold']] },
  { name: 'Brows', feature: 'brows', icon: 'M3 16c3-6 10-8.500 20-4.500-7-.5-14 .5-20 4.500z', view: [-30, 99, 52], thumb: 122, lookSliders: [['browDark', 'Darkness']] },
  { name: 'Nose', feature: 'nose', icon: 'M14.500 3c0 6-5.500 10-6.500 14.500-.5 3 2.500 4 5 3.500s5 .5 5-2.500', view: [0, 134, 62], thumb: 122, lookSliders: [['bridge', 'Bridge']] },
  { name: 'Lips', feature: 'lips', icon: 'M2.500 13c4-1 6-5 8-5 1.200 0 1.500 1 2.500 1s1.300-1 2.500-1c2 0 4 4 8 5-3 4.500-6.500 6.500-10.500 6.500S5.500 17.500 2.500 13zM2.500 13h21', view: [0, 173, 66], thumb: 122 },
  { name: 'Hair', icon: 'M4 17C3 8 7 3 13 3s10 5 9 14c-1.500-2-2-4-2.500-6.500C15 11 11 10 9 7.500 8.500 11 6 14 4 17z', view: [0, 88, 178], thumb: 122,
    lookSliders: [['hairVol', 'Fullness'], ['hairline', 'Hairline'], ['grey', 'Grey']], toggles: [['flip', 'Part on the other side']],
    lookPresets: hairOrder.map((n) => [n, { hair: HAIR.indexOf(n) }]) },
  { name: 'Moustache', icon: 'M3 12c3-4 7-5 10-2 3-3 7-2 10 2-3 3-7 4-10 2-3 2-7 1-10-2z', view: [0, 166, 96], thumb: 122,
    lookPresets: MOUSTACHES.map((n, i) => [n, { stache: i }]) },
  { name: 'Beard', icon: 'M4.500 8c0 9 3 15 8.500 15s8.500-6 8.500-15c-2 4-4 5-8.500 5s-6.500-1-8.500-5zM10.500 17h5', view: [0, 168, 132], thumb: 150,
    lookPresets: BEARD.map((n, i): [string, Partial<Look>] => [n, { beard: i }]).filter(([n]) => n !== 'Moustache') },
  { name: 'Marks', icon: 'M13 3v3M13 20v3M3 13h3M20 13h3M17 13a4 4 0 11-8 0 4 4 0 018 0z', view: [0, 128, 160], thumb: 150,
    toggles: [['moleCheekL', 'Mole, left cheek'], ['moleCheekR', 'Mole, right cheek'], ['moleLip', 'Mole above the lip'], ['moleNose', 'Mole by the nose'], ['moleChin', 'Mole on the chin'], ['moleBrow', 'Mole above the brow'],
      ['scarCheekL', 'Scar, left cheek'], ['scarCheekR', 'Scar, right cheek'], ['scarBrow', 'Scar through the brow'], ['scarForehead', 'Scar on the forehead'], ['scarLip', 'Scar on the lip'], ['scarChin', 'Scar on the chin'],
      ['pocks', 'Pockmarks'], ['freckles', 'Freckles'], ['circles', 'Dark circles'], ['birthmark', 'Birthmark, right cheek'], ['cleftChin', 'Cleft chin'], ['prayerMark', 'Prayer mark on the forehead'], ['foreheadMark', 'Mark between the brows'], ['noseStud', 'Nose stud'],
      ['glasses', 'Glasses'], ['glassesRound', 'Round glasses'], ['glassesThick', 'Thick-framed glasses'], ['sunglasses', 'Sunglasses']],
    lookPresets: [['Clear', { marks: [], mole: false, scar: false, glasses: false }]] },
];
