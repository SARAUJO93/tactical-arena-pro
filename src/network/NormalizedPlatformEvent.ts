import { bus, TeamId } from '../core/EventBus';
import { resolveUserTeam } from '../systems/GiftMapper';

export type NormalizedPlatformEvent =
  | { type: 'chat'; eventId: string | null; user: string; comment: string; avatarUrl: string }
  | { type: 'tap'; eventId: string | null; user: string; count: number; avatarUrl: string }
  | { type: 'follow'; eventId: string | null; user: string; avatarUrl: string }
  | { type: 'share'; eventId: string | null; user: string; avatarUrl: string }
  | { type: 'gift'; eventId: string | null; user: string; giftName: string; avatarUrl: string; coins: number; repeatCount: number; repeatEnd: boolean; team?: TeamId };


const MAX_EVENTS = 2000;
const EVENT_TTL_MS = 60_000;
const MAX_JOURNAL_EVENTS = 5000;

export interface JournalEntry {
  sequence: number;
  timestamp: number;
  event: NormalizedPlatformEvent;
}

export class PlatformEventJournal {
  private entries: JournalEntry[] = [];
  private nextSequence = 1;

  constructor(
    private readonly maxEntries = MAX_JOURNAL_EVENTS,
    private readonly now: () => number = Date.now
  ) {}

  record(event: NormalizedPlatformEvent): void {
    this.entries.push({
      sequence: this.nextSequence++,
      timestamp: this.now(),
      event,
    });
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }
  }

  exportJson(): string {
    return JSON.stringify({
      version: 1,
      exportedAt: this.now(),
      entries: this.entries,
    });
  }

  importJson(raw: string): number {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return 0;
    }
    if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.entries)) {
      return 0;
    }

    const restored: JournalEntry[] = [];
    for (const candidate of parsed.entries) {
      if (!isRecord(candidate) || !isRecord(candidate.event)) continue;
      const event = sanitizeJournalEvent(candidate.event);
      if (!event) continue;
      const sequence = typeof candidate.sequence === 'number'
        ? Math.max(1, Math.floor(candidate.sequence))
        : restored.length + 1;
      const timestamp = typeof candidate.timestamp === 'number'
        ? candidate.timestamp
        : this.now();
      restored.push({ sequence, timestamp, event });
    }
    restored.sort((a, b) => a.sequence - b.sequence);
    this.entries = restored.slice(-this.maxEntries);
    this.nextSequence = (this.entries.at(-1)?.sequence ?? 0) + 1;
    return this.entries.length;
  }

  replay(deduplicator: PlatformEventDeduplicator): number {
    let emitted = 0;
    for (const entry of this.entries) {
      if (emitWithoutJournal(entry.event, deduplicator, () => eventTierFallback(entry.event))) {
        emitted++;
      }
    }
    return emitted;
  }

  clear(): void {
    this.entries = [];
    this.nextSequence = 1;
  }

  get length(): number {
    return this.entries.length;
  }
}

export class PlatformEventDeduplicator {
  private seen = new Map<string, number>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly ttlMs = EVENT_TTL_MS,
    private readonly maxEvents = MAX_EVENTS
  ) {}

  isDuplicate(eventId: string | null): boolean {
    if (!eventId) return false;
    const now = this.now();
    this.prune(now);
    if (this.seen.has(eventId)) return true;
    this.seen.set(eventId, now);
    if (this.seen.size > this.maxEvents) {
      const oldest = this.seen.keys().next().value as string | undefined;
      if (oldest) this.seen.delete(oldest);
    }
    return false;
  }

  clear(): void {
    this.seen.clear();
  }

  private prune(now: number): void {
    for (const [eventId, seenAt] of this.seen) {
      if (now - seenAt > this.ttlMs) this.seen.delete(eventId);
    }
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteInteger(value: unknown, fallback: number, min: number, max: number): number {
  const number = typeof value === 'number' || typeof value === 'string'
    ? Number(value)
    : NaN;
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(number)));
}

function safeText(value: unknown, fallback: string, maxLength = 64): string {
  if (typeof value !== 'string') return fallback;
  const text = value.trim();
  return text ? text.slice(0, maxLength) : fallback;
}

function eventIdFrom(data: Record<string, unknown>): string | null {
  const candidates = [data.eventId, data.msgId, data.messageId, data.id];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim().slice(0, 128);
    }
  }
  return null;
}

