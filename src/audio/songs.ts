/**
 * Original tunes in the spirit of the Parintins toada: a 2/4 march of surdos and wooden clappers, charango, sanfona,
 * bamboo flute and a crowd that answers the melody.
 *
 * Notation (one bar = 8 sixteenths)
 *   melody   "a4*3 c5*1 .*4 |"   pitch*sixteenths, "." rests, "|" is only a proof-reading mark
 *   chords   "Am*2 G F"          name*bars
 *   drums    X loud, x medium, o soft, - ghost, "." nothing
 *   bass     R root, 5 fifth, 8 octave, 3 third, A step into the next chord; "." holds, "_" silence
 *   strum    D/d down, U/u up, x muted chop
 *   pick     1..6 = chord tones from the bottom
 */
import type { MusicTrack } from '../core/contracts';

export type ChannelName =
  | 'tambores' | 'caixas' | 'palmas' | 'festa' | 'baixo' | 'cordas' | 'violao' | 'cama' | 'flauta' | 'sanfona' | 'marimba' | 'metais' | 'coro';

export interface ChannelMix {
  gain: number;
  pan?: number;
  /** Reverb send. */
  verb?: number;
  /** Intensity at which the channel starts to come in, and at which it is fully in. */
  from?: number;
  full?: number;
}

export interface Section {
  bars: number;
  chords: string;
  groove?: string;
  /** Drum figure replacing the last bar. */
  fill?: string;
  bass?: string;
  strum?: string;
  pick?: string;
  /** Charango picking instead of the nylon guitar. */
  pickOn?: 'violao' | 'charango';
  pad?: boolean;
  crash?: boolean;
  /** Noise riser into the next section. */
  swell?: boolean;
  /** Transposition in semitones. */
  up?: number;
  /** Melody lines by instrument; a "+" suffix plays it an octave higher. */
  lines?: Record<string, string>;
}

export interface SongDef {
  bpm: number;
  /** 0 straight .. 0.33 full shuffle on the off sixteenths. */
  swing?: number;
  /** Pitch classes that belong to the tune (used by the tests). */
  scale: string;
  mix: Partial<Record<ChannelName, ChannelMix>>;
  form: Section[];
}

export const GROOVES: Record<string, Record<string, string>> = {
  rio: { surdo: 'x.......o.....o.', surdo2: '....o.......o...', shaker: 'o-x-o-x-', block: '......o....o....' },
  rio2: { surdo: 'X.......x.....x.', surdo2: '....x.......x...', tambor: '......o....o..o.', shaker: 'o-x-o-x-', shakerAcc: '..o...o.', palminha: '..x...x...x..x..', ghost: '-.--..-.-.--.-.-' },
  remanso: {
    surdo: 'X.......x.....o.', surdo2: '....o.......x...', tambor: '...o..x....o...o', ghost: '.....-.-..o..-.-',
    palminha2: '..x...o...x..x..', shaker: 'o-x-o-x-', block: '.......o...o....',
  },
  // Original call-and-response patterns heard from the two currais.
  garantido: {
    surdo: 'X.....x.X..o..x.', surdo2: '....X.......X..o', tambor: 'x..X.ox.x..X..xo', tamborSlap: '...x..o...o..x..',
    caixa: 'x..o..x.x..o..xo', palminha: 'X..x..X.X..x..X.', claps: '....x.......x...', shaker: 'x-o-x-o-',
    repique: '...........o..xo......x..x..xo..', hey: '............................x...',
  },
  caprichoso: {
    surdo: 'X.......X....x..', surdo2: '....X..o....X.x.', tambor: '..ox..x..oox.ox.', repique: 'x..x..X....x.x.o',
    repiqueHi: '..................X..X.........x', caixa2: 'X.ox.oX.X.ox.oXo', ghost: '.o..o..o.o..o..o',
    palminha2: '..X..x....X..x.x', rocar: 'x.x.x.x.', claps: '....o.......x...', hey: '..............x.................',
  },
  oficina: { surdo: 'x.....o.x.......', surdo2: '....o.......o...', shaker: 'x-o-x-o-', block: '..o..o....o..o..', ghost: '....o.......o..-' },
  chama: { tambor: 'x..x..x.x..x..x.', surdo: 'X.......X.......', shaker: 'x-o-x-o-', palminha: '..x...x...x...x.' },
  toada: {
    surdo: 'X.......X.....x.', surdo2: '....x.......x...', tambor: '...o..x....o..xo', caixa: 'o..x..o.o..x..o.', ghost: '-o-.-o-.-o-.-o--',
    palminha: 'x..x..x.x..x..x.', shaker: 'x-o-x-o-',
  },
  cheia: {
    surdo: 'X.....x.X.....xx', surdo2: '....X.......X...', tambor: '...x..xo...x..xx', repique: '..........o..x.o', caixa: 'X..x..X.x..X..xo',
    ghost: '.oo.oo.o.oo.oo.o', palminha: 'X..X..X.X..X..X.', claps: '....x.......x...', shakerAcc: 'x.o.x.o.', rocar: '..x...x.',
  },
  quebra: {
    surdo: 'X..X..X.X...X...', tambor: 'x.xx.xx.x.xx.xxx', tamborSlap: '....X..o....X.oo', repique: '..x..x....x..x.x', palminha: 'X.X.XX.XX.X.XX.X', claps: '....X.......X...',
    shaker: 'x-o-x-o-',
  },
  corrida: {
    surdo: 'X..X..X.X..X.X..', surdo2: '....X.......X...', tambor: 'x-xo-xo-x-xo-xox', caixa: '....X.......X..x', caixa2: 'o.oo.ooxo.oo.oxo', palminha: 'x..x..x.x..x..x.',
    shakerAcc: 'x.o.x.o.', shaker: '.o.o.o.o', rocar: '..x...x.',
  },
  batucada: {
    surdo: 'X.....x.X...x.xx', surdo2: '....X..x....X...', tambor: 'x..x..xxx..x.xxx', tamborSlap: '...x......x..x..', repique: '..x..x.xx..x.xxo', repiqueHi: '......x........x', caixa: 'X.oX.oX.X.oX.oXx',
    caixa2: '.o..o..o.o..o..o', palminha: 'X..X..X.X..X..X.', palminha2: '..x..x....x..x..', claps: '....X.......X...', rocar: 'x.x.x.x.', shakerAcc: 'x-x-x-x-',
  },
  solo: {
    surdo: 'X.......X..X..X.X.......X.X.X.X.', surdo2: '....X.......X.......X.......X.X.', tambor: 'x.xxx.xxx.xxx.xxx.xxx.xxxxxxxxxx', tamborSlap: '....X..X....X..X....X..X..X..X..',
    repique: 'X..x..x.X..x.xx.X..x..x.XxXxXxXx', repiqueHi: '......X.......X.......X.........', caixa: 'xoxXoxxXxoxXoxxXxoxXoxxXXxXxXXXX', palminha: 'X..X..X.X..X..X.', hey: '............X...............X...',
    rocar: 'x.x.x.x.', claps: '....X.......X...',
  },
};

