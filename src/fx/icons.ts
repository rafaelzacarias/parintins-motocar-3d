/**
 * Icon atlas for the floating signs, drawn once on a 2D canvas.
 * Every glyph is a small sticker: a heavy dark contour around the whole silhouette, thinner lines inside, flat festive colours.
 */
import * as THREE from 'three';
import type { MarkerSpec } from '../core/contracts';
import { boiShapes } from '../gfx/boiface';
import { releaseCanvas } from '../gfx/canvas';

type IconName = MarkerSpec['icon'];
export const ICONS: IconName[] = [
  'gas', 'fish', 'pax', 'acai', 'tourist', 'move', 'float', 'express', 'race', 'star', 'garage', 'fuel', 'drop', 'boi', 'flag', 'ice', 'feather',
  'feira', 'banana', 'tacaca', 'piracui', 'flau', 'caboquinho', 'agua', 'cerveja',
];
const COLS = 5;
/** Room for every icon plus the two special cells at the end. */
const ROWS = Math.ceil((ICONS.length + 2) / COLS);
/** Cell painted plain white, for untextured parts of the race gate. */
const BLANK = COLS * ROWS - 1;
/** Opaque cell with the ox-head medallion that crowns the race gate. */
const MEDALLION = BLANK - 1;
/** Height of the race banner strip under the icons, in cells. */
const BANNER = 0.625;

const LINE = '#2b1610';
const CREAM = '#fff6e6';
const GOLD = '#ffc52b';
const RED = '#e23a2e';
const BLUE = '#2b6fe4';
const GREEN = '#36a558';
const STEEL = '#c3ced8';
const WOOD = '#a9693a';
const SKIN = '#c98657';

/** A filled shape, a loose line, or free drawing clipped to a shape. */
type Op =
  | { d: string; fill: string; spin?: number }
  | { d: string; line: string; w: number; spin?: number }
  | { clip: string; draw: (g: CanvasRenderingContext2D) => void; spin?: number };

const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
/** Mirrors a hand-written path made only of absolute M / L / C / Z commands. */
const mirror = (d: string) => d.replace(/(-?[\d.]+)[ ,](-?[\d.]+)/g, (_, x, y) => `${-Number(x)} ${y}`);
const both = (d: string, fill: string): Op[] => [{ d, fill }, { d: mirror(d), fill }];