export function parseNormalizedPlatformEvent(raw: string): NormalizedPlatformEvent | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;

  if (typeof parsed.team === 'string' && parsed.tier !== undefined) return null;

  const event = safeText(parsed.event, '', 32).toLowerCase();
  const data = isRecord(parsed.data) ? parsed.data : {};
  const user = safeText(
    data.uniqueId ?? data.nickname ?? data.username ?? data.displayName,
    'Viewer',
    64
  );
  const avatarUrl = safeText(
    data.profilePictureUrl ?? data.avatarUrl ?? data.avatar,
    '',
    300
  );
  const eventId = eventIdFrom({ ...data, eventId: parsed.eventId });

  if (event === 'chat') {
    const comment = safeText(data.comment ?? data.message, '', 500);
    if (!comment) return null;
    return { type: 'chat', eventId, user, comment, avatarUrl };
  }
  if (event === 'like') {
    return {
      type: 'tap',
      eventId,
      user,
      count: finiteInteger(data.likeCount ?? data.count, 1, 1, 1000),
      avatarUrl,
    };
  }
  if (event === 'follow') return { type: 'follow', eventId, user, avatarUrl };
  if (event === 'share') return { type: 'share', eventId, user, avatarUrl };
  if (event === 'gift') {
    return {
      type: 'gift',
      eventId,
      user,
      giftName: safeText(data.giftName, 'Regalo', 64),
      avatarUrl,
      coins: finiteInteger(data.diamondCount, 1, 1, 1_000_000),
      repeatCount: finiteInteger(data.repeatCount, 1, 1, 1000),
      repeatEnd: data.repeatEnd === true,
    };
  }
  return null;
}

export function emitNormalizedPlatformEvent(
  event: NormalizedPlatformEvent,
  deduplicator: PlatformEventDeduplicator,
  giftTier: (coins: number) => number = () => 1
): boolean {
  if (deduplicator.isDuplicate(event.eventId)) return false;

  emitBusEvent(event, giftTier);
  platformEventJournal.record(event);
  return true;
}

export const platformEventJournal = new PlatformEventJournal();

function emitBusEvent(
  event: NormalizedPlatformEvent,
  giftTier: (coins: number) => number
): void {
  if (event.type === 'chat') {
    bus.emit('game:chat', {
      user: event.user,
      comment: event.comment,
      avatarUrl: event.avatarUrl,
    });
  } else if (event.type === 'tap') {
    bus.emit('game:tap', {
      user: event.user,
      count: event.count,
      avatarUrl: event.avatarUrl,
      isDemo: false,
    });
  } else if (event.type === 'follow') {
    bus.emit('game:follow', {
      user: event.user,
      avatarUrl: event.avatarUrl,
      isDemo: false,
    });
  } else if (event.type === 'share') {
    bus.emit('game:share', {
      user: event.user,
      avatarUrl: event.avatarUrl,
      isDemo: false,
    });
  } else {
    bus.emit('game:gift', {
      team: event.team ?? resolveUserTeam(event.user),
      tier: giftTier(event.coins),
      delta: event.repeatCount,
      user: event.user,
      giftName: event.giftName,
      avatarUrl: event.avatarUrl,
      coins: event.coins,
      isDemo: false,
    });
  }
}

function emitWithoutJournal(
  event: NormalizedPlatformEvent,
  deduplicator: PlatformEventDeduplicator,
  giftTier: (coins: number) => number
): boolean {
  if (deduplicator.isDuplicate(event.eventId)) return false;
  emitBusEvent(event, giftTier);
  return true;
}

function eventTierFallback(event: NormalizedPlatformEvent): number {
  if (event.type !== 'gift') return 1;
  if (event.coins >= 1000) return 4;
  if (event.coins >= 500) return 7;
  if (event.coins >= 300) return 6;
  if (event.coins >= 200) return 3;
  if (event.coins >= 150) return 5;
  if (event.coins >= 50) return 2;
  return 1;
}

function sanitizeJournalEvent(value: Record<string, unknown>): NormalizedPlatformEvent | null {
  const type = typeof value.type === 'string' ? value.type : '';
  const eventId = typeof value.eventId === 'string' ? value.eventId.slice(0, 128) : null;
  const user = typeof value.user === 'string'
    ? value.user.trim().slice(0, 64) || 'Viewer'
    : 'Viewer';
  const avatarUrl = typeof value.avatarUrl === 'string'
    ? value.avatarUrl.slice(0, 300)
    : '';

  if (type === 'chat') {
    const comment = typeof value.comment === 'string'
      ? value.comment.slice(0, 500)
      : '';
    return comment ? { type, eventId, user, comment, avatarUrl } : null;
  }
  if (type === 'tap') {
    const count = finiteInteger(value.count, 1, 1, 1000);
    return { type, eventId, user, count, avatarUrl };
  }
  if (type === 'follow') return { type, eventId, user, avatarUrl };
  if (type === 'share') return { type, eventId, user, avatarUrl };
  if (type === 'gift') {
    const giftName = typeof value.giftName === 'string'
      ? value.giftName.slice(0, 64)
      : 'Regalo';
    const coins = finiteInteger(value.coins, 1, 1, 1_000_000);
    const repeatCount = finiteInteger(value.repeatCount, 1, 1, 1000);
    const repeatEnd = value.repeatEnd === true;
    const team = value.team === 'A' || value.team === 'B' ? value.team : undefined;
    return { type, eventId, user, giftName, avatarUrl, coins, repeatCount, repeatEnd, team };
  }
  return null;
}