const RIVER_VERSE = `
  .*3 a4*1 d5*3 e5*1 | f#5*4 e5*2 d5*2 | b4*3 a4*1 b4*4 | .*4 a4*1 b4*1 d5*2 |
  e5*3 d5*1 b4*2 a4*2 | g4*5 .*1 a4*2 | c#5*3 b4*1 a4*2 e5*2 | e5*4 .*4 |
  .*3 a4*1 d5*3 e5*1 | f#5*4 a5*3 f#5*1 | e5*3 c#5*1 a4*4 | .*4 a4*1 c#5*1 e5*2 |
  g5*3 f#5*1 e5*2 d5*2 | b4*5 .*1 d5*2 | e5*2 d5*1 b4*2 a4*1 b4*2 | c#5*6 .*2 |`;
const RIVER_LIFT = `
  b4*3 d5*1 g5*4 | f#5*2 e5*2 d5*4 | a4*3 c#5*1 e5*4 | c#5*2 b4*2 a4*4 |
  c#5*3 e5*1 f#5*4 | a5*2 f#5*2 e5*4 | d5*3 b4*1 e5*4 | e5*2 .*1 e5*1 f#5*2 a5*2 |`;
const RIVER_CALL = `
  g5*3 f#5*1 e5*2 d5*2 | b4*5 d5*1 e5*2 | .*16 | f#5*3 e5*1 d5*2 a4*2 | d5*5 e5*1 f#5*2 | .*16 |
  e5*3 d5*1 b4*2 a4*2 | g4*3 b4*1 d5*4 | c#5*2 e5*2 a5*3 f#5*1 | e5*4 c#5*2 a4*2 |
  d5*3 a4*1 f#4*2 a4*2 | d5*6 .*2 | .*8 | .*4 a4*1 b4*1 d5*2 |`;
const RIVER_REPLY = `
  .*16 | e5*3 c#5*1 b4*2 a4*2 | c#5*5 .*3 | .*16 | d5*3 b4*1 a4*2 f#4*2 | b4*5 .*3 |
  .*16 | .*16 | .*16 | b4*3 a4*1 f#4*2 a4*2 | d5*6 .*2 |`;
const RIVER_CHORUS = 'Gmaj7*2 A*2 D*2 Bm7*2 Em7*2 A7*2 D*4';

/** One-bar figures that lead into the next section. */
export const FILLS: Record<string, Record<string, string>> = {
  leve: { surdo: 'x.......', tambor: '..o.x.xo', ghost: 'oooooxxx' },
  rufo: { surdo: 'X.......', caixa: 'oxoxxXXX', caixa2: 'ooxxXXXX', tambor: 'x..x..xx', palminha: 'X..X..X.' },
  virada: { surdo: 'X..X..X.', repiqueHi: 'XxX.....', repique: '...XxX..', tambor: '......Xx', caixa: 'X..X..XX', tamborSlap: '....X..X', claps: 'X..X..X.' },
  breque: { surdo: 'XX.X.XX.', caixa: 'XX.X.XX.', palminha: 'XX.X.XX.', repique: 'XX.X.XX.', claps: 'XX.X.XX.' },
};

const CITY_VERSE = `
  .*2 a4*1 b4*1 c5*2 b4*1 a4*1 | e5*5 d5*1 c5*1 d5*1 | b4*6 .*2 | .*2 g4*1 a4*1 b4*2 d5*1 c5*1 |
  c5*3 a4*1 c5*2 d5*2 | c5*1 b4*2 a4*1 a4*4 | b4*3 g#4*1 b4*2 d5*2 | e5*6 .*2 |
  .*2 a4*1 b4*1 c5*2 b4*1 a4*1 | e5*3 a5*3 g5*2 | g5*1 f5*2 d5*1 d5*4 | .*2 d5*1 e5*1 f5*2 e5*1 d5*1 |
  e5*3 c5*3 a4*2 | d5*3 f5*1 e5*2 d5*2 | e5*3 d5*1 b4*2 g#4*2 | a4*6 .*2 |`;
const CITY_VERSE_2 = `
  .*1 e5*1 e5*1 e5*1 d5*2 c5*2 | d5*1 c5*2 a4*1 a4*4 | .*1 d5*1 d5*1 d5*1 c5*2 b4*2 | c5*1 b4*2 g4*1 g4*4 |
  .*1 c5*1 c5*1 c5*1 d5*2 e5*2 | f5*1 e5*2 c5*1 c5*4 | b4*2 d5*1 c5*2 b4*1 g#4*2 | b4*6 .*2 |
  .*1 e5*1 e5*1 e5*1 d5*2 c5*2 | e5*1 g5*2 a5*1 a5*4 | .*1 g5*1 g5*1 g5*1 f5*2 d5*2 | f5*1 d5*2 b4*1 d5*4 |
  c5*2 f5*2 e5*1 d5*2 c5*1 | a4*2 d5*2 f5*1 e5*2 d5*1 | e5*2 g#5*2 e5*2 d5*2 | c5*2 a4*4 .*2 |`;
const CITY_ECHO = `
  .*8 | .*4 a5*1 g5*1 e5*2 | .*8 | .*4 g5*1 f5*1 d5*2 | .*8 | .*4 a5*1 g5*1 f5*2 | .*8 | .*2 e5*1 g#5*1 b5*4 |
  .*8 | .*4 c6*1 b5*1 a5*2 | .*8 | .*4 b5*1 a5*1 g5*2 | .*8 | .*4 a5*2 f5*2 | .*8 | .*4 a5*1 b5*1 c6*2 |`;
const CITY_PRE = `
  c5*3 a4*1 c5*2 f5*2 | e5*1 d5*2 c5*1 a4*4 | d5*3 b4*1 d5*2 g5*2 | f5*1 e5*2 d5*1 b4*4 |
  e5*3 c5*1 e5*2 a5*2 | g5*1 f5*2 e5*1 c5*4 | d5*2 e5*2 f5*2 g5*2 | g5*1 g5*1 .*1 g5*1 .*1 g5*1 g5*2 |`;
