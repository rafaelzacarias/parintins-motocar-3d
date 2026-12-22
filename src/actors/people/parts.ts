/** Body-part bits (one per optional mesh piece) and material slots understood by the people shader. */
const list = <T extends string>(names: readonly T[]) => Object.fromEntries(names.map((n, i) => [n, i])) as Record<T, number>;

/** 48 bits, split over two 24-bit floats per person. */
export const P = list([
  'head', 'ears', 'arms', 'torso', 'sleeve', 'longSleeve', 'rib', 'collar', 'legs', 'ankles', 'pants', 'shorts',
  'skirt', 'feet', 'flipflop', 'shoe', 'boot', 'hairShort', 'hairBuzz', 'hairCurly', 'hairSleek', 'bun', 'pony', 'hairLong',
  'braids', 'hairBob', 'hairSides', 'moustache', 'cap', 'brim', 'brimBack', 'straw', 'band', 'feathers', 'flower', 'glasses',
  'shades', 'earrings', 'necklace', 'apron', 'camera', 'backpack', 'cane', 'pompoms', 'flag', 'box', 'helmet', 'phone',
] as const);
export type PartName = keyof typeof P;

export const S = list([
  'skin', 'face', 'shirt', 'sleeve', 'lower', 'skirt', 'hair', 'shoe', 'sole', 'cloth', 'straw', 'feather', 'dark', 'glass',
  'metal', 'wood', 'flag', 'tinsel', 'cardboard', 'cap', 'beads', 'petal', 'trim', 'plastic', 'pack', 'fruit', 'screen',
] as const);
