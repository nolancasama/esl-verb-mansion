import type { Area } from './architecture';

export interface Practical {
  /** Lamps other than the study's desk lamp are wall sconces (ceilings are not drawn in the room view). */
  kind: 'lamp' | 'candle' | 'fire' | 'window' | 'magic';
  position: [number, number, number];
  color: number;
  /** Diameter of the halo, in metres. */
  size: number;
  /** The chandelier supplies its own candle geometry. */
  chandelier?: boolean;
  /** Hung only in the first-person view: the room view shows no ceiling, so a low chandelier would float mid-frame. */
  eyesOnly?: boolean;
}

export interface Lighting {
  hemisphere: { sky: number; ground: number; intensity: number };
  /** Azimuth in degrees from +z towards +x, elevation above the floor. */
  key: { color: number; intensity: number; azimuth: number; elevation: number };
  /** Ordered by priority for the point-light budget. */
  practicals: Practical[];
}

const amber = 0xffb661;
const moon = 0x8fa6d8;

export const lighting: Record<Area, Lighting> = {
  foyer: {
    hemisphere: { sky: 0xffe9c8, ground: 0x2a1c22, intensity: 1.7 },
    key: { color: 0xffd9a8, intensity: 1.6, azimuth: -36, elevation: 58 },
    practicals: [{ kind: 'candle', position: [0, 3.8, 4.75], color: amber, size: 3.3, chandelier: true }],
  },
  hall: {
    hemisphere: { sky: 0xffe6c0, ground: 0x231a2a, intensity: 1.75 },
    key: { color: 0xb8c8ff, intensity: 1.5, azimuth: -32, elevation: 60 },
    practicals: [
      { kind: 'candle', position: [0, 5.95, -2.4], color: amber, size: 4.6, chandelier: true },
      { kind: 'window', position: [0, 6.1, -10.7], color: moon, size: 5 },
    ],
  },
  study: {
    hemisphere: { sky: 0xffd9a6, ground: 0x24160f, intensity: 1.6 },
    key: { color: 0xffc98a, intensity: 1.55, azimuth: -54, elevation: 54 },
    practicals: [
      { kind: 'lamp', position: [-10.85, 1.22, -8.7], color: amber, size: 1.5 },
      { kind: 'fire', position: [-12.2, .42, -8.78], color: 0xff8730, size: 2.2 },
    ],
  },
  sitting: {
    hemisphere: { sky: 0xffe2b0, ground: 0x2c1d16, intensity: 1.75 },
    key: { color: 0xffd79a, intensity: 1.6, azimuth: -40, elevation: 58 },
    practicals: [
      { kind: 'fire', position: [-12.42, .35, 4.5], color: 0xff903a, size: 1.8 },
      { kind: 'lamp', position: [-8.4, 2.05, -.8], color: amber, size: 2.2 },
    ],
  },
  gallery: {
    hemisphere: { sky: 0xffe8cc, ground: 0x281c26, intensity: 1.65 },
    key: { color: 0xffe0b8, intensity: 1.55, azimuth: 26, elevation: 59 },
    practicals: [{ kind: 'candle', position: [8.4, 3.1, 4.5], color: amber, size: 2.6, chandelier: true }],
  },
  service: {
    hemisphere: { sky: 0xe6e6f0, ground: 0x1e1c22, intensity: 1.55 },
    key: { color: 0xffe3c0, intensity: 1.5, azimuth: 45, elevation: 57 },
    practicals: [{ kind: 'lamp', position: [-1.6, 2.0, -13.8], color: 0xffcc86, size: 1.8 }],
  },
  dog: {
    hemisphere: { sky: 0xfff0dc, ground: 0x30241e, intensity: 1.8 },
    key: { color: 0xffe4c4, intensity: 1.5, azimuth: -18, elevation: 62 },
    practicals: [{ kind: 'lamp', position: [-8.2, 2.0, -15.8], color: 0xffd79b, size: 2.1 }],
  },
  storage: {
    hemisphere: { sky: 0xd0d4e4, ground: 0x16151c, intensity: 1.45 },
    key: { color: 0xc8d4f0, intensity: 1.35, azimuth: -25, elevation: 42 },
    practicals: [{ kind: 'window', position: [-11, 1.85, -22.75], color: moon, size: 1.6 }],
  },
  kitchen: {
    hemisphere: { sky: 0xffe8c4, ground: 0x2c2018, intensity: 1.7 },
    key: { color: 0xffdcae, intensity: 1.6, azimuth: 32, elevation: 59 },
    practicals: [
      { kind: 'lamp', position: [-5.3, 2.05, -18.25], color: 0xffc179, size: 1.85 },
      { kind: 'lamp', position: [-2, 2.05, -22.8], color: amber, size: 2.1 },
    ],
  },
  greenhouse: {
    hemisphere: { sky: 0xd8f0e4, ground: 0x14261e, intensity: 1.6 },
    key: { color: 0xb8cff0, intensity: 1.6, azimuth: -42, elevation: 62 },
    practicals: [{ kind: 'window', position: [9.5, 3.6, -24.8], color: moon, size: 3.4 }],
  },
  aquarium: {
    hemisphere: { sky: 0xc4f0ec, ground: 0x0e2a30, intensity: 1.6 },
    key: { color: 0xb0f0e6, intensity: 1.5, azimuth: 23, elevation: 56 },
    practicals: [{ kind: 'magic', position: [13.4, 1.65, -13.8], color: 0x68ebd8, size: 2.3 }],
  },
  music: {
    hemisphere: { sky: 0xffdcb4, ground: 0x2a1820, intensity: 1.65 },
    key: { color: 0xffcf96, intensity: 1.55, azimuth: 36, elevation: 60 },
    practicals: [{ kind: 'candle', position: [9.75, 3.65, -3.6], color: amber, size: 3.3, chandelier: true, eyesOnly: true }],
  },
};