const CITY_CALL = `
  g4*2 c5*1 d5*2 e5*3 | e5*1 g5*2 e5*1 d5*4 | .*16 |
  a4*2 c5*1 d5*2 e5*3 | e5*1 d5*2 c5*1 a4*4 | .*16 |
  g4*2 c5*1 d5*2 e5*3 | e5*1 g5*2 a5*1 g5*4 | .*16 |
  a5*3 g5*1 f5*2 e5*2 | f5*1 e5*2 d5*1 c5*4 | d5*3 c5*1 b4*2 d5*2 | c5*6 .*2 |`;
const CITY_ANSWER = `
  .*16 | d5*3 b4*3 c5*2 | d5*6 .*2 | .*16 | c5*3 a4*3 b4*2 | c5*6 .*2 |
  .*16 | d5*3 b4*3 c5*2 | d5*4 g5*4 | .*16 | .*8 | e5*6 .*2 |`;
const CITY_ALL = `
  g4*2 c5*1 d5*2 e5*3 | e5*1 g5*2 e5*1 d5*4 | d5*3 b4*3 c5*2 | d5*6 .*2 |
  a4*2 c5*1 d5*2 e5*3 | e5*1 d5*2 c5*1 a4*4 | c5*3 a4*3 b4*2 | c5*6 .*2 |
  g4*2 c5*1 d5*2 e5*3 | e5*1 g5*2 a5*1 g5*4 | d5*3 b4*3 c5*2 | d5*4 g5*4 |
  a5*3 g5*1 f5*2 e5*2 | f5*1 e5*2 d5*1 c5*4 | d5*3 c5*1 b4*2 d5*2 | c5*6 .*2 |`;
const CITY_STABS = `
  .*8 | .*4 c5*1 .*1 c5*2 | .*8 | .*4 b4*1 .*1 d5*2 | .*8 | .*4 c5*1 .*1 e5*2 | .*8 | .*4 a4*1 .*1 c5*2 |
  .*8 | .*4 c5*1 .*1 e5*2 | .*8 | .*4 d5*1 .*1 g5*2 | f5*8 | f5*8 | g5*4 f5*4 | e5*2 .*1 e5*1 e5*4 |`;
const CITY_RIFF = `
  a4*1 c5*1 e5*1 a5*1 e5*1 c5*1 e5*2 | a4*1 c5*1 e5*1 a5*1 g5*1 e5*1 c5*2 | g4*1 b4*1 d5*1 g5*1 d5*1 b4*1 d5*2 | g4*1 b4*1 d5*1 g5*1 f5*1 d5*1 b4*2 |
  a4*1 c5*1 f5*1 a5*1 f5*1 c5*1 f5*2 | a4*1 c5*1 f5*1 a5*1 g5*1 f5*1 c5*2 | g#4*1 b4*1 e5*1 g#5*1 e5*1 b4*1 e5*2 | g#4*1 b4*1 e5*1 g#5*1 b5*4 |`;

const FEST_HOOK = `
  b4*3 d5*3 g5*2 | f#5*1 g5*2 f#5*1 d5*4 | a4*3 d5*3 f#5*2 | e5*1 f#5*2 e5*1 d5*4 |
  b4*3 e5*3 g5*2 | f#5*1 g5*2 f#5*1 e5*4 | e5*3 g5*3 e5*2 | d5*1 e5*2 d5*1 c5*4 |
  b4*3 d5*3 g5*2 | f#5*1 g5*2 a5*1 g5*4 | f#5*3 a5*3 f#5*2 | e5*1 f#5*2 e5*1 d5*4 |
  e5*3 g5*3 e5*2 | f#5*3 a5*3 f#5*2 | g5*8 | .*4 d5*1 d5*1 d5*2 |`;
const FEST_REPLY = `
  .*8 | .*4 d5*1 .*1 b4*1 d5*1 | .*8 | .*4 a4*1 .*1 d5*1 f#5*1 | .*8 | .*4 b4*1 .*1 e5*1 g5*1 | .*8 | .*4 g5*1 .*1 e5*1 c5*1 |
  .*8 | .*4 b5*1 .*1 g5*1 b5*1 | .*8 | .*4 a5*1 .*1 f#5*1 a5*1 | c5*8 | d5*4 f#5*4 | b5*3 a5*1 g5*2 d5*2 | g5*1 .*1 g5*1 .*1 g5*4 |`;
const FEST_THEME = `
  e5*3 b4*1 e5*2 g5*2 | f#5*1 g5*2 f#5*1 e5*4 | e5*3 c5*1 e5*2 g5*2 | f#5*1 g5*2 a5*1 g5*4 |
  d5*3 b4*1 d5*2 g5*2 | a5*1 b5*2 a5*1 g5*4 | a5*3 f#5*1 a5*2 g5*2 | f#5*6 .*2 |
  e5*3 b4*1 e5*2 g5*2 | f#5*1 g5*2 f#5*1 e5*4 | g5*3 e5*1 g5*2 c6*2 | b5*1 a5*2 g5*1 e5*4 |
  a5*3 g5*1 e5*2 c5*2 | e5*1 g5*2 a5*1 a5*4 | b5*3 a5*1 f#5*2 d#5*2 | b4*2 d#5*2 f#5*2 b5*2 |`;
const FEST_CALL = `
  .*2 b4*1 b4*1 e5*2 f#5*1 g5*1 | f#5*2 e5*1 d5*1 e5*4 | .*16 | .*2 e5*1 e5*1 g5*2 f#5*1 e5*1 | d5*2 e5*1 c5*1 c5*4 | .*16 |
  .*2 b4*1 b4*1 e5*2 f#5*1 g5*1 | a5*2 g5*1 f#5*1 g5*4 | .*16 | e5*2 g5*2 c6*2 b5*1 a5*1 | a5*2 g5*1 e5*1 e5*4 | .*16 |`;
const FEST_CROWD = `
  .*16 | d5*3 d5*3 e5*2 | f#5*6 .*2 | .*16 | b4*3 c5*3 b4*2 | d#5*6 .*2 |
  .*16 | f#5*3 e5*3 d5*2 | f#5*6 .*2 | .*16 | f#5*3 e5*3 d#5*2 | b4*1 d#5*1 f#5*6 |`;
const FEST_PRE = `
  g5*2 e5*2 g5*2 c6*2 | b5*1 a5*2 g5*1 e5*4 | a5*2 f#5*2 a5*2 d6*2 | c6*1 b5*2 a5*1 f#5*4 |
  b5*2 g5*2 b5*2 e6*2 | d6*1 c6*2 b5*1 g5*4 | f#5*2 g5*2 a5*2 b5*2 | c6*1 c6*1 .*1 c6*1 .*1 d6*1 d6*2 |`;
