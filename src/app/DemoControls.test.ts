import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../core/EventBus';
import { makeBaseState, state, WORLD_ROSTER } from '../core/GameState';
import {
  manualTestGift,
  simulateFollow,
  simulateShare,
  simulateTap,
  triggerMeteorShower,
} from './DemoControls';

describe('DemoControls', () => {
  beforeEach(() => {
    state.teamA = makeBaseState(WORLD_ROSTER[0], true);
    state.teamB = makeBaseState(WORLD_ROSTER[1], false);
    state.personalTapThreshold = 30;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('emite un tap demo asociado al equipo', () => {
    const callback = vi.fn();
    const unsubscribe = bus.on('game:tap', callback);

    simulateTap('B');

    expect(callback).toHaveBeenCalledWith(expect.objectContaining({
      user: '@TapSur',
      count: 30,
      forcedTeam: 'B',
      isDemo: true,
    }));
    unsubscribe();
  });

  it('emite regalo, follow y share desde el bus', () => {
    const giftCallback = vi.fn();
    const followCallback = vi.fn();
    const shareCallback = vi.fn();
    const unsubGift = bus.on('game:gift', giftCallback);
    const unsubFollow = bus.on('game:follow', followCallback);
    const unsubShare = bus.on('game:share', shareCallback);

    manualTestGift('A', 1);
    simulateFollow();
    simulateShare();

    expect(giftCallback).toHaveBeenCalledWith(expect.objectContaining({
      team: 'A',
      tier: 1,
      delta: 1,
      isDemo: true,
    }));
    expect(followCallback).toHaveBeenCalledWith(expect.objectContaining({ isDemo: true }));
    expect(shareCallback).toHaveBeenCalledWith(expect.objectContaining({ isDemo: true }));

    unsubGift();
    unsubFollow();
    unsubShare();
  });

  it('emite meteor shower con el motivo indicado', () => {
    const callback = vi.fn();
    const unsubscribe = bus.on('action:instant', callback);

    triggerMeteorShower('Test');

    expect(callback).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'METEOR_SHOWER',
      user: 'Test',
    }));
    unsubscribe();
  });
});
