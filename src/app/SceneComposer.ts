export type ScenePresetId = 'arena' | 'cinematic' | 'compact';

export interface ScenePreset {
  id: ScenePresetId;
  name: string;
  hudInset: number;
  hudScale: number;
  notificationTop: number;
  notificationSideInset: number;
  notificationScale: number;
  victoryInset: number;
}

export const SCENE_PRESETS: ScenePreset[] = [
  {
    id: 'arena',
    name: 'Arena',
    hudInset: 0,
    hudScale: 1,
    notificationTop: 10.4,
    notificationSideInset: 3,
    notificationScale: 1,
    victoryInset: 13,
  },
  {
    id: 'cinematic',
    name: 'Cinemática',
    hudInset: 18,
    hudScale: 0.88,
    notificationTop: 6,
    notificationSideInset: 10,
    notificationScale: 0.92,
    victoryInset: 24,
  },
  {
    id: 'compact',
    name: 'Compacta',
    hudInset: 6,
    hudScale: 0.94,
    notificationTop: 8,
    notificationSideInset: 5,
    notificationScale: 0.88,
    victoryInset: 8,
  },
];

export function isScenePresetId(value: unknown): value is ScenePresetId {
  return value === 'arena' || value === 'cinematic' || value === 'compact';
}

export function getScenePreset(id: ScenePresetId): ScenePreset {
  return SCENE_PRESETS.find((preset) => preset.id === id) ?? SCENE_PRESETS[0];
}

export function clampScenePreset(
  preset: ScenePreset,
  overrides: Partial<Pick<ScenePreset, 'hudInset' | 'notificationTop' | 'victoryInset'>>
): ScenePreset {
  return {
    ...preset,
    hudInset: Math.max(0, Math.min(40, Math.round(overrides.hudInset ?? preset.hudInset))),
    notificationTop: Math.max(0, Math.min(20, overrides.notificationTop ?? preset.notificationTop)),
    victoryInset: Math.max(0, Math.min(30, overrides.victoryInset ?? preset.victoryInset)),
  };
}