const FEST_LIFT = `c5*8 | e5*8 | d5*8 | f#5*8 | e5*8 | g5*8 | f#5*4 g5*4 | a5*1 a5*1 .*1 a5*1 .*1 a5*1 a5*2 |`;

const RACE_THEME = `
  e5*1 .*1 e5*1 .*1 d5*1 e5*2 .*1 | .*1 b4*1 d5*1 e5*1 g5*2 e5*2 | e5*1 .*1 e5*1 .*1 d5*1 c5*2 .*1 | .*1 d5*1 e5*1 f#5*1 a5*2 f#5*2 |
  e5*1 .*1 e5*1 .*1 d5*1 e5*2 .*1 | .*1 b4*1 d5*1 e5*1 g5*2 a5*2 | g5*3 e5*1 c5*2 e5*2 | f#5*3 d#5*1 b4*4 |
  e5*1 .*1 e5*1 .*1 d5*1 e5*2 .*1 | .*1 b4*1 d5*1 e5*1 g5*2 e5*2 | e5*1 .*1 e5*1 .*1 d5*1 c5*2 .*1 | .*1 d5*1 e5*1 f#5*1 a5*2 f#5*2 |
  b5*3 g5*1 e5*2 g5*2 | a5*1 g5*2 e5*1 c5*4 | b4*1 d#5*1 f#5*1 a5*1 f#5*1 a5*1 b5*2 | b5*1 b5*1 .*1 b5*1 .*1 b5*1 b5*2 |`;
const RACE_RUN = `
  a5*1 g5*1 e5*1 c5*1 e5*1 g5*1 a5*2 | c6*2 b5*1 a5*2 g5*1 e5*2 | g5*1 f#5*1 e5*1 b4*1 e5*1 f#5*1 g5*2 | b5*2 a5*1 g5*2 f#5*1 e5*2 |
  f#5*1 e5*1 d5*1 a4*1 d5*1 e5*1 f#5*2 | a5*2 g5*1 f#5*2 e5*1 d5*2 | g5*2 b5*2 d6*2 b5*2 | a5*1 f#5*2 d#5*1 b4*4 |
  a5*1 g5*1 e5*1 c5*1 e5*1 g5*1 a5*2 | c6*2 b5*1 a5*2 g5*1 e5*2 | g5*1 f#5*1 e5*1 b4*1 e5*1 f#5*1 g5*2 | b5*2 a5*1 g5*2 f#5*1 e5*2 |
  f#5*1 e5*1 d5*1 a4*1 d5*1 e5*1 f#5*2 | a5*2 g5*1 f#5*2 e5*1 d5*2 | e5*1 g5*1 c6*1 g5*1 e5*1 g5*1 c6*2 | b5*1 a5*1 f#5*1 d#5*1 f#5*1 a5*1 b5*2 |`;
const RACE_CHORUS = `
  e5*4 g5*4 | e5*6 .*2 | f#5*4 a5*4 | f#5*6 .*2 | g5*4 f#5*4 | e5*6 .*2 | b4*3 d5*3 e5*2 | e5*6 .*2 |
  e5*4 g5*4 | e5*3 g5*3 e5*2 | f#5*4 a5*4 | f#5*3 a5*3 f#5*2 | f#5*6 d#5*2 | b4*6 .*2 | d#5*4 f#5*4 | f#5*8 |`;
const RACE_FANFARE = `
  .*4 c5*1 c5*1 e5*2 | .*2 g5*1 .*1 g5*1 e5*1 c5*2 | .*4 d5*1 d5*1 f#5*2 | .*2 a5*1 .*1 a5*1 f#5*1 d5*2 | .*4 e5*1 e5*1 g5*2 | .*2 b5*1 .*1 b5*1 g5*1 e5*2 | g5*3 f#5*3 e5*2 | e5*6 .*2 |
  .*4 c5*1 c5*1 e5*2 | .*2 g5*1 .*1 g5*1 e5*1 c5*2 | .*4 d5*1 d5*1 f#5*2 | .*2 a5*1 .*1 a5*1 f#5*1 d5*2 | b5*3 a5*3 f#5*2 | d#5*3 f#5*3 b5*2 | a5*2 f#5*2 d#5*2 f#5*2 | b5*1 b5*1 .*1 b5*1 .*1 b5*1 b5*2 |`;

const MENU_VERSE = `
  .*2 d5*2 g5*3 a5*1 | b5*4 a5*2 g5*2 | f#5*6 d5*2 | .*4 d5*2 f#5*2 | e5*3 g5*1 e5*2 c5*2 | g5*4 e5*4 | a5*3 g5*1 f#5*2 e5*2 | d5*6 .*2 |
  .*2 b4*2 e5*3 f#5*1 | g5*4 f#5*2 e5*2 | g5*3 a5*1 g5*2 e5*2 | c5*4 .*2 e5*2 | a5*3 g5*1 e5*2 c5*2 | e5*4 d5*2 c5*2 | d5*2 f#5*2 a5*2 c6*2 | a5*6 .*2 |`;
const MENU_CHORUS = `
  b5*3 b5*1 a5*2 g5*2 | d5*3 g5*5 | a5*3 a5*1 g5*2 f#5*2 | d5*3 f#5*5 | g5*3 g5*1 f#5*2 e5*2 | b4*3 e5*5 | e5*3 f#5*1 g5*2 a5*2 | g5*4 .*4 |
  b5*3 b5*1 a5*2 b5*2 | d6*4 b5*4 | a5*3 f#5*1 a5*2 c6*2 | b5*3 a5*5 | g5*3 e5*1 g5*2 a5*2 | e5*3 d5*1 c5*4 | d5*3 e5*1 g5*2 a5*2 | g5*6 .*2 |`;
const MENU_ANSWER = `
  .*8 | .*2 b4*3 d5*3 | .*8 | .*2 a4*3 d5*3 | .*8 | .*2 g4*3 b4*3 | c5*8 | .*2 e5*3 d5*3 |
  .*8 | .*4 g5*4 | .*8 | .*3 f#5*5 | e5*8 | g4*4 a4*4 | b4*8 | b4*3 d5*5 |`;
const MENU_BRIDGE = `
  e5*2 g5*2 b5*4 | a5*2 g5*2 f#5*2 e5*2 | f#5*3 d5*1 b4*4 | .*4 d5*2 f#5*2 | g5*4 e5*2 c5*2 | e5*4 g5*4 | f#5*3 g5*1 a5*2 b5*2 | c6*4 a5*4 |`;

