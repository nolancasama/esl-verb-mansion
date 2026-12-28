import type { Area } from './architecture';

export interface Practical {
  kind: 'lamp' | 'candle' | 'fire' | 'window' | 'magic';
  position: [number, number, number];
  color: number;
  /** Diameter of the halo, in metres. */
  size: number;
  /** The chandelier supplies its own candle geometry. */
  chandelier?: boolean;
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
    hemisphere: { sky: 0xfff7ec, ground: 0x76586a, intensity: 1.85 },
    key: { color: 0xffe4bd, intensity: 1.7, azimuth: -36, elevation: 58 },
    practicals: [{ kind: 'candle', position: [0, 3.8, 4.75], color: amber, size: 3.3, chandelier: true }],
  },
  hall: {
    hemisphere: { sky: 0xfff2dc, ground: 0x745574, intensity: 2.15 },
    key: { color: 0xd4e2ff, intensity: 1.85, azimuth: -32, elevation: 60 },
    practicals: [
      { kind: 'candle', position: [0, 5.55, -3.15], color: amber, size: 4.6, chandelier: true },
      { kind: 'window', position: [0, 6.1, -10.7], color: moon, size: 5 },
    ],
  },
  study: {
    hemisphere: { sky: 0xfff0de, ground: 0x644b4b, intensity: 1.9 },
    key: { color: 0xffe1b6, intensity: 1.85, azimuth: -54, elevation: 54 },
    practicals: [
      { kind: 'lamp', position: [-10.85, 1.22, -8.7], color: amber, size: 1.5 },
      { kind: 'fire', position: [-12.83, .42, -6.32], color: 0xff8730, size: 1.85 },
    ],
  },
  sitting: {
    hemisphere: { sky: 0xfff4df, ground: 0x806154, intensity: 1.95 },
    key: { color: 0xffdfab, intensity: 1.85, azimuth: -40, elevation: 58 },
    practicals: [
      { kind: 'fire', position: [-12.42, .35, 4.5], color: 0xff903a, size: 1.8 },
      { kind: 'lamp', position: [-9.5, 2.95, 1.5], color: amber, size: 2.2 },
    ],
  },
  gallery: {
    hemisphere: { sky: 0xfff5ee, ground: 0x755563, intensity: 1.85 },
    key: { color: 0xffebc6, intensity: 1.75, azimuth: 26, elevation: 59 },
    practicals: [{ kind: 'candle', position: [8.4, 3.1, 4.5], color: amber, size: 2.6, chandelier: true }],
  },
  service: {
    hemisphere: { sky: 0xf7f6ff, ground: 0x5f5961, intensity: 1.95 },
    key: { color: 0xffecce, intensity: 1.75, azimuth: 45, elevation: 57 },
    practicals: [{ kind: 'lamp', position: [0, 2.55, -13.72], color: 0xffcc86, size: 1.8 }],
  },
  dog: {
    hemisphere: { sky: 0xfff5e8, ground: 0x846b5d, intensity: 2.05 },
    key: { color: 0xffe7cd, intensity: 1.65, azimuth: -18, elevation: 62 },
    practicals: [{ kind: 'lamp', position: [-9.5, 2.85, -13], color: 0xffd79b, size: 2.1 }],
  },
  storage: {
    hemisphere: { sky: 0xf9f6fa, ground: 0x504c5f, intensity: 2.1 },
    key: { color: 0xffebd2, intensity: 1.45, azimuth: -25, elevation: 62 },
    practicals: [{ kind: 'window', position: [-11, 1.85, -22.75], color: moon, size: 1.6 }],
  },
  kitchen: {
    hemisphere: { sky: 0xfff7eb, ground: 0x786051, intensity: 1.85 },
    key: { color: 0xffe6bd, intensity: 1.85, azimuth: 32, elevation: 59 },
    practicals: [
      { kind: 'lamp', position: [-4.6, 2.5, -18.25], color: 0xffc179, size: 1.85 },
      { kind: 'lamp', position: [-.7, 2.65, -17.4], color: amber, size: 2.1 },
    ],
  },
  greenhouse: {
    hemisphere: { sky: 0xf2fff2, ground: 0x547464, intensity: 2.15 },
    key: { color: 0xd7e5ff, intensity: 1.8, azimuth: -42, elevation: 62 },
    practicals: [{ kind: 'window', position: [9.5, 3.6, -24.8], color: moon, size: 3.4 }],
  },
  aquarium: {
    hemisphere: { sky: 0xe3fffe, ground: 0x48767b, intensity: 2.1 },
    key: { color: 0xe0fff3, intensity: 1.85, azimuth: 23, elevation: 56 },
    practicals: [{ kind: 'magic', position: [13.4, 1.65, -13.8], color: 0x68ebd8, size: 2.3 }],
  },
  music: {
    hemisphere: { sky: 0xfff1e2, ground: 0x795263, intensity: 1.95 },
    key: { color: 0xffdfb1, intensity: 1.85, azimuth: 36, elevation: 60 },
    practicals: [{ kind: 'candle', position: [9.75, 3.65, -3.6], color: amber, size: 3.3, chandelier: true }],
  },
};
