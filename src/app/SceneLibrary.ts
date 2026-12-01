import { ScenePreset, ScenePresetId } from './SceneComposer';

export interface SavedScene {
  id: string;
  name: string;
  basePreset: ScenePresetId;
  savedAt: number;
  preset: ScenePreset;
}

const STORAGE_KEY = 'tactical_arena_scene_library_v1';
const MAX_SCENES = 12;

function isSavedScene(value: unknown): value is SavedScene {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const scene = value as Partial<SavedScene>;
  return typeof scene.id === 'string'
    && typeof scene.name === 'string'
    && (scene.basePreset === 'arena' || scene.basePreset === 'cinematic' || scene.basePreset === 'compact')
    && typeof scene.savedAt === 'number'
    && !!scene.preset
    && typeof scene.preset === 'object';
}

export class SceneLibrary {
  private scenes: SavedScene[] = [];

  constructor() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        this.scenes = parsed.filter(isSavedScene).slice(0, MAX_SCENES);
      }
    } catch {
      this.scenes = [];
    }
  }

  list(): SavedScene[] {
    return this.scenes.map((scene) => structuredClone(scene));
  }

  save(name: string, basePreset: ScenePresetId, preset: ScenePreset): SavedScene {
    const cleanName = name.trim().slice(0, 32) || 'Mi escena';
    const scene: SavedScene = {
      id: `scene_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: cleanName,
      basePreset,
      savedAt: Date.now(),
      preset: structuredClone(preset),
    };
    this.scenes.unshift(scene);
    this.scenes = this.scenes.slice(0, MAX_SCENES);
    this.persist();
    return structuredClone(scene);
  }

  remove(id: string): boolean {
    const next = this.scenes.filter((scene) => scene.id !== id);
    if (next.length === this.scenes.length) return false;
    this.scenes = next;
    this.persist();
    return true;
  }

  exportJson(): string {
    return JSON.stringify({
      version: 1,
      scenes: this.scenes,
    }, null, 2);
  }

  importJson(raw: string): number {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return 0;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 0;
    const data = parsed as { version?: unknown; scenes?: unknown };
    if (data.version !== 1 || !Array.isArray(data.scenes)) return 0;
    const imported = data.scenes.filter(isSavedScene).slice(0, MAX_SCENES);
    this.scenes = imported;
    this.persist();
    return imported.length;
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.scenes));
    } catch {
      // La biblioteca sigue disponible en memoria.
    }
  }
}