const GARAGE_A = `
  .*2 g4*1 c5*1 e5*2 d5*1 c5*1 | e5*3 g5*1 .*4 | .*2 e5*1 g5*1 a5*2 g5*1 e5*1 | c5*3 d5*1 .*4 | .*2 d5*1 f5*1 a5*2 f5*1 d5*1 | e5*3 c5*1 a4*4 | b4*2 d5*1 f5*1 e5*2 d5*2 | b4*3 g4*5 |
  .*2 g4*1 c5*1 e5*2 d5*1 c5*1 | g5*3 e5*1 .*4 | .*2 a5*1 g5*1 e5*2 g5*1 e5*1 | d5*3 c5*1 a4*4 | f5*3 e5*1 d5*2 a4*2 | c5*3 d5*1 f5*4 | e5*2 d5*1 b4*2 g4*1 a4*2 | b4*4 .*4 |`;
const GARAGE_B = `
  a5*4 g5*2 e5*2 | f5*4 d5*2 b4*2 | g5*4 e5*2 d5*2 | e5*4 c5*2 a4*2 | f5*3 e5*1 d5*2 f5*2 | e5*3 d5*1 b4*2 d5*2 | c5*6 .*2 | .*4 e5*1 d5*1 c5*2 |`;
const GARAGE_PICK = `
  e5*1 g5*1 b5*1 c6*1 b5*2 g5*2 | e5*2 d5*1 c5*1 e5*4 | c5*1 e5*1 g5*1 a5*1 g5*2 e5*2 | c5*2 b4*1 a4*1 c5*4 | d5*1 f5*1 a5*1 c6*1 a5*2 f5*2 | d5*2 e5*1 f5*1 a5*4 | g5*1 f5*1 d5*1 b4*1 d5*2 f5*2 | e5*2 d5*2 b4*4 |
  e5*1 g5*1 b5*1 c6*1 b5*2 g5*2 | c6*2 b5*1 g5*1 e5*4 | c5*1 e5*1 g5*1 a5*1 g5*2 e5*2 | a5*2 g5*1 e5*1 c5*4 | a5*1 f5*1 d5*1 f5*1 a5*2 c6*2 | b5*2 a5*1 f5*1 d5*4 | g5*1 f5*1 d5*1 b4*1 g4*2 b4*2 | d5*2 e5*2 g5*4 |`;
const GARAGE_FLUTE = `
  a5*6 c6*2 | b5*2 a5*2 g5*4 | g5*6 b5*2 | a5*2 g5*2 e5*4 | f5*6 a5*2 | g5*2 f5*2 d5*4 | e5*4 d5*4 | b4*4 d5*4 |`;

