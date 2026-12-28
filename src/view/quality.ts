/**
 * Graphical quality presets. Every preset draws the same geometry and the same objects, so puzzle visibility, collision,
 * monster detection and difficulty never depend on the preset, and switching applies live without a reload (a reload
 * would lose progress). Presets only change how expensively that one scene is rendered.
 */
export type QualityPreset = 'chromebook' | 'standard' | 'high';

export interface QualitySettings {
  /** Fraction of the CSS pixel size rendered (before the adaptive scale). */
  renderScale: number;
  /** Upper bound for devicePixelRatio x renderScale. */
  maxPixelRatio: number;
  /** Lowest render scale the adaptive guard may drop to when frames are slow; equal to renderScale disables it. */
  minRenderScale: number;
  /** The single shadow-casting key light's map size; 0 turns real-time shadows off (contact decals remain). */
  shadowMapSize: number;
  /** PCF soft filtering of that shadow map. */
  softShadows: boolean;
  /** Multiplier for particle counts and other optional effect instances (1 = the designed amount). */
  particleScale: number;
  /** Real THREE point lights allowed at practical lamps in the active room (emissive + glow cards are always drawn). */
  practicalLights: number;
  /** Texture anisotropy for floors and walls. */
  anisotropy: number;
}

export const PRESETS: Record<QualityPreset, QualitySettings> = {
  chromebook: { renderScale: 1, maxPixelRatio: 1, minRenderScale: 0.7, shadowMapSize: 1024, softShadows: false, particleScale: 0.6, practicalLights: 0, anisotropy: 2 },
  standard: { renderScale: 1, maxPixelRatio: 1.5, minRenderScale: 0.8, shadowMapSize: 2048, softShadows: true, particleScale: 1, practicalLights: 1, anisotropy: 4 },
  high: { renderScale: 1, maxPixelRatio: 2, minRenderScale: 1, shadowMapSize: 2048, softShadows: true, particleScale: 1.5, practicalLights: 3, anisotropy: 8 },
};

export const QUALITY_PRESETS = Object.keys(PRESETS) as QualityPreset[];
export const DEFAULT_QUALITY: QualityPreset = 'chromebook';
const STORAGE_KEY = 'verb-mansion-quality';
const isPreset = (value: unknown): value is QualityPreset => typeof value === 'string' && value in PRESETS;

function initial(): QualityPreset {
  if (typeof location !== 'undefined') {
    const fromUrl = new URLSearchParams(location.search).get('quality');
    if (isPreset(fromUrl)) return fromUrl;
  }
  try { const stored = localStorage.getItem(STORAGE_KEY); if (isPreset(stored)) return stored; } catch { /* storage unavailable */ }
  return DEFAULT_QUALITY;
}

let preset: QualityPreset = initial();
const listeners = new Set<(settings: QualitySettings, preset: QualityPreset) => void>();

export function qualityPreset(): QualityPreset { return preset; }
export function quality(): QualitySettings { return PRESETS[preset]; }

/** Switch preset live and remember it on this device. */
export function setQuality(next: QualityPreset): void {
  if (!isPreset(next) || next === preset) return;
  preset = next;
  try { localStorage.setItem(STORAGE_KEY, next); } catch { /* per-device convenience only */ }
  for (const listener of listeners) listener(PRESETS[preset], preset);
}

/** Called after each switch; returns an unsubscribe function. */
export function onQualityChange(listener: (settings: QualitySettings, preset: QualityPreset) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
