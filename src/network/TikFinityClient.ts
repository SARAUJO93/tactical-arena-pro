import { bus } from '../core/EventBus';
import { computeTikFinityDelta, routeGiftV2 } from '../systems/GiftMapper';
import { logWsEvent } from '../systems/Telemetry';
import {
  emitNormalizedPlatformEvent,
  isRecord,
  parseNormalizedPlatformEvent,
  PlatformEventDeduplicator,
} from './NormalizedPlatformEvent';

const MAX_REPEATS = 1000;
const MAX_COINS = 1000000;

function finiteInteger(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function safeText(value: unknown, fallback: string, maxLength = 64): string {
  if (typeof value !== 'string') return fallback;
  const text = value.trim();
  return text ? text.slice(0, maxLength) : fallback;
}

export class TikFinityClient {
  private ws: WebSocket | null = null;
  private userEnabled = false;
  private backoff = 1000;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private currentUrl = 'ws://localhost:21213/';
  private readonly eventDeduplicator = new PlatformEventDeduplicator();

  get isEnabled(): boolean {
    return this.userEnabled;
  }

  connect(url: string): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    this.currentUrl = url.trim();
    if (!this.currentUrl) return;

    this.userEnabled = true;
    bus.emit('tikfinity:status', { status: 'reconnecting', detail: 'Conectando...' });
    logWsEvent(`Conectando a ${this.currentUrl}...`);

    try {
      this.ws = new WebSocket(this.currentUrl);
      this.ws.onopen = () => {
        this.backoff = 1000;
        bus.emit('tikfinity:status', { status: 'connected' });
        logWsEvent('Conectado a TikFinity.');
      };
      this.ws.onmessage = (ev) => this.handleMessage(String(ev.data));
      this.ws.onerror = () => {};
      this.ws.onclose = () => {
        this.ws = null;
        if (!this.userEnabled) {
          bus.emit('tikfinity:status', { status: 'offline' });
          return;
        }
        const sec = Math.ceil(this.backoff / 1000);
        bus.emit('tikfinity:status', { status: 'reconnecting', detail: `Reintento ${sec}s` });
        logWsEvent(`Desconectado. Reintento en ${sec}s.`);
        this.reconnectTimer = setTimeout(() => {
          this.backoff = Math.min(15000, this.backoff * 2);
          this.connect(this.currentUrl);
        }, this.backoff);
      };
    } catch {
      bus.emit('tikfinity:status', { status: 'offline' });
    }
  }

  disconnect(): void {
    this.userEnabled = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
    bus.emit('tikfinity:status', { status: 'offline' });
    logWsEvent('Desconectado manualmente.');
  }

  private handleMessage(raw: string): void {
    try {
      const msg = JSON.parse(raw);
      if (msg.team && msg.tier) {
        const team = String(msg.team).toUpperCase() === 'B' ? 'B' : 'A';
        const eventId = typeof msg.eventId === 'string' ? msg.eventId : null;
        emitNormalizedPlatformEvent({
          type: 'gift',
          eventId,
          team,
          user: safeText(msg.user, 'TikTok', 64),
          giftName: safeText(msg.gift, 'Regalo', 64),
          avatarUrl: safeText(msg.avatar, '', 300),
          coins: finiteInteger(msg.coins, 1, 1, MAX_COINS),
          repeatCount: finiteInteger(msg.count, 1, 1, MAX_REPEATS),
          repeatEnd: true,
        }, this.eventDeduplicator, () => finiteInteger(msg.tier, 1, 1, 7));
        return;
      }

      const normalized = parseNormalizedPlatformEvent(raw);
      if (normalized) {
        if (normalized.type === 'gift') {
          const d = isRecord(msg.data) ? msg.data : {};
          const repeatCount = normalized.repeatCount;
          const delta = computeTikFinityDelta(
            d.userId || normalized.user,
            d.giftId || d.giftName,
            d.msgId,
            repeatCount,
            normalized.repeatEnd
          );
          if (delta <= 0) return;
          const routed = routeGiftV2(
            d.giftId,
            normalized.giftName,
            normalized.coins,
            normalized.user
          );
          emitNormalizedPlatformEvent({
            ...normalized,
            coins: routed.coins,
            repeatCount: delta,
          }, this.eventDeduplicator, () => routed.tier);
        } else {
          emitNormalizedPlatformEvent(normalized, this.eventDeduplicator);
        }
        return;
      }
    } catch {
      // Ignorar paquetes JSON malformados
    }
  }
}