export const SONGS: Record<Exclude<MusicTrack, 'none'>, SongDef> = {
  /** "Amanhecer no rio" */
  menu: {
    bpm: 100, scale: 'g a b c d e f#',
    mix: {
      tambores: { gain: 0.34, verb: 0.08 }, caixas: { gain: 0.34, pan: 0.15, verb: 0.1 }, palmas: { gain: 0.24, pan: -0.25, verb: 0.12 }, festa: { gain: 0.14, verb: 0.3 },
      baixo: { gain: 0.31 }, cordas: { gain: 0.24, pan: -0.35, verb: 0.16 }, violao: { gain: 0.32, pan: 0.3, verb: 0.16 }, cama: { gain: 0.13, verb: 0.2 },
      flauta: { gain: 0.34, pan: 0.08, verb: 0.42 }, sanfona: { gain: 0.31, pan: -0.12, verb: 0.24 }, coro: { gain: 0.26, verb: 0.42 }, marimba: { gain: 0.26, pan: 0.35, verb: 0.3 },
    },
    form: [
      { bars: 8, chords: 'G*2 C*2 Em*2 C D', groove: 'rio', pick: '1.3.2.4.3.5.4.3.', pad: true, lines: { flute: '.*32 | .*2 b5*2 g5*2 a5*2 | b5*6 .*2 | g5*3 e5*1 g5*4 | f#5*3 e5*1 d5*4 |' } },
      { bars: 16, chords: 'G*2 Bm*2 C*2 D*2 Em*2 C*2 Am*2 D*2', groove: 'rio', bass: 'R....5..', pick: '1.3.2.4.3.5.4.3.', pad: true, fill: 'leve', lines: { flute: MENU_VERSE } },
      { bars: 16, chords: 'G*2 D*2 Em*2 C*2 G*2 D*2 C*2 G*2', groove: 'rio2', bass: 'R..5..R.', strum: 'd.du.udu', pick: '1.3.4.3.', pad: true, crash: true, fill: 'leve', lines: { sanfona: MENU_CHORUS, choirO: MENU_ANSWER } },
      { bars: 8, chords: 'Em*2 Bm*2 C*2 D*2', groove: 'rio', bass: 'R.....5.', pick: '1.2.3.4.5.4.3.2.', pad: true, swell: true, lines: { flute: MENU_BRIDGE, marimba: '.*16 | b4*1 d5*1 f#5*1 b5*1 f#5*4 | .*8 | .*16 | .*16 |' } },
      { bars: 16, chords: 'G*2 D*2 Em*2 C*2 G*2 D*2 C*2 G*2', groove: 'rio2', bass: 'R..5..R.', strum: 'D.du.uDu', pick: '1.3.4.3.', pad: true, crash: true, lines: { flute: MENU_CHORUS, sanfona: MENU_CHORUS, choirO: MENU_ANSWER } },
      { bars: 8, chords: 'C*2 G*2 Am D G*2', groove: 'rio', bass: 'R.......', pick: '1.3.2.4.3.5.4.3.', pad: true, lines: { marimba: 'g5*2 e5*2 c5*4 | e5*2 d5*2 c5*4 | d5*2 b4*2 g4*4 | b4*2 d5*2 g5*4 | e5*2 c5*2 a4*4 | f#5*2 d5*2 a4*4 | b4*2 d5*2 g5*4 | .*8 |' } },
    ],
  },

  /** "Oficina do Seu Zé" */
  garage: {
    bpm: 92, swing: 0.16, scale: 'c d e f g a b',
    mix: {
      tambores: { gain: 0.31, verb: 0.05 }, caixas: { gain: 0.34, pan: 0.2, verb: 0.08 }, palmas: { gain: 0.28, pan: -0.3, verb: 0.08 }, festa: { gain: 0.1, verb: 0.3 },
      baixo: { gain: 0.36 }, cordas: { gain: 0.32, pan: -0.4, verb: 0.1 }, violao: { gain: 0.36, pan: 0.25, verb: 0.12 }, cama: { gain: 0.09, verb: 0.2 },
      flauta: { gain: 0.31, verb: 0.35 }, sanfona: { gain: 0.31, pan: -0.15, verb: 0.2 }, marimba: { gain: 0.38, pan: 0.12, verb: 0.2 },
    },
    form: [
      { bars: 8, chords: 'Cmaj7*2 Am7*2 Dm7*2 G7*2', groove: 'oficina', bass: 'R....R5.', pick: '1.34.2.4' },
      { bars: 16, chords: 'Cmaj7*2 Am7*2 Dm7*2 G7*2 Cmaj7*2 Am7*2 Dm7*2 G7*2', groove: 'oficina', bass: 'R..5..R.', pick: '1.34.2.4', strum: '..x..ux.', lines: { marimba: GARAGE_A } },
      { bars: 8, chords: 'Fmaj7 G7 Em7 Am7 Dm7 G7 Cmaj7*2', groove: 'oficina', bass: 'R..R..5A', strum: '..d..u.x', pick: '1.3.2.4.', pad: true, fill: 'leve', lines: { sanfona: GARAGE_B } },
      { bars: 16, chords: 'Cmaj7*2 Am7*2 Dm7*2 G7*2 Cmaj7*2 Am7*2 Dm7*2 G7*2', groove: 'oficina', bass: 'R..5..R.', pick: '1...4..3', strum: 'd.xu.ux.', lines: { charango: GARAGE_PICK } },
      { bars: 8, chords: 'Fmaj7*2 Em7*2 Dm7*2 G7*2', groove: 'rio', bass: 'R....5..', pick: '1.34.2.4', pad: true, lines: { flute: GARAGE_FLUTE } },
      { bars: 8, chords: 'Fmaj7 G7 Em7 Am7 Dm7 G7 Cmaj7*2', groove: 'oficina', bass: 'R..R..5A', strum: '..d..u.x', pick: '1.3.2.4.', pad: true, lines: { sanfona: GARAGE_B, marimba: '.*4 e5*1 g5*1 a5*2 | .*4 d5*1 f5*1 g5*2 | .*4 b4*1 d5*1 g5*2 | .*4 c5*1 e5*1 a5*2 | .*4 a4*1 d5*1 f5*2 | .*4 b4*1 d5*1 g5*2 | .*2 e5*1 g5*1 c6*4 | .*8 |' } },
    ],
  },

  /** "Remanso da Francesa": nylon strings at first light, a flute answered by the crowd at dusk. */
  river: {
    bpm: 112, swing: 0.08, scale: 'd e f# g a b c#',
    mix: {
      tambores: { gain: 0.36, verb: 0.08 }, caixas: { gain: 0.26, pan: 0.18, verb: 0.12, from: 0.28, full: 0.6 },
      palmas: { gain: 0.25, pan: -0.25, verb: 0.14 }, festa: { gain: 0.14, verb: 0.32 }, baixo: { gain: 0.35 },
      violao: { gain: 0.37, pan: 0.24, verb: 0.14 }, cordas: { gain: 0.27, pan: -0.38, verb: 0.14, from: 0.22, full: 0.6 }, cama: { gain: 0.12, verb: 0.25 },
      flauta: { gain: 0.37, pan: -0.1, verb: 0.38 }, sanfona: { gain: 0.34, pan: -0.12, verb: 0.24 }, marimba: { gain: 0.31, pan: 0.25, verb: 0.31 }, coro: { gain: 0.28, verb: 0.4 },
    },
    form: [
      { bars: 8, chords: 'Dmaj7*2 Bm7*2 Gmaj7*2 A7*2', groove: 'rio', pick: '1.34.2.51.34.5.2', pad: true, lines: {
        marimba: '.*2 a4*1 d5*3 e5*2 | f#5*6 .*2 | d5*3 b4*3 a4*2 | .*8 | .*2 g4*1 b4*3 d5*2 | e5*4 d5*2 b4*2 | c#5*4 a4*4 | .*8 |',
      } },
      { bars: 16, chords: 'Dmaj7*2 Bm7*2 Gmaj7*2 A7*2 D*2 F#m7*2 G*2 Em7 A7', groove: 'remanso', pick: '1.34.2.5', bass: 'R.....5.R..5....', strum: '..d..u.x', fill: 'leve', lines: { flute: RIVER_VERSE } },
      { bars: 8, chords: 'G*2 A*2 F#m7*2 Em7 A7', groove: 'rio2', bass: 'R..5..R.', strum: 'D.du.udu', pad: true, fill: 'rufo', lines: { sanfona: RIVER_LIFT } },
      { bars: 16, chords: RIVER_CHORUS, groove: 'toada', bass: 'R..5..8.', pick: '1.3.4.3.', strum: 'D.duxu.u', crash: true, fill: 'virada', lines: { flute: RIVER_CALL, choirO: RIVER_REPLY } },
      { bars: 8, chords: 'Bm7*2 F#m7*2 G*2 Em7 A7', groove: 'rio', pick: '1.234.32', pad: true, lines: {
        marimba: 'f#5*3 d5*1 b4*2 d5*2 | .*8 | e5*3 c#5*1 a4*2 c#5*2 | .*8 | d5*3 b4*1 g4*2 b4*2 | .*8 | b4*2 g4*2 e4*4 | a4*6 .*2 |',
      } },
      { bars: 16, chords: 'Dmaj7*2 Bm7*2 Gmaj7*2 A7*2 D*2 F#m7*2 G*2 Em7 A7', groove: 'remanso', bass: 'R..5..R.', strum: 'd.du.u.x', pick: '1.34.2.5', swell: true, fill: 'leve', lines: { sanfona: RIVER_VERSE } },
      { bars: 16, chords: RIVER_CHORUS, groove: 'cheia', bass: 'R..5..8.', strum: 'D.du.uDu', pad: true, crash: true, fill: 'leve', lines: { sanfona: RIVER_CALL, choirO: RIVER_REPLY, marimba: RIVER_REPLY } },
    ],
  },

  /** "Tá na rua o motocar" */
  city: {
    bpm: 128, scale: 'a b c d e f g g#',
    mix: {
      tambores: { gain: 0.41, verb: 0.05 }, caixas: { gain: 0.24, pan: 0.12, verb: 0.08, from: 0.3, full: 0.5 }, palmas: { gain: 0.27, pan: -0.22, verb: 0.08 },
      festa: { gain: 0.17, verb: 0.25, from: 0.35, full: 0.6 }, baixo: { gain: 0.36, from: 0.08, full: 0.25 }, cordas: { gain: 0.3, pan: -0.32, verb: 0.1 },
      violao: { gain: 0.3, pan: 0.3, verb: 0.1 }, cama: { gain: 0.1, verb: 0.15 }, flauta: { gain: 0.42, pan: 0.1, verb: 0.32, from: 0.2, full: 0.4 },
      sanfona: { gain: 0.4, pan: -0.08, verb: 0.18, from: 0.2, full: 0.45 }, metais: { gain: 0.27, pan: 0.2, verb: 0.22, from: 0.55, full: 0.8 }, coro: { gain: 0.26, verb: 0.3, from: 0.45, full: 0.7 },
    },
    form: [
      { bars: 8, chords: 'Am*2 G*2 F*2 E*2', groove: 'chama', pad: true, fill: 'rufo', lines: { charango: CITY_RIFF } },
      { bars: 16, chords: 'Am*2 G*2 F*2 E*2 Am*2 G*2 F Dm E Am', groove: 'toada', bass: 'R...5...', strum: 'D.du.udu', crash: true, fill: 'leve', lines: { flute: CITY_VERSE } },
      { bars: 8, chords: 'F*2 G*2 Am F G*2', groove: 'toada', bass: 'R..R..5.', strum: 'D.du.udu', pad: true, fill: 'breque', swell: true, lines: { sanfona: CITY_PRE, choirO: 'a4*8 | c5*8 | b4*8 | d5*8 | c5*8 | c5*8 | b4*8 | d5*2 .*6 |' } },
      { bars: 16, chords: 'C*2 G*2 Am*2 F*2 C*2 G*2 F*2 G C', groove: 'cheia', bass: 'R..R.R5.', strum: 'D.duxuDu', pad: true, crash: true, fill: 'rufo', lines: { sanfona: CITY_CALL, 'flute+': CITY_CALL, choirO: CITY_ANSWER, brass: CITY_STABS } },
      { bars: 8, chords: 'Am G F E Am G F E', groove: 'cheia', bass: 'R..R..8.', strum: 'D.duxuDu', crash: true, fill: 'virada', lines: {
        brass: 'e5*1 e5*1 .*1 e5*2 d5*1 c5*2 | d5*1 d5*1 .*1 d5*2 c5*1 b4*2 | c5*1 c5*1 .*1 c5*2 b4*1 a4*2 | b4*1 b4*2 g#4*1 e4*4 | e5*1 e5*1 .*1 e5*2 d5*1 c5*2 | d5*1 d5*1 .*1 d5*2 c5*1 b4*2 | c5*1 c5*1 .*1 c5*2 b4*1 a4*2 | g#4*1 b4*1 d5*1 e5*1 e5*4 |',
        choirE: 'a4*8 | g4*8 | a4*8 | g#4*8 | c5*8 | b4*8 | a4*8 | b4*8 |',
      } },
      { bars: 16, chords: 'Am*2 G*2 F*2 E*2 Am*2 G*2 F Dm E Am', groove: 'toada', bass: 'R..5R.5.', strum: 'D.du.udu', pickOn: 'charango', pick: '..3.5...', fill: 'leve', lines: { sanfona: CITY_VERSE_2, flute: CITY_ECHO } },
      { bars: 8, chords: 'F*2 G*2 Am F G*2', groove: 'toada', bass: 'R..R..5.', strum: 'D.duxudu', pad: true, fill: 'breque', swell: true, lines: { sanfona: CITY_PRE, flute: CITY_PRE, choirO: 'a4*8 | c5*8 | b4*8 | d5*8 | c5*8 | c5*8 | b4*8 | d5*2 .*6 |' } },
      { bars: 16, chords: 'C*2 G*2 Am*2 F*2 C*2 G*2 F*2 G C', groove: 'cheia', bass: 'R..R.R5.', strum: 'D.duxuDu', pad: true, crash: true, fill: 'virada', lines: { choirO: CITY_ALL, sanfona: CITY_ALL, brass: CITY_STABS } },
      { bars: 16, chords: 'Dm*2 Am*2 E*2 Am*2 Dm*2 Am*2 F G E*2', groove: 'quebra', bass: 'R..R....', crash: true, fill: 'rufo', swell: true, lines: {
        choirE: 'f5*3 e5*3 d5*2 | d5*6 .*2 | e5*3 d5*3 c5*2 | c5*6 .*2 | d5*3 c5*3 b4*2 | b4*4 g#4*4 | a4*3 b4*3 c5*2 | a4*6 .*2 | f5*3 e5*3 d5*2 | f5*6 .*2 | e5*3 d5*3 c5*2 | e5*6 .*2 | f5*3 e5*3 c5*2 | d5*3 e5*3 g5*2 | e5*8 | e5*4 .*4 |',
        flute: '.*8 | .*2 a5*2 f5*1 e5*1 d5*2 | .*8 | .*2 a5*2 e5*1 d5*1 c5*2 | .*8 | .*2 b5*2 g#5*1 e5*1 b4*2 | .*8 | .*2 c6*2 a5*1 e5*1 c5*2 | .*8 | .*2 a5*2 f5*1 a5*1 d6*2 | .*8 | .*2 e5*2 a5*1 c6*1 e6*2 | .*16 | e6*3 d6*1 b5*2 g#5*2 | b5*2 d6*2 e6*4 |',
      } },
      { bars: 16, chords: 'C*2 G*2 Am*2 F*2 C*2 G*2 F*2 G C', groove: 'cheia', bass: 'R..R.R5.', strum: 'D.duxuDu', pad: true, crash: true, fill: 'virada', lines: { choirO: CITY_ALL, 'flute+': CITY_CALL, sanfona: CITY_CALL, brass: CITY_STABS } },
      { bars: 8, chords: 'Am*2 G*2 F*2 E*2', groove: 'toada', bass: 'R...5...', strum: 'd.du.udu', pad: true, crash: true, lines: { charango: CITY_RIFF, choirO: 'a4*16 | g4*16 | a4*16 | g#4*8 | b4*6 .*2 |' } },
    ],
  },

  /** "Racha na Orla" */
  race: {
    bpm: 144, scale: 'e f# g a b c d d#',
    mix: {
      tambores: { gain: 0.34, verb: 0.04 }, caixas: { gain: 0.27, pan: 0.1, verb: 0.07 }, palmas: { gain: 0.22, pan: -0.22, verb: 0.06 }, festa: { gain: 0.18, verb: 0.2 },
      baixo: { gain: 0.37 }, cordas: { gain: 0.3, pan: -0.3, verb: 0.08 }, cama: { gain: 0.08, verb: 0.12 }, flauta: { gain: 0.39, pan: 0.15, verb: 0.25 },
      sanfona: { gain: 0.43, pan: -0.08, verb: 0.14 }, metais: { gain: 0.4, pan: 0.12, verb: 0.18 }, coro: { gain: 0.29, verb: 0.28, from: 0, full: 0.4 },
    },
    form: [
      { bars: 8, chords: 'Em*8', groove: 'chama', bass: 'R.R.R.R.', pickOn: 'charango', pick: '1343134313431353', fill: 'rufo', swell: true },
      { bars: 16, chords: 'Em*2 C D Em*2 C B Em*2 C D Em C B*2', groove: 'corrida', bass: 'RRR.RR5.', strum: 'D.xuD.xu', crash: true, fill: 'breque', lines: { brass: RACE_THEME } },
      { bars: 16, chords: 'Am*2 Em*2 D*2 G B Am*2 Em*2 D*2 C B', groove: 'corrida', bass: 'R.RR.R5.', strum: 'D.duxudu', fill: 'virada', lines: { sanfona: RACE_RUN } },
      { bars: 16, chords: 'C*2 D*2 Em*4 C*2 D*2 B*4', groove: 'corrida', bass: 'R..R.RR.', strum: 'DuxuDuxu', pad: true, crash: true, fill: 'breque', lines: { choirO: RACE_CHORUS, brass: RACE_FANFARE } },
      { bars: 8, chords: 'Em*8', groove: 'solo', bass: 'R..R..R.', crash: true, fill: 'virada', swell: true, lines: { charango: 'e5*1 g5*1 b5*1 g5*1 e5*1 g5*1 b5*2 | .*8 | e5*1 g5*1 b5*1 g5*1 e5*1 d5*1 b4*2 | .*8 | e5*1 g5*1 b5*1 g5*1 e5*1 g5*1 b5*2 | .*8 | d5*1 e5*1 g5*1 a5*1 b5*1 a5*1 g5*2 | e5*2 .*6 |' } },
      { bars: 16, chords: 'Em*2 C D Em*2 C B Em*2 C D Em C B*2', groove: 'corrida', bass: 'RRR.RR5.', strum: 'D.xuD.xu', crash: true, fill: 'breque', lines: { brass: RACE_THEME, 'flute+': RACE_THEME } },
      { bars: 16, chords: 'C*2 D*2 Em*4 C*2 D*2 B*4', groove: 'corrida', bass: 'R..R.RR.', strum: 'DuxuDuxu', pad: true, crash: true, fill: 'virada', lines: { choirO: RACE_CHORUS, brass: RACE_FANFARE, 'sanfona+': RACE_CHORUS } },
    ],
  },

  /** "Boi na arena" */
  festival: {
    bpm: 130, scale: 'e f# g a b c d d#',
    mix: {
      tambores: { gain: 0.38, verb: 0.12 }, caixas: { gain: 0.26, pan: 0.12, verb: 0.14 }, palmas: { gain: 0.24, pan: -0.2, verb: 0.16 }, festa: { gain: 0.26, verb: 0.35 },
      baixo: { gain: 0.36 }, cordas: { gain: 0.28, pan: -0.32, verb: 0.12 }, cama: { gain: 0.1, verb: 0.25 }, flauta: { gain: 0.39, pan: 0.15, verb: 0.35 },
      sanfona: { gain: 0.39, pan: -0.1, verb: 0.22 }, metais: { gain: 0.4, pan: 0.12, verb: 0.3 }, coro: { gain: 0.38, verb: 0.42 },
    },
    form: [
      { bars: 8, chords: 'Em*8', groove: 'solo', crash: true, fill: 'virada', swell: true, lines: { brass: '.*32 | b4*8 | b4*8 | e5*8 | d#5*4 f#5*4 |' } },
      { bars: 16, chords: 'Em*2 C*2 G*2 D*2 Em*2 C*2 Am*2 B*2', groove: 'batucada', bass: 'R..R.R5.', strum: 'D.duxuDu', crash: true, fill: 'rufo', lines: { brass: FEST_THEME, 'flute+': FEST_THEME } },
      { bars: 16, chords: 'Em*2 D*2 C*2 B*2 Em*2 D*2 C Am B*2', groove: 'cheia', bass: 'R..R..5.', strum: 'D.du.udu', fill: 'rufo', lines: { sanfona: FEST_CALL, flute: FEST_CALL, choirO: FEST_CROWD } },
      { bars: 8, chords: 'C*2 D*2 Em C D*2', groove: 'cheia', bass: 'R..R..8.', strum: 'D.duxuDu', pad: true, crash: true, fill: 'breque', swell: true, lines: { sanfona: FEST_PRE, brass: FEST_LIFT } },
      { bars: 16, chords: 'G*2 D*2 Em*2 C*2 G*2 D*2 C D G*2', groove: 'batucada', bass: 'R..R.R5.', strum: 'D.duxuDu', pad: true, crash: true, fill: 'virada', lines: { choirO: FEST_HOOK, brass: FEST_REPLY, sanfona: FEST_HOOK } },
      { bars: 8, chords: 'Em*8', groove: 'solo', crash: true, fill: 'virada', lines: { choirE: '.*8 | e5*3 d5*3 e5*2 | .*8 | b4*3 d5*3 e5*2 | .*8 | g5*3 f#5*3 e5*2 | .*8 | b4*3 d5*3 e5*2 |' } },
      { bars: 16, chords: 'Em*2 D*2 C*2 B*2 Em*2 D*2 C Am B*2', groove: 'batucada', bass: 'R..R..5.', strum: 'D.duxudu', fill: 'rufo', lines: { brass: FEST_CALL, flute: FEST_CALL, choirO: FEST_CROWD } },
      { bars: 8, chords: 'C*2 D*2 Em C D*2', groove: 'cheia', bass: 'R..R..8.', strum: 'D.duxuDu', pad: true, crash: true, fill: 'breque', swell: true, lines: { sanfona: FEST_PRE, brass: FEST_LIFT, choirA: FEST_LIFT } },
      { bars: 16, chords: 'G*2 D*2 Em*2 C*2 G*2 D*2 C D G*2', groove: 'batucada', bass: 'R..R.R5.', strum: 'D.duxuDu', pad: true, crash: true, fill: 'virada', lines: { choirO: FEST_HOOK, brass: FEST_REPLY, 'flute+': FEST_HOOK } },
      { bars: 8, chords: 'Em D C B Em D C*2', groove: 'quebra', bass: 'R..R....', pad: true, crash: true, fill: 'rufo', swell: true, lines: { choirA: 'b4*8 | a4*8 | g4*8 | f#4*8 | e5*8 | d5*8 | e5*8 | g5*6 .*2 |' } },
      { bars: 16, up: 2, chords: 'G*2 D*2 Em*2 C*2 G*2 D*2 C D G*2', groove: 'batucada', bass: 'R..R.R5.', strum: 'D.duxuDu', pad: true, crash: true, fill: 'virada', lines: { choirO: FEST_HOOK, brass: FEST_REPLY, sanfona: FEST_HOOK, 'flute+': FEST_HOOK } },
    ],
  },
};
