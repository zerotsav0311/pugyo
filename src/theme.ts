import type { TextStyle } from 'react-native';

/** Road-sign colours: black on yellow is the pairing that is easiest to read with weak vision. */
export const colors = {
  sign: '#FFCD00',
  black: '#000000',
  white: '#FFFFFF',
  /** Secondary text on white: still 7:1 contrast. */
  grey: '#545454',
  /** Secondary text on black. */
  paleGrey: '#C8C8C8',
  /** "You are here", as on every map. */
  you: '#0B57D0',
  problem: '#B3001B',
};

// Atkinson Hyperlegible was drawn by the Braille Institute for people with low vision.
// Scripts it does not cover (Devanagari, Arabic, Chinese...) fall back to the phone's own font.
export const fonts = { regular: 'Atkinson', bold: 'Atkinson-Bold', heavy: 'Atkinson-ExtraBold' };

export const type = {
  title: { fontFamily: fonts.heavy, fontSize: 36, lineHeight: 42 },
  heading: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  strong: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 28 },
  body: { fontFamily: fonts.regular, fontSize: 19, lineHeight: 27 },
} satisfies Record<string, TextStyle>;

export const space = { edge: 20, gap: 12 };
