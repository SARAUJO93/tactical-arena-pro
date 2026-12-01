import { describe, expect, it } from 'vitest';
import { clampScenePreset, getScenePreset, isScenePresetId } from './SceneComposer';

describe('SceneComposer', () => {
  it('valida presets y devuelve Arena por defecto', () => {
    expect(isScenePresetId('cinematic')).toBe(true);
    expect(isScenePresetId('unknown')).toBe(false);
    expect(getScenePreset('arena').hudScale).toBe(1);
  });

  it('define posiciones diferenciadas para escena cinemática', () => {
    const preset = getScenePreset('cinematic');
    expect(preset.hudInset).toBe(18);
    expect(preset.notificationTop).toBe(6);
  });

  it('acota controles editables del compositor', () => {
    const preset = clampScenePreset(getScenePreset('arena'), {
      hudInset: 999,
      notificationTop: -5,
      victoryInset: 35,
    });
    expect(preset.hudInset).toBe(40);
    expect(preset.notificationTop).toBe(0);
    expect(preset.victoryInset).toBe(30);
  });
});
