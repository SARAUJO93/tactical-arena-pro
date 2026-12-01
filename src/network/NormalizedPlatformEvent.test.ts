import { describe, expect, it } from 'vitest';
import {
  emitNormalizedPlatformEvent,
  parseNormalizedPlatformEvent,
  PlatformEventDeduplicator,
  PlatformEventJournal,
} from './NormalizedPlatformEvent';

describe('NormalizedPlatformEvent', () => {
  it('exporta, importa y reproduce journal sin duplicar IDs', () => {
    const journal = new PlatformEventJournal(100, () => 1000);
    const event = {
      type: 'chat' as const,
      eventId: 'chat-replay',
      user: '@fan',
      comment: 'Hola',
      avatarUrl: '',
    };

    journal.record(event);
    const exported = journal.exportJson();
    const restored = new PlatformEventJournal(100, () => 1100);
    expect(restored.importJson(exported)).toBe(1);

    const deduplicator = new PlatformEventDeduplicator(() => 1200);
    expect(restored.replay(deduplicator)).toBe(1);
    expect(restored.replay(deduplicator)).toBe(0);
  });

  it('emite gift normalizado una sola vez con team, tier y límites', () => {
    const deduplicator = new PlatformEventDeduplicator(() => 1000);
    const event = {
      type: 'gift' as const,
      eventId: 'gift-1',
      user: '@vip',
      giftName: 'Shield',
      avatarUrl: '',
      coins: 500,
      repeatCount: 1,
      repeatEnd: true,
    };

    expect(emitNormalizedPlatformEvent(event, deduplicator, () => 7)).toBe(true);
    expect(emitNormalizedPlatformEvent(event, deduplicator, () => 7)).toBe(false);
  });
  it('normaliza chat, limita texto y conserva el identificador', () => {
    const event = parseNormalizedPlatformEvent(JSON.stringify({
      event: 'chat',
      eventId: 'chat-123',
      data: {
        uniqueId: 'carlos',
        comment: 'A'.repeat(800),
        profilePictureUrl: 'https://example.com/avatar.png',
      },
    }));

    expect(event).toMatchObject({
      type: 'chat',
      eventId: 'chat-123',
      user: 'carlos',
    });
    if (event?.type === 'chat') expect(event.comment).toHaveLength(500);
  });

  it('rechaza JSON malformado y tipos desconocidos', () => {
    expect(parseNormalizedPlatformEvent('{malformed')).toBeNull();
    expect(parseNormalizedPlatformEvent(JSON.stringify({ event: 'unknown' }))).toBeNull();
  });

  it('acota likes y regalos a rangos seguros', () => {
    const tap = parseNormalizedPlatformEvent(JSON.stringify({
      event: 'like',
      data: { uniqueId: 'u', likeCount: 999999 },
    }));
    const gift = parseNormalizedPlatformEvent(JSON.stringify({
      event: 'gift',
      data: { uniqueId: 'u', giftName: 'Gift', diamondCount: 999999999, repeatCount: 999999 },
    }));

    expect(tap).toMatchObject({ type: 'tap', count: 1000 });
    expect(gift).toMatchObject({
      type: 'gift',
      coins: 1_000_000,
      repeatCount: 1000,
    });
  });

  it('detecta eventos duplicados y libera entradas antiguas', () => {
    let now = 1000;
    const deduplicator = new PlatformEventDeduplicator(
      () => now,
      100,
      2
    );

    expect(deduplicator.isDuplicate('a')).toBe(false);
    expect(deduplicator.isDuplicate('a')).toBe(true);
    expect(deduplicator.isDuplicate('b')).toBe(false);
    expect(deduplicator.isDuplicate('c')).toBe(false);
    now += 101;
    expect(deduplicator.isDuplicate('a')).toBe(false);
  });
});
