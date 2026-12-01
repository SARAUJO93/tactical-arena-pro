import { bus, TeamId } from '../core/EventBus';
import { state } from '../core/GameState';

export interface DemoControlDeps {
  triggerVictory: (team: TeamId) => void;
  startWorldCup: () => void;
  isVictoryCameraActive?: () => boolean;
  previewVictoryCamera?: () => void;
}

export function manualTestGift(team: TeamId, tier: number): void {
  const slot = tier === 1
    ? (team === 'A' ? state.giftSlots[0] : state.giftSlots[1])
    : state.giftSlots.find((gift) => gift.tier === tier);

  bus.emit('game:gift', {
    team,
    tier,
    delta: 1,
    user: `@Cmd_${team}`,
    giftName: slot?.display || 'Regalo',
    avatarUrl: '',
    coins: slot?.coins || 1,
    isDemo: true,
  });
}

export function simulateTap(team: TeamId): void {
  bus.emit('game:tap', {
    user: team === 'A' ? '@TapNorte' : '@TapSur',
    count: state.personalTapThreshold,
    avatarUrl: '',
    forcedTeam: team,
    isDemo: true,
  });
}

export function simulateFollow(): void {
  bus.emit('game:follow', {
    user: '@FanDemo',
    avatarUrl: '',
    isDemo: true,
  });
}

export function simulateShare(): void {
  bus.emit('game:share', {
    user: '@ShareDemo',
    avatarUrl: '',
    isDemo: true,
  });
}

export function triggerMeteorShower(reason = 'Manual'): void {
  bus.emit('action:instant', {
    team: 'A',
    kind: 'METEOR_SHOWER',
    user: reason,
    avatarUrl: '',
  });
}

export function exposeDemoDebugHooks(deps: DemoControlDeps): void {
  const debugWindow = window as unknown as Record<string, unknown>;
  debugWindow.triggerVictory = deps.triggerVictory;
  debugWindow.startWorldCup = deps.startWorldCup;
  if (deps.isVictoryCameraActive) {
    debugWindow.isVictoryCameraActive = deps.isVictoryCameraActive;
  }
  if (deps.previewVictoryCamera) {
    debugWindow.previewVictoryCamera = deps.previewVictoryCamera;
  }
}