function starPath(r: number, inner: number, cx = 0, cy = 0): string {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const q = i % 2 ? inner : r;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * q).toFixed(2)} ${(cy + Math.sin(a) * q).toFixed(2)}`;
  }
  return `${d}Z`;
}

/** A twenty-litre water jug. */
const JUG = 'M-10 -38H10V-32C10 -25 29 -26 29 -11V37C29 43 26 46 20 46H-20C-26 46 -29 43 -29 37V-11C-29 -26 -10 -25 -10 -32Z';
const HEART = 'M0 24C-26 6 -28 -8 -22 -17C-15 -26 -4 -23 0 -13C4 -23 15 -26 22 -17C28 -8 26 6 0 24Z';

const ox = boiShapes({ k: 0.235, x: -47, y: -51 });

/** Drawn in a 100 x 100 box centred on the origin, y down. */
const GLYPHS: Record<IconName, Op[]> = {
  gas: [
    { d: 'M-18 34H18V41C18 44 16 45 14 45H-14C-16 45 -18 44 -18 41Z', fill: '#8b98a5' },
    { d: 'M-15 -17L-14 -38C-14 -45 14 -45 14 -38L15 -17Z', fill: STEEL },
    { d: 'M-28 2C-28 -15 -16 -22 0 -22C16 -22 28 -15 28 2V18C28 33 17 39 0 39C-17 39 -28 33 -28 18Z', fill: CREAM },
    { clip: 'M-28 2C-28 -15 -16 -22 0 -22C16 -22 28 -15 28 2V18C28 33 17 39 0 39C-17 39 -28 33 -28 18Z', draw: (g) => { g.fillStyle = '#dccbb0'; g.fill(new Path2D('M12 -30H40V50H4C22 34 24 0 12 -30Z')); } },
    { d: 'M-8 -38H-3V-29H-8Z M3 -38H8V-29H3Z', fill: LINE },
    { d: 'M1 -14C4 -4 14 1 14 14C14 24 8 30 0 30C-8 30 -14 24 -14 14C-14 8 -11 4 -8 -1C-7 4 -5 6 -2 6C-4 -2 -2 -9 1 -14Z', fill: '#ff6a1f' },
    { d: 'M0 9C3 14 7 16 7 22C7 27 4 30 0 30C-4 30 -7 27 -7 22C-7 17 -3 14 0 9Z', fill: GOLD },
  ],
  fish: [
    { d: 'M-26 3L-47 -17C-42 -3 -42 9 -47 23Z', fill: RED, spin: -14 },
    { d: 'M-12 -14C-4 -31 14 -29 19 -14Z', fill: RED, spin: -14 },
    { d: 'M-6 15C-3 28 8 28 12 14Z', fill: RED, spin: -14 },
    { d: 'M-32 3C-20 -21 16 -26 39 -3C42 0 42 4 38 7C16 26 -18 23 -32 3Z', fill: '#d7ecee', spin: -14 },
    { clip: 'M-32 3C-20 -21 16 -26 39 -3C42 0 42 4 38 7C16 26 -18 23 -32 3Z', spin: -14, draw: (g) => {
      g.fillStyle = '#5fb0b9';
      g.fill(new Path2D('M-40 -30H50V-4C20 -14 -14 -12 -40 4Z'));
      g.strokeStyle = '#3f8b95';
      g.lineWidth = 2.2;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.arc(-20 + i * 9 + (j % 2) * 4.5, -9 + j * 7, 5, -1.1, 1.1); g.stroke(); }
    } },
    { d: 'M17 -15C11 -5 11 8 18 16', line: LINE, w: 3.4, spin: -14 },
    { d: dot(28, -4, 4.2), fill: '#ffffff', spin: -14 },
    { d: dot(29, -4, 2), fill: LINE, spin: -14 },
  ],
  pax: [
    { d: 'M14 12L27 -21L38 -16L27 20Z', fill: SKIN },
    { d: dot(34, -24, 7), fill: SKIN },
    { d: 'M-32 45C-32 12 -24 -3 -6 -3C8 -3 15 2 19 10L25 1L33 7L25 26V45Z', fill: GOLD },
    { d: 'M-13 -4C-10 5 -2 5 1 -4L-1 -12H-11Z', fill: SKIN },
    { d: dot(-6, -23, 14), fill: SKIN },
    { d: 'M-21 -21C-23 -38 -14 -43 -4 -42C8 -41 11 -31 8 -20C6 -28 0 -31 -6 -31C-13 -31 -18 -28 -21 -21Z', fill: '#4a2a1c' },
    { d: 'M-13 -17C-10 -12 -3 -12 0 -17', line: LINE, w: 3 },
    { d: `${dot(-12, -23, 1.9)}${dot(0, -23, 1.9)}`, fill: LINE },
  ],
  acai: [
    { d: 'M17 -12L33 -43L42 -39L27 -6Z', fill: STEEL },
    { d: 'M-34 2C-32 -19 -15 -28 0 -28C15 -28 32 -19 34 2Z', fill: '#6d2580' },
    { clip: 'M-34 2C-32 -19 -15 -28 0 -28C15 -28 32 -19 34 2Z', draw: (g) => { g.fillStyle = '#9a45ad'; g.fill(new Path2D('M-34 -6C-26 -22 -12 -30 2 -30C-10 -22 -20 -14 -22 4H-40Z')); } },
    { d: dot(-11, -12, 7.5), fill: '#ffe7a0' },
    { d: dot(6, -17, 7.5), fill: '#ffe7a0' },
    { d: `${dot(-11, -12, 1.6)}${dot(6, -17, 1.6)}`, fill: '#c9963a' },
    { d: `${dot(17, -7, 2.6)}${dot(-22, -4, 2.6)}${dot(1, -5, 2.6)}${dot(24, -3, 2.2)}`, fill: '#e0a24c' },
    { d: 'M-13 36H13L17 45H-17Z', fill: '#7c4a26' },
    { d: 'M-40 1H40C39 27 21 39 0 39C-21 39 -39 27 -40 1Z', fill: WOOD },
    { d: 'M-30 13L-22 22L-14 13L-6 22L2 13L10 22L18 13L26 22L31 14', line: CREAM, w: 3.6 },
  ],
  tourist: [
    { d: 'M-35 -24H-24V-15H-35Z', fill: RED },
    { d: 'M-39 -17H-20L-13 -29H13L20 -17H39C42 -17 44 -15 44 -12V27C44 31 42 33 38 33H-38C-42 33 -44 31 -44 27V-12C-44 -15 -42 -17 -39 -17Z', fill: CREAM },
    { clip: 'M-39 -17H-20L-13 -29H13L20 -17H39C42 -17 44 -15 44 -12V27C44 31 42 33 38 33H-38C-42 33 -44 31 -44 27V-12C-44 -15 -42 -17 -39 -17Z', draw: (g) => { g.fillStyle = '#3c4654'; g.fillRect(-44, -3, 88, 25); } },
    { d: dot(0, 9, 20), fill: STEEL },
    { d: dot(0, 9, 13.5), fill: '#1c4f86' },
    { clip: dot(0, 9, 13.5), draw: (g) => { g.fillStyle = '#5fb6ef'; g.fill(new Path2D(dot(4, 15, 8))); g.fillStyle = '#ffffff'; g.fill(new Path2D(dot(-5, 3, 3.8))); } },
    { d: 'M26 -11H37V-5H26Z', fill: GOLD },
  ],
  move: [
    { d: 'M-37 27H-27L-29 40H-35Z', fill: '#6d4023' },
    { d: 'M37 27H27L29 40H35Z', fill: '#6d4023' },
    { d: 'M-33 8V-15C-33 -26 -27 -31 -16 -31H16C27 -31 33 -26 33 -15V8Z', fill: RED },
    { d: 'M0 -30V6', line: LINE, w: 3.2 },
    { d: 'M-31 3C-31 -2 -28 -3 -24 -3H-1V18H-31Z', fill: '#ff7258' },
    { d: 'M31 3C31 -2 28 -3 24 -3H1V18H31Z', fill: '#ff7258' },
    { d: 'M-32 17H32V29H-32Z', fill: '#c02a22' },
    { d: 'M-46 4C-46 -5 -31 -5 -31 4V30H-46Z', fill: RED },
    { d: 'M46 4C46 -5 31 -5 31 4V30H46Z', fill: RED },
    { d: `${dot(-16, -17, 2.2)}${dot(16, -17, 2.2)}`, fill: GOLD },
  ],
  float: [
    ...both('M-34 -14C-42 -24 -39 -38 -28 -38C-20 -38 -15 -33 -14 -27Z', '#f59a1f'),
    ...both('M-31 -22C-34 -28 -31 -32 -26 -31C-23 -30 -21 -28 -21 -26Z', LINE),
    { d: 'M0 -33C20 -34 36 -21 36 1C36 14 29 20 23 29C17 39 9 43 0 43C-9 43 -17 39 -23 29C-29 20 -36 14 -36 1C-36 -21 -20 -34 0 -33Z', fill: '#ffb22e' },
    { d: 'M0 7C13 5 22 14 20 26C18 37 9 41 0 41C-9 41 -18 37 -20 26C-22 14 -13 5 0 7Z', fill: CREAM },
    { d: 'M-4 -31H4L0 -18Z', fill: LINE },
    { d: `${dot(-13, -23, 3.6)}${dot(13, -23, 3.6)}${dot(-8, -14, 2.6)}${dot(8, -14, 2.6)}${dot(-26, -13, 3.4)}${dot(26, -13, 3.4)}${dot(-30, 2, 3)}${dot(30, 2, 3)}${dot(-26, 13, 2.8)}${dot(26, 13, 2.8)}`, fill: LINE },
    ...both('M-25 -3C-21 -11 -11 -9 -7 0C-13 4 -21 3 -25 -3Z', '#c8f04e'),
    { d: `${dot(-15, -2.4, 3)}${dot(15, -2.4, 3)}`, fill: LINE },
    { d: 'M-9 10H9C8 18 3 21 0 21C-3 21 -8 18 -9 10Z', fill: '#c5463c' },
    { d: 'M0 21V27M0 27C-3 33 -11 32 -13 27M0 27C3 33 11 32 13 27', line: LINE, w: 3 },
  ],
  express: [
    { d: 'M-37 -16L0 2V43L-37 24Z', fill: '#cf9654' },
    { d: 'M37 -16L0 2V43L37 24Z', fill: '#a9713a' },
    { d: 'M0 -35L37 -16L0 2L-37 -16Z', fill: '#ecbf82' },
    { d: 'M-24 -23L13 -5L23 -10L-14 -28Z', fill: RED },
    { d: 'M13 -5L23 -10V4L18 2L13 9Z', fill: RED },
    { d: 'M-30 1L-11 10V25L-30 16Z', fill: CREAM },
    { d: 'M-26 7L-16 12M-26 13L-19 16', line: LINE, w: 2.6 },
  ],
  race: [
    { d: 'M-38 -43H-30V46H-38Z', fill: WOOD },
    { d: 'M-30 -39C-15 -48 -1 -30 15 -36C26 -40 34 -40 43 -36V12C33 8 26 9 15 14C-1 20 -15 2 -30 11Z', fill: '#ffffff' },
    { clip: 'M-30 -39C-15 -48 -1 -30 15 -36C26 -40 34 -40 43 -36V12C33 8 26 9 15 14C-1 20 -15 2 -30 11Z', draw: (g) => {
      g.fillStyle = '#1d1512';
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        if ((i + j) % 2) continue;
        const x = -30 + i * 14.6, wave = (q: number) => 5 * Math.sin((q + 30) / 12.5);
        g.beginPath();
        g.moveTo(x, -46 + j * 13 + wave(x));
        g.lineTo(x + 14.6, -46 + j * 13 + wave(x + 14.6));
        g.lineTo(x + 14.6, -33 + j * 13 + wave(x + 14.6));
        g.lineTo(x, -33 + j * 13 + wave(x));
        g.fill();
      }
    } },
    { d: dot(-34, -44, 5.5), fill: GOLD },
  ],
  star: [
    { d: starPath(45, 20, 0, 3), fill: GOLD },
    { clip: starPath(45, 20, 0, 3), draw: (g) => {
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2, b = a + Math.PI / 5;
        g.fillStyle = '#ff9d1c';
        g.beginPath();
        g.moveTo(0, 3);
        g.lineTo(Math.cos(a) * 50, 3 + Math.sin(a) * 50);
        g.lineTo(Math.cos(b) * 20, 3 + Math.sin(b) * 20);
        g.fill();
      }
      g.fillStyle = '#ffe89a';
      g.beginPath();
      g.moveTo(0, 3);
      g.lineTo(0, -46);
      g.lineTo(-14, -14);
      g.fill();
    } },
  ],
  garage: [
    { d: 'M-4 -44H4L6 -36L3 -31V4H-3V-31L-6 -36Z', fill: STEEL, spin: -42 },
    { d: 'M-9 2H9V36C9 42 6 45 0 45C-6 45 -9 42 -9 36Z', fill: RED, spin: -42 },
    { d: 'M-3 8V38M3 8V38', line: '#a3231a', w: 2.6, spin: -42 },
    { d: 'M-9 -47V-31L0 -25L9 -31V-47C18 -42 22 -34 22 -27C22 -15 15 -9 8 -6V35C8 47 -8 47 -8 35V-6C-15 -9 -22 -15 -22 -27C-22 -34 -18 -42 -9 -47Z', fill: '#eaf0f5', spin: 42 },
    { d: 'M3 -2V34', line: '#a9b7c4', w: 4, spin: 42 },
    { d: dot(0, 36, 3), fill: LINE, spin: 42 },
  ],
  fuel: [
    { d: 'M13 3H18C23 3 25 6 25 11V25C25 34 37 34 37 25V-10L27 -24', line: LINE, w: 11 },
    { d: 'M13 3H18C23 3 25 6 25 11V25C25 34 37 34 37 25V-10L27 -24', line: '#5b6470', w: 4.6 },
    { d: 'M19 -28L27 -36L42 -20V-5H32V-15Z', fill: STEEL },
    { d: 'M-34 36V-37C-34 -41 -32 -43 -28 -43H7C11 -43 13 -41 13 -37V36Z', fill: RED },
    { d: 'M-26 -35H5V-16H-26Z', fill: '#c9f1ff' },
    { d: 'M-21 -29H-6M-21 -23H-12', line: '#3b7f9c', w: 3 },
    { d: 'M-10.500 -10C-3 1 1 7 1 14C1 21 -4 26 -10.500 26C-17 26 -22 21 -22 14C-22 7 -18 1 -10.500 -10Z', fill: GOLD },
    { d: 'M-40 35H19V45H-40Z', fill: '#8b2119' },
  ],
  drop: [
    { d: 'M-12 -44H12C15 -44 17 -42 17 -39V-3H31C37 -3 39 2 35 6L5 41C2 44 -2 44 -5 41L-35 6C-39 2 -37 -3 -31 -3H-17V-39C-17 -42 -15 -44 -12 -44Z', fill: CREAM },
    { clip: 'M-12 -44H12C15 -44 17 -42 17 -39V-3H31C37 -3 39 2 35 6L5 41C2 44 -2 44 -5 41L-35 6C-39 2 -37 -3 -31 -3H-17V-39C-17 -42 -15 -44 -12 -44Z', draw: (g) => { g.fillStyle = '#efcf96'; g.fill(new Path2D('M6 -50H40V44H-4C20 24 20 8 6 4Z')); } },
  ],
  boi: [
    { d: ox.horns, fill: '#ecd3a6' }, { d: ox.tips, fill: '#5a321d' },
    { d: ox.ears, fill: CREAM }, { d: ox.hollows, fill: '#c0905f' },
    { d: ox.head, fill: CREAM }, { d: ox.nose, fill: LINE }, { d: ox.eyes, fill: LINE },
  ],
  flag: [
    { d: 'M-35 -42H-27V46H-35Z', fill: WOOD },
    { d: 'M-27 -38C-10 -47 10 -31 43 -39L30 -15L43 9C10 16 -10 0 -27 9Z', fill: RED },
    { clip: 'M-27 -38C-10 -47 10 -31 43 -39L30 -15L43 9C10 16 -10 0 -27 9Z', draw: (g) => {
      g.fillStyle = BLUE;
      g.fill(new Path2D('M4 -50H50V20H4Z'));
      g.fillStyle = GOLD;
      g.fill(new Path2D('M0 -50H8V20H0Z'));
    } },
    { d: dot(-31, -43, 5.5), fill: GOLD },
  ],
  ice: [
    { d: 'M-36 -16L0 2V44L-36 25Z', fill: '#a6e3ff' },
    { d: 'M36 -16L0 2V44L36 25Z', fill: '#62b9ee' },
    { d: 'M0 -34L36 -16L0 2L-36 -16Z', fill: '#f0fcff' },
    { d: 'M-28 -4V13M-28 18V20', line: '#ffffff', w: 4.6 },
    { d: 'M12 12L24 6V18Z', fill: '#a6e3ff' },
    { d: 'M29 -47C30 -38 32 -36 41 -35C32 -34 30 -32 29 -23C28 -32 26 -34 17 -35C26 -36 28 -38 29 -47Z', fill: '#ffffff' },
  ],
  feira: [
    { d: 'M-9 -4C-15 -26 -6 -43 11 -48L16 -41C5 -34 3 -20 9 -4Z', fill: GOLD },
    { d: 'M14 -30C16 -44 30 -50 40 -46C40 -34 30 -26 14 -30Z', fill: GREEN },
    { d: dot(-22, -12, 13), fill: RED },
    { d: dot(22, -13, 13), fill: '#ff9a1c' },
    { d: 'M-41 -4H41L32 37C31 42 28 44 23 44H-23C-28 44 -31 42 -32 37Z', fill: WOOD },
    { d: 'M-20 -2L-16 42M0 -2V42M20 -2L16 42', line: '#7c4a26', w: 3.4 },
    { d: 'M-37 12H37M-34 27H34', line: CREAM, w: 3.4 },
  ],
  banana: [
    { d: 'M-6 -38C-30 -20 -42 8 -37 33L-28 38C-20 20 -8 0 4 -30Z', fill: '#eba81a' },
    { d: 'M1 -38C9 -14 21 10 37 28L42 19C35 -4 22 -26 8 -40Z', fill: '#ffe27a' },
    { d: 'M-5 -38C-17 -12 -17 18 -5 43L6 42C9 18 9 -8 7 -36Z', fill: GOLD },
    { d: 'M-10 -47H10L8 -31H-8Z', fill: '#7a9a2a' },
    { d: `${dot(-32, 35, 3.6)}${dot(1, 42, 3.6)}${dot(39, 23, 3.6)}`, fill: LINE },
  ],
  tacaca: [
    { d: 'M-36 -4C-34 -18 -18 -25 0 -25C18 -25 34 -18 36 -4Z', fill: '#f7b916' },
    { d: 'M10 -8C10 -28 26 -38 38 -35C39 -18 28 -7 10 -8Z', fill: GREEN },
    { d: 'M-24 -8C-27 -36 4 -42 9 -18L0 -13C-2 -26 -13 -25 -12 -8Z', fill: '#ff7a3c' },
    { d: 'M-17 36H17L21 45H-21Z', fill: WOOD },
    { d: 'M-42 -7H42C41 22 24 38 0 38C-24 38 -41 22 -42 -7Z', fill: '#5a2a18' },
    { d: 'M-32 12C-24 3 -20 3 -11 12C-4 3 4 3 11 12C20 3 24 3 32 12', line: '#ffb02e', w: 4.4 },
  ],
  piracui: [
    ...[[0, -31], [-13, -12], [13, -12], [-26, 7], [26, 7], [0, 7]].flatMap(([x, y]): Op[] => [{ d: dot(x, y, 14), fill: '#e39a32' }, { d: `M${x - 6} ${y - 5}l5 -3`, line: '#ffe0a0', w: 4 }]),
    { d: 'M-43 13H43L33 40H-33Z', fill: STEEL },
    { d: 'M-27 26H27', line: RED, w: 5 },
  ],
  flau: [
    { d: 'M-13 -20C-13 -27 -6 -29 -5 -33L-15 -47H15L5 -33C6 -29 13 -27 13 -20V29C13 40 8 45 0 45C-8 45 -13 40 -13 29Z', fill: '#7a2f9a', spin: -26 },
    { d: 'M-5 -12V24', line: '#c79bf0', w: 5, spin: -26 },
    { d: 'M-13 -20C-13 -27 -6 -29 -5 -33L-15 -47H15L5 -33C6 -29 13 -27 13 -20V29C13 40 8 45 0 45C-8 45 -13 40 -13 29Z', fill: '#ff8fc0', spin: 22 },
    { d: 'M-5 -12V24', line: '#ffffff', w: 5.4, spin: 22 },
  ],
  caboquinho: [
    { d: 'M-42 12H42C42 28 34 35 24 35H-24C-34 35 -42 28 -42 12Z', fill: '#d28a34' },
    { d: 'M-45 3H45L38 21L30 10L22 23L14 10L6 23L-2 10L-10 23L-18 10L-26 23L-34 10L-40 19Z', fill: '#ff8a12' },
    { d: 'M-43 -7H43V4H-43Z', fill: '#fff2cf' },
    { d: 'M-42 -7C-42 -29 -24 -37 0 -37C24 -37 42 -29 42 -7Z', fill: '#eaa94c' },
    { d: 'M-20 -21C-8 -27 8 -27 20 -21', line: CREAM, w: 5 },
  ],
  agua: [
    { d: JUG, fill: '#d6f3ff' },
    { clip: JUG, draw: (g) => {
      g.fillStyle = '#5bbcf7';
      g.fill(new Path2D('M-34 -13C-18 -20 -6 -6 10 -12C20 -16 28 -15 34 -12V50H-34Z'));
      g.fillStyle = '#2f8fe6';
      g.fill(new Path2D('M14 -12C22 -15 28 -15 34 -12V50H6C18 34 20 8 14 -12Z'));
    } },
    { d: 'M-29 -1H29M-29 32H29', line: '#1c6dc0', w: 3.6 },
    { d: 'M0 2C7 11 11 15 11 20C11 26 6 29 0 29C-6 29 -11 26 -11 20C-11 15 -7 11 0 2Z', fill: '#ffffff' },
    { d: 'M-12 -48H12V-36H-12Z', fill: BLUE },
  ],
  cerveja: [
    ...[-30, -10, 10, 30].flatMap((x): Op[] => [
      { d: `M${x - 7.5} 4V-15C${x - 7.5} -23 ${x - 4} -24 ${x - 4} -31V-40H${x + 4}V-31C${x + 4} -24 ${x + 7.5} -23 ${x + 7.5} -15V4Z`, fill: '#9c5218' },
      { d: `M${x - 5.5} -46H${x + 5.5}V-38H${x - 5.5}Z`, fill: RED },
    ]),
    { d: 'M-44 -7H44V39C44 43 42 45 38 45H-38C-42 45 -44 43 -44 39Z', fill: GOLD },
    { d: 'M-13 1H13V11H-13Z', fill: LINE },
    { d: 'M-43 20H43V34H-43Z', fill: RED },
    { d: 'M-24 27H24', line: CREAM, w: 5 },
  ],
  feather: [
    { d: 'M0 -48C20 -36 24 -4 9 26L2 33H-2L-9 26C-22 -4 -17 -36 0 -48Z', fill: RED, spin: 34 },
    { clip: 'M0 -48C20 -36 24 -4 9 26L2 33H-2L-9 26C-22 -4 -17 -36 0 -48Z', spin: 34, draw: (g) => {
      g.fillStyle = GOLD;
      g.fill(new Path2D('M-30 -8L0 -1L30 -8V50H-30Z'));
      g.fillStyle = BLUE;
      g.fill(new Path2D('M-30 8L0 15L30 8V50H-30Z'));
      g.strokeStyle = 'rgba(43,22,16,.35)';
      g.lineWidth = 2;
      for (let y = -44; y < 40; y += 8) g.stroke(new Path2D(`M-26 ${y - 11}L0 ${y}L26 ${y - 11}`));
    } },
    { d: 'M0 -36V49', line: LINE, w: 6, spin: 34 },
    { d: 'M0 -34V46', line: CREAM, w: 2.6, spin: 34 },
  ],
};

function drawGlyph(g: CanvasRenderingContext2D, ops: Op[]) {
  g.lineJoin = g.lineCap = 'round';
  const each = (fn: (o: Op) => void) => {
    for (const o of ops) {
      g.save();
      if (o.spin) g.rotate((o.spin * Math.PI) / 180);
      fn(o);
      g.restore();
    }
  };
  // Heavy contour of the whole silhouette first, artwork on top.
  each((o) => {
    if (!('fill' in o)) return;
    g.strokeStyle = LINE;
    g.lineWidth = 10;
    g.stroke(new Path2D(o.d));
  });
  each((o) => {
    if ('clip' in o) {
      g.save();
      g.clip(new Path2D(o.clip));
      o.draw(g);
      g.restore();
      g.strokeStyle = LINE;
      g.lineWidth = 3;
      g.stroke(new Path2D(o.clip));
    } else if ('fill' in o) {
      const p = new Path2D(o.d);
      g.fillStyle = o.fill;
      g.fill(p);
      if (o.fill === LINE) return;
      g.strokeStyle = LINE;
      g.lineWidth = 3;
      g.stroke(p);
    } else {
      g.strokeStyle = o.line;
      g.lineWidth = o.w;
      g.stroke(new Path2D(o.d));
    }
  });
}

/** Banner of the race arch: red half, blue half, chequered hems. */
function drawBanner(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#d7141a';
  g.fillRect(0, 0, w / 2, h);
  g.fillStyle = '#0f4fc4';
  g.fillRect(w / 2, 0, w / 2, h);
  const q = h / 9;
  for (let i = 0; i * q < w; i++) {
    for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + j) % 2 ? '#17110f' : '#ffffff';
      g.fillRect(i * q, j * q, q + 1, q + 1);
      g.fillRect(i * q, h - (j + 1) * q, q + 1, q + 1);
    }
  }
  g.fillStyle = GOLD;
  g.fillRect(0, 2 * q, w, q * 0.28);
  g.fillRect(0, h - 2.28 * q, w, q * 0.28);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.font = `${h * 0.47}px Bungee, "Arial Black", sans-serif`;
  g.lineWidth = h * 0.09;
  g.strokeStyle = LINE;
  g.strokeText('PARINTINS', w / 2, h * 0.515, w * 0.66);
  g.fillStyle = CREAM;
  g.fillText('PARINTINS', w / 2, h * 0.515, w * 0.66);
  const emblem = (x: number, d: string, s: number) => {
    g.save();
    g.translate(x, h / 2);
    g.scale(s, s);
    g.strokeStyle = LINE;
    g.lineWidth = 9;
    g.stroke(new Path2D(d));
    g.fillStyle = CREAM;
    g.fill(new Path2D(d));
    g.restore();
  };
  emblem(w * 0.09, HEART, h / 105);
  emblem(w * 0.91, starPath(27, 11.5, 0, 2), h / 108);
}

export interface IconAtlas {
  texture: THREE.CanvasTexture;
  /** Cells per row and texture height in cells, for the shader. */
  cols: number;
  rows: number;
  /** UV rectangle of the banner: u0, v0, u1, v1. */
  banner: [number, number, number, number];
  /** UV of a white texel. */
  blank: [number, number];
  /** Centre and half size of the round ox-head medallion. */
  medallion: { u: number; v: number; ru: number; rv: number };
}

export function createIconAtlas(cell: number): IconAtlas {
  const canvas = document.createElement('canvas');
  const rows = ROWS + BANNER;
  canvas.width = COLS * cell;
  canvas.height = Math.round(rows * cell);
  const g = canvas.getContext('2d')!;
  ICONS.forEach((name, i) => {
    g.save();
    g.translate(((i % COLS) + 0.5) * cell, (Math.floor(i / COLS) + 0.5) * cell);
    g.scale(cell / 116, cell / 116);
    drawGlyph(g, GLYPHS[name]);
    g.restore();
  });
  g.save();
  g.translate(((MEDALLION % COLS) + 0.5) * cell, (Math.floor(MEDALLION / COLS) + 0.5) * cell);
  g.scale(cell / 100, cell / 100);
  g.fillStyle = '#d7141a';
  g.fillRect(-50, -50, 50, 100);
  g.fillStyle = '#0f4fc4';
  g.fillRect(0, -50, 50, 100);
  g.strokeStyle = GOLD;
  g.lineWidth = 7;
  g.stroke(new Path2D(dot(0, 0, 42)));
  g.scale(0.66, 0.66);
  drawGlyph(g, GLYPHS.boi);
  g.restore();
  g.fillStyle = '#ffffff';
  g.fillRect((BLANK % COLS) * cell, Math.floor(BLANK / COLS) * cell, cell, cell);

  const banner = () => {
    g.save();
    g.translate(0, ROWS * cell);
    drawBanner(g, COLS * cell, BANNER * cell);
    g.restore();
  };
  banner();

  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'fx-icons';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // The display font may still be loading: letter the banner again once it is here.
  if (!document.fonts.check('40px Bungee')) {
    document.fonts.load('40px Bungee').then((faces) => {
      if (faces.length === 0) return;
      banner();
      texture.needsUpdate = true;
      releaseCanvas(texture);
    }, () => undefined);
  } else releaseCanvas(texture);
  return {
    texture,
    cols: COLS,
    rows,
    banner: [0, 0, 1, BANNER / rows],
    blank: [((BLANK % COLS) + 0.5) / COLS, 1 - (Math.floor(BLANK / COLS) + 0.5) / rows],
    medallion: { u: ((MEDALLION % COLS) + 0.5) / COLS, v: 1 - (Math.floor(MEDALLION / COLS) + 0.5) / rows, ru: 0.48 / COLS, rv: 0.48 / rows },
  };
}
