import { bus, GameEvents } from '../core/EventBus';
import { state } from '../core/GameState';
import { PlatformManager } from './PlatformManager';

export interface PlatformStatusSettings {
  syncControlButtons: () => void;
}

export class PlatformStatusController {
  private previousStatus: GameEvents['tikfinity:status']['status'] | null = null;
  private unsubscribe: (() => void) | null = null;

  constructor(
    private readonly platformManager: PlatformManager,
    private readonly settings: PlatformStatusSettings
  ) {}

  start(): void {
    if (this.unsubscribe) return;
    this.unsubscribe = bus.on('tikfinity:status', (payload) => {
      this.handleStatus(payload.status, payload.detail);
    });
  }

  stop(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private handleStatus(
    status: GameEvents['tikfinity:status']['status'],
    detail?: string
  ): void {
    if (status === 'reconnecting' && this.previousStatus === 'connected') {
      state.telemetry.websocketDisconnectCount += 1;
    }
    this.previousStatus = status;

    if (status === 'connected') {
      this.setElementStyle('wsTopDot', '#34D399');
      this.setElementText(
        'wsTopText',
        `${this.platformManager.getActivePreset().shortName} ON`
      );
      this.setElementText('wsStatus', 'Conectado');
      this.setElementText('btnWsConnect', 'Desconectar');
      if (state.demoMode) {
        state.demoMode = false;
        this.settings.syncControlButtons();
      }
    } else if (status === 'reconnecting') {
      this.setElementStyle('wsTopDot', '#FBBF24');
      this.setElementText('wsTopText', detail || 'Reconectando');
      this.setElementText('wsStatus', detail || 'Reconectando...');
      this.setElementText('btnWsConnect', 'Detener');
    } else {
      this.setElementStyle('wsTopDot', '#64748B');
      this.setElementText('wsTopText', 'Offline');
      this.setElementText('wsStatus', 'Offline');
      this.setElementText('btnWsConnect', 'Conectar');
    }
  }

  private setElementText(id: string, text: string): void {
    const element = document.getElementById(id);
    if (element) element.textContent = text;
  }

  private setElementStyle(id: string, color: string): void {
    const element = document.getElementById(id);
    if (element) element.style.background = color;
  }
}
