import { SynthEngine } from '../audio/SynthEngine';
import { state } from '../core/GameState';
import { TeamId } from '../core/EventBus';
import { ElixirSystem } from '../systems/ElixirSystem';
import {
  advanceTowerDecay,
  resolveTimeoutWinner,
  TimeoutDecisionReason,
} from '../systems/CrownScoring';

export interface RoundPhaseDependencies {
  synth: SynthEngine;
  elixir: ElixirSystem;
  endTakeovers: () => void;
  updateBaseHUD: () => void;
  updatePanicAlerts: () => void;
  updateFrenzyGaugeUI: () => void;
  syncTimerPill: () => void;
  pushNotification: (
    title: string,
    detail: string,
    color: string,
    avatarUrl: string,
    user: string,
    icon: string,
    tag: string,
    ttl?: number
  ) => void;
  triggerVictory: (
    winner: TeamId,
    reason?: TimeoutDecisionReason | 'core' | 'sudden_death_tower' | 'tower_decay'
  ) => void;
}

export class RoundPhaseController {
  constructor(private readonly deps: RoundPhaseDependencies) {}

  activateFrenzy(): void {
    if (!state.roundActive || state.towerDecayActive) return;
    state.frenzyActive = true;
    state.frenzyTimeLeft = 20;
    state.globalTapCount = 0;
    this.toggleClass('frenzyVignette', 'active', true);
    this.deps.updateFrenzyGaugeUI();
    this.deps.syncTimerPill();
    this.deps.pushNotification(
      'FRENESÍ x2',
      'Elixir doble por 20s',
      '#FBBF24',
      '',
      '',
      '⚡',
      'BOOST',
      3000
    );
    this.deps.synth.duck(2400);
    this.deps.synth.playSFX('frenzy');
    this.deps.elixir.addElixir('A', 2.5);
    this.deps.elixir.addElixir('B', 2.5);
  }

  activateSuddenDeath(atTimerEnd = false): void {
    if (!state.roundActive || state.suddenDeathActive || state.towerDecayActive) return;
    if (atTimerEnd) {
      const decision = resolveTimeoutWinner(state.teamA, state.teamB);
      if (decision) {
        this.deps.triggerVictory(decision.winner, decision.reason);
        return;
      }
    }
    state.suddenDeathActive = true;
    state.roundTimeLeft = state.suddenDeathDurationSec;
    this.toggleClass('suddenDeathVignette', 'active', true);
    this.deps.syncTimerPill();
    this.deps.pushNotification(
      'MUERTE SÚBITA',
      '1 min · 1ª torre decide',
      '#ef4444',
      '',
      '',
      '💀',
      'FINAL',
      4200
    );
    this.deps.synth.duck(2400);
    this.deps.synth.playSFX('sudden_horn');
  }

  activateTowerDecay(): void {
    if (!state.roundActive || !state.suddenDeathActive || state.towerDecayActive) return;
    state.towerDecayActive = true;
    state.roundTimeLeft = 0;
    state.frenzyActive = false;
    state.frenzyTimeLeft = 0;
    state.teamA.shieldHp = 0;
    state.teamA.shieldTimer = 0;
    state.teamB.shieldHp = 0;
    state.teamB.shieldTimer = 0;
    state.teamA.empTimer = 0;
    state.teamB.empTimer = 0;
    this.deps.endTakeovers();
    this.toggleClass('frenzyVignette', 'active', false);
    this.toggleClass('shieldBadgeA', 'hidden', true);
    this.toggleClass('shieldBadgeB', 'hidden', true);
    this.toggleClass('empBadgeA', 'hidden', true);
    this.toggleClass('empBadgeB', 'hidden', true);
    this.toggleClass('cardBaseA', 'emp-hit', false);
    this.toggleClass('cardBaseB', 'emp-hit', false);
    this.deps.updateFrenzyGaugeUI();
    this.deps.syncTimerPill();
    this.deps.pushNotification(
      'COLAPSO',
      'Las torres pierden vida',
      '#ef4444',
      '',
      '',
      '⏳',
      'FINAL',
      4500
    );
    this.deps.synth.duck(2400);
    this.deps.synth.playSFX('sudden_horn');
  }

  applyTowerDecay(): void {
    if (!state.roundActive || !state.towerDecayActive) return;
    const tiePriority = state.telemetry.roundCount % 2 === 0 ? 'A' : 'B';
    const winner = advanceTowerDecay(state.teamA, state.teamB, tiePriority);
    this.deps.updateBaseHUD();
    this.deps.updatePanicAlerts();
    if (winner) this.deps.triggerVictory(winner, 'tower_decay');
  }

  private toggleClass(id: string, className: string, enabled: boolean): void {
    const element = document.getElementById(id);
    element?.classList.toggle(className, enabled);
  }
}
