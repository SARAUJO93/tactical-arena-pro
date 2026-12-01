import {
  clampScenePreset,
  getScenePreset,
  isScenePresetId,
  ScenePresetId,
} from './SceneComposer';
import { SceneLibrary } from './SceneLibrary';

const STORAGE_KEY = 'tactical_arena_scene_preset_v1';
const OVERRIDE_KEY = 'tactical_arena_scene_override_v1';

export class SceneComposerManager {
  private currentId: ScenePresetId = 'arena';
  readonly library = new SceneLibrary();
  private overrides: Partial<{
    hudInset: number;
    notificationTop: number;
    victoryInset: number;
  }> = {};

  constructor() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (isScenePresetId(saved)) this.currentId = saved;
      const overrideRaw = localStorage.getItem(OVERRIDE_KEY);
      if (overrideRaw) {
        const parsed = JSON.parse(overrideRaw) as unknown;
        if (parsed && typeof parsed === 'object') {
          this.overrides = parsed as typeof this.overrides;
        }
      }
    } catch {
      // Mantiene la composición Arena.
    }
  }

  getCurrentId(): ScenePresetId {
    return this.currentId;
  }

  apply(id: ScenePresetId): void {
    this.currentId = id;
    const preset = clampScenePreset(getScenePreset(id), this.overrides);
    const root = document.documentElement;
    root.dataset.scenePreset = id;
    root.style.setProperty('--scene-hud-inset', `${preset.hudInset}px`);
    root.style.setProperty('--scene-hud-scale', String(preset.hudScale));
    root.style.setProperty('--scene-notification-top', `${preset.notificationTop}%`);
    root.style.setProperty('--scene-notification-side', `${preset.notificationSideInset}%`);
    root.style.setProperty('--scene-notification-scale', String(preset.notificationScale));
    root.style.setProperty('--scene-victory-inset', `${preset.victoryInset}%`);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // No bloquea la escena si storage está disponible.
    }
  }

  init(): void {
    this.apply(this.currentId);
  }

  setOverrides(overrides: Partial<{
    hudInset: number;
    notificationTop: number;
    victoryInset: number;
  }>): void {
    this.overrides = clampScenePreset(getScenePreset(this.currentId), overrides);
    try {
      localStorage.setItem(
        OVERRIDE_KEY,
        JSON.stringify({
          hudInset: this.overrides.hudInset,
          notificationTop: this.overrides.notificationTop,
          victoryInset: this.overrides.victoryInset,
        })
      );
    } catch {
      // La escena mantiene el override en memoria.
    }
    this.apply(this.currentId);
  }

  resetOverrides(): void {
    this.overrides = {};
    try {
      localStorage.removeItem(OVERRIDE_KEY);
    } catch {
      // La escena se resetea igualmente en memoria.
    }
    this.apply(this.currentId);
  }

  saveScene(name: string) {
    const preset = clampScenePreset(getScenePreset(this.currentId), this.overrides);
    return this.library.save(name, this.currentId, preset);
  }

  loadScene(id: string): boolean {
    const scene = this.library.list().find((item) => item.id === id);
    if (!scene) return false;
    this.currentId = scene.basePreset;
    this.overrides = {
      hudInset: scene.preset.hudInset,
      notificationTop: scene.preset.notificationTop,
      victoryInset: scene.preset.victoryInset,
    };
    this.apply(this.currentId);
    return true;
  }
}
