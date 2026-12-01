import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertManager } from './AlertManager';

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

describe('AlertManager', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new FakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('desactiva y persiste una alerta', () => {
    const manager = new AlertManager();
    manager.setEnabled('mvp', false);

    expect(manager.get('mvp').enabled).toBe(false);
    expect(JSON.parse(localStorage.getItem('tactical_arena_alert_config_v1') || '{}').mvp.enabled).toBe(false);
  });

  it('limita la duración a los límites configurables', () => {
    const manager = new AlertManager();
    manager.setDuration('victory', 99999);
    expect(manager.get('victory').durationMs).toBe(10000);
  });
});
