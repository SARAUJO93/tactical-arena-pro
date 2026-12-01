import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../core/EventBus';
import { state } from '../core/GameState';
import { PlatformStatusController } from './PlatformStatusController';
import { PlatformManager } from './PlatformManager';
import { TikFinityClient } from '../network/TikFinityClient';

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  get length(): number { return this.values.size; }
  clear(): void { this.values.clear(); }
  getItem(key: string): string | null { return this.values.get(key) ?? null; }
  key(index: number): string | null { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string): void { this.values.delete(key); }
  setItem(key: string, value: string): void { this.values.set(key, value); }
}

describe('PlatformStatusController', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', new FakeStorage());
    vi.stubGlobal('document', { getElementById: () => null });
    state.telemetry.websocketDisconnectCount = 0;
    state.demoMode = true;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('cuenta una desconexion solo al pasar de conectado a reconectando', () => {
    const syncControlButtons = vi.fn();
    const controller = new PlatformStatusController(
      new PlatformManager(new TikFinityClient()),
      { syncControlButtons }
    );
    controller.start();

    bus.emit('tikfinity:status', { status: 'connected' });
    bus.emit('tikfinity:status', { status: 'reconnecting', detail: 'Reintento 1s' });
    bus.emit('tikfinity:status', { status: 'reconnecting', detail: 'Reintento 2s' });

    expect(state.telemetry.websocketDisconnectCount).toBe(1);
    expect(state.demoMode).toBe(false);
    expect(syncControlButtons).toHaveBeenCalledOnce();
    controller.stop();
  });

  it('cambia a offline sin activar el modo demo', () => {
    const controller = new PlatformStatusController(
      new PlatformManager(new TikFinityClient()),
      { syncControlButtons: vi.fn() }
    );
    controller.start();
    state.demoMode = false;

    bus.emit('tikfinity:status', { status: 'offline' });

    expect(state.telemetry.websocketDisconnectCount).toBe(0);
    controller.stop();
  });
});
