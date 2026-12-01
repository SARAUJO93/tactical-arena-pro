import {
  prepareNewTournament,
  prepareWorldCup,
  resetSession,
  state,
} from '../core/GameState';
import { logWsEvent } from '../systems/Telemetry';

export interface RoundLifecycleDependencies {
  resetPersonalProgress: () => void;
  clearJoinAnnouncements: () => void;
  renderTop3Mvp: () => void;
  updateFactionHud: () => void;
  renderTelemetry: () => void;
  renderRosterChips: () => void;
  applyTeamUi: () => void;
  resetRound: () => void;
  clearBiomeOverride: () => void;
}

export class RoundLifecycleController {
  constructor(private readonly deps: RoundLifecycleDependencies) {}

  resetSession(): void {
    state.teamA.wins = 0;
    state.teamA.streak = 0;
    state.teamB.wins = 0;
    state.teamB.streak = 0;

    this.deps.resetPersonalProgress();
    this.deps.clearJoinAnnouncements();
    resetSession();

    logWsEvent('Sesión y telemetría reiniciadas.');
    this.deps.renderTop3Mvp();
    this.deps.updateFactionHud();
    this.deps.renderTelemetry();
  }

  startNewTournament(): void {
    prepareNewTournament();
    this.deps.clearBiomeOverride();
    this.deps.renderRosterChips();
    this.deps.applyTeamUi();
    this.deps.resetRound();
    logWsEvent(
      `Torneo King of the Hill iniciado · ${state.teamA.name} vs ${state.teamB.name}`
    );
  }

  startWorldCup(): void {
    const openingMatch = prepareWorldCup();
    this.deps.clearBiomeOverride();
    this.deps.renderRosterChips();
    this.deps.applyTeamUi();
    this.deps.resetRound();
    logWsEvent(
      `Copa Mundial de 64 iniciada · ${openingMatch.teamA?.name} vs ${openingMatch.teamB?.name}`
    );
  }
}
