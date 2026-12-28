import { QUALITY_PRESETS, onQualityChange, qualityPreset, setQuality, type QualityPreset } from '../view/quality';

/** Teacher-facing graphics button beside こわさ: かるい (Chromebook, default) / ふつう / きれい. Switches live. */
const LABEL: Record<QualityPreset, string> = { chromebook: 'かるい', standard: 'ふつう', high: 'きれい' };

export function mountQualityButton(root: ParentNode): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'quality-toggle';
  button.dataset.testid = 'quality-button';
  const paint = () => {
    const preset = qualityPreset();
    button.textContent = `がしつ：${LABEL[preset]}`;
    button.setAttribute('aria-label', `がめんの きれいさ：${LABEL[preset]}`);
  };
  button.addEventListener('click', () => {
    setQuality(QUALITY_PRESETS[(QUALITY_PRESETS.indexOf(qualityPreset()) + 1) % QUALITY_PRESETS.length]);
  });
  onQualityChange(paint);
  paint();
  (root.querySelector('.hud-right') ?? root).append(button);
  return button;
}
