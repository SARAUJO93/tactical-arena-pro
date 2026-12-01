import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BiomeVoteSystem } from '../systems/BiomeVoteSystem';
import { VictorySequenceController } from './VictorySequenceController';

describe('VictorySequenceController', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { getElementById: () => null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('cancelar elimina fases y countdown pendientes', () => {
    vi.useFakeTimers();
    const deps = {
      biomeVote: new BiomeVoteSystem(),
      celebrationMs: 3000,
      resetRound: vi.fn(),
      startWorldCup: vi.fn(),
      applyNextWorldCupMatch: vi.fn(),
      applyNextBiome: vi.fn(),
      applyNextChallenger: vi.fn(),
    };
    const controller = new VictorySequenceController(deps);

    controller.schedule({
      worldCupCompleted: false,
      nextWorldCupMatch: null,
      hasNextChallenger: false,
    });
    controller.cancel();
    vi.runAllTimers();

    expect(deps.resetRound).not.toHaveBeenCalled();
    expect(deps.startWorldCup).not.toHaveBeenCalled();
  });

  it('inicia una Copa nueva al completar el countdown', () => {
    vi.useFakeTimers();
    const deps = {
      biomeVote: new BiomeVoteSystem(),
      celebrationMs: 3000,
      resetRound: vi.fn(),
      startWorldCup: vi.fn(),
      applyNextWorldCupMatch: vi.fn(),
      applyNextBiome: vi.fn(),
      applyNextChallenger: vi.fn(),
    };
    const controller = new VictorySequenceController(deps);

    controller.schedule({
      worldCupCompleted: true,
      nextWorldCupMatch: null,
      hasNextChallenger: false,
    });
    vi.advanceTimersByTime(650);
    vi.advanceTimersByTime(3000);
    vi.advanceTimersByTime(20_000);

    expect(deps.startWorldCup).toHaveBeenCalledOnce();
    expect(deps.resetRound).not.toHaveBeenCalled();
  });
});
