import { TeamId } from '../core/EventBus';
import {
  LIGAMX_ROSTER, makeBaseState, MEXICO_CITIES_ROSTER, savePersistentState, state, TeamPreset, WORLD_ROSTER,
  getStandings, getTopPlayers, getTopGifters, getRecentRounds,
  exportPersistentState, importPersistentState,
  listPersistenceSnapshots, restorePersistenceSnapshot,
} from '../core/GameState';
import { SynthEngine } from '../audio/SynthEngine';
import { TikFinityClient } from '../network/TikFinityClient';
import { PlatformManager } from '../platforms/PlatformManager';
import { PlatformId } from '../platforms/types';
import { downloadFile, renderTelemetry } from '../systems/Telemetry';
import { escapeHtml, hexToRgba } from '../utils/helpers';
import { getAvatar } from '../systems/AvatarCache';
import { renderTeamFlagHtml } from './FlagRenderer';
import { ExternalObservability, sanitizeExternalEndpoint } from '../monitoring/ExternalObservability';
import {
  computeSeasonXp,
  getPreviousSeasonChampion,
  getSeasonPassProgress,
  SEASON_PASS_TIERS,
} from '../systems/SeasonPass';
import { getWeeklyCalendar } from '../systems/WeeklySchedule';
import {
  PlatformEventDeduplicator,
  platformEventJournal,
} from '../network/NormalizedPlatformEvent';
import {
  BroadcastLayoutId,
  getBroadcastLayout,
  isBroadcastLayoutId,
} from '../app/BroadcastLayout';
import {
  getScenePreset,
  isScenePresetId,
  ScenePresetId,
} from '../app/SceneComposer';
import { AlertManager } from './AlertManager';
import {
  BiomeTheme,
  registerCustomBiome,
  setActiveBiome,
  unregisterCustomBiome,
} from '../config/biomes';
import { CustomBiomeLibrary } from '../config/CustomBiomeLibrary';
import { SavedScene } from '../app/SceneLibrary';
import { computeBalanceReport } from '../systems/BalanceAnalytics';
import {
  countCompletedWorldCupMatches,
  createEmptyWorldCup,
  getCurrentWorldCupMatch,
  WORLD_CUP_TEAM_COUNT,
  WORLD_CUP_ROUND_COUNTS,
  WORLD_CUP_TOTAL_MATCHES,
} from '../systems/WorldCup';

export interface SettingsPanelDeps {
  synth: SynthEngine;
  tikfinity: TikFinityClient;
  platformManager: PlatformManager;
  applyBroadcastLayout: (id: BroadcastLayoutId) => void;
  applyScenePreset: (id: ScenePresetId) => void;
  previewVictoryCamera: () => void;
  setSceneOverrides: (overrides: Partial<{
    hudInset: number;
    notificationTop: number;
    victoryInset: number;
  }>) => void;
  resetSceneOverrides: () => void;
  listScenes: () => SavedScene[];
  saveScene: (name: string) => SavedScene;
  loadScene: (id: string) => boolean;
  deleteScene: (id: string) => boolean;
  exportSceneLibrary: () => string;
  importSceneLibrary: (raw: string) => number;
  alertManager: AlertManager;
  customBiomeLibrary: CustomBiomeLibrary;
  applyTeamUI: () => void;
  renderGiftLegend: () => void;
  updatePanicAlerts: () => void;
  updateFrenzyGaugeUI: () => void;
  activateFrenzy: () => void;
  activateSuddenDeath: () => void;
  resetRound: () => void;
  resetSession: () => void;
  startNewTournament: () => void;
  startWorldCup: () => void;
  simulateTap: (team: TeamId) => void;
  manualTestGift: (team: TeamId, tier: number) => void;
  simulateFollow: () => void;
  simulateShare: () => void;
  triggerMeteorShower: (reason?: string) => void;
  externalObservability: ExternalObservability;
}

const $ = (id: string) => document.getElementById(id)!;

type LeagueTab = 'standings' | 'cup' | 'mvps' | 'gifters' | 'pass' | 'history';
type GifterPeriod = 'today' | 'season' | 'lifetime';

function compressImageFile(file: File, cb: (dataUrl: string) => void): void {
  const reader = new FileReader();
  reader.onload = (ev) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 48;
      c.height = 48;
      c.getContext('2d')?.drawImage(img, 0, 0, 48, 48);
      cb(c.toDataURL('image/png'));
    };
    img.src = String(ev.target?.result || '');
  };
  reader.readAsDataURL(file);
}

function fmtCoins(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function fmtDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  return `${Math.floor(sec / 60)}m ${sec % 60}s`;
}

function fmtAgo(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

export class SettingsPanel {
  private leagueTab: LeagueTab = 'standings';
  private gifterPeriod: GifterPeriod = 'season';
  private cupRoundIdx: number | null = null;

  constructor(private deps: SettingsPanelDeps) {
    this.bindEvents();
    this.renderRosterChips();
    this.renderGiftMapperTable();
    this.syncControlButtons();
    this.syncBroadcastLayoutControls();
    this.syncScenePresetControls();
    this.syncAlertControls();
    this.syncSceneLibrary();
    this.syncCustomBiomeLibrary();
  }

  closeAllModals(): void {
    state.panelOpen = false;
    state.telemetryOpen = false;
    $('controlPanel').classList.add('hidden');
    $('telemetryModal').classList.add('hidden');
    $('leagueModal')?.classList.add('hidden');
  }

  togglePanel(): void {
    state.panelOpen = !state.panelOpen;
    state.telemetryOpen = false;
    $('telemetryModal').classList.add('hidden');
    $('leagueModal')?.classList.add('hidden');
    $('controlPanel').classList.toggle('hidden', !state.panelOpen);
  }

  toggleTelemetry(): void {
    state.telemetryOpen = !state.telemetryOpen;
    state.panelOpen = false;
    $('controlPanel').classList.add('hidden');
    $('leagueModal')?.classList.add('hidden');
    $('telemetryModal').classList.toggle('hidden', !state.telemetryOpen);
    if (state.telemetryOpen) renderTelemetry();
  }

  toggleLeague(): void {
    const modal = $('leagueModal');
    if (!modal) return;
    const wasHidden = modal.classList.contains('hidden');
    state.panelOpen = false;
    state.telemetryOpen = false;
    $('controlPanel').classList.add('hidden');
    $('telemetryModal').classList.add('hidden');
    if (wasHidden) {
      this.cupRoundIdx = null;
      modal.classList.remove('hidden');
      this.renderLeague(this.leagueTab);
    } else {
      modal.classList.add('hidden');
    }
  }

  toggleSafeZones(): void {
    state.safeZonesVisible = !state.safeZonesVisible;
    $('safeZoneGuide').classList.toggle('hidden', !state.safeZonesVisible);
    $('btnSafeToggle').textContent = state.safeZonesVisible ? '📐 Safe Zones: ON' : '📐 Safe Zones: OFF';
    $('btnQuickSafe').style.background = state.safeZonesVisible ? 'rgba(225,29,72,0.42)' : '';
  }

  toggleDemoMode(): void {
    state.demoMode = !state.demoMode;
    this.syncControlButtons();
  }

  private syncPlatformControls(): void {
    const preset = this.deps.platformManager.getActivePreset();
    const lbl = document.getElementById('lblActivePlatform');
    if (lbl) lbl.textContent = `${preset.icon} ${preset.name}`;
    const gmHead = document.getElementById('gmCurrencyHead');
    if (gmHead) gmHead.textContent = preset.labels.currencyEmoji;

    const activeClassByPlatform: Record<PlatformId, string> = {
      tiktok: 'btn btn-rose',
      twitch: 'btn btn-purple',
      facebook: 'btn btn-primary',
    };
    document.querySelectorAll<HTMLButtonElement>('[data-platform-id]').forEach((btn) => {
      const id = btn.dataset.platformId as PlatformId | undefined;
      if (!id) return;
      btn.className = id === preset.id ? activeClassByPlatform[id] : 'btn';
      btn.setAttribute('aria-pressed', String(id === preset.id));
    });
  }

  private syncBroadcastLayoutControls(): void {
    const value = document.documentElement.dataset.broadcastLayout;
    const id: BroadcastLayoutId = isBroadcastLayoutId(value) ? value : 'vertical';
    const label = document.getElementById('lblBroadcastLayout');
    if (label) label.textContent = getBroadcastLayout(id).name;
    document.querySelectorAll<HTMLButtonElement>('[data-broadcast-layout]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.broadcastLayout === id));
    });
  }

  private syncScenePresetControls(): void {
    const value = document.documentElement.dataset.scenePreset;
    const id: ScenePresetId = isScenePresetId(value) ? value : 'arena';
    const label = document.getElementById('lblScenePreset');
    if (label) label.textContent = getScenePreset(id).name;
    document.querySelectorAll<HTMLButtonElement>('[data-scene-preset]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.scenePreset === id));
    });

    const preset = getScenePreset(id);
    const rootStyle = document.documentElement.style;
    const hudInset = rootStyle.getPropertyValue('--scene-hud-inset').replace('px', '')
      || String(preset.hudInset);
    const dockTop = rootStyle.getPropertyValue('--scene-notification-top').replace('%', '')
      || String(preset.notificationTop);
    const victoryInset = rootStyle.getPropertyValue('--scene-victory-inset').replace('%', '')
      || String(preset.victoryInset);
    ($('sliderSceneHudInset') as HTMLInputElement).value = String(Number(hudInset));
    ($('sliderSceneDockTop') as HTMLInputElement).value = String(Number(dockTop));
    ($('sliderSceneVictoryInset') as HTMLInputElement).value = String(Number(victoryInset));
    $('lblHudInset').textContent = `${Number(hudInset)}px`;
    $('lblSceneDockTop').textContent = `${Number(dockTop)}%`;
    $('lblSceneVictoryInset').textContent = `${Number(victoryInset)}%`;
  }

  private syncSceneLibrary(): void {
    const select = document.getElementById('selectSceneLibrary') as HTMLSelectElement | null;
    if (!select) return;
    const current = select.value;
    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Biblioteca de escenas';
    select.appendChild(placeholder);
    for (const scene of this.deps.listScenes()) {
      const option = document.createElement('option');
      option.value = scene.id;
      option.textContent = scene.name;
      select.appendChild(option);
    }
    if (current) select.value = current;
  }

  private syncCustomBiomeLibrary(): void {
    const select = document.getElementById('selectCustomBiome') as HTMLSelectElement | null;
    if (!select) return;
    const current = select.value;
    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Biblioteca personalizada';
    select.appendChild(placeholder);
    for (const biome of this.deps.customBiomeLibrary.list()) {
      const option = document.createElement('option');
      option.value = biome.id;
      option.textContent = `${biome.icon} ${biome.name}`;
      select.appendChild(option);
    }
    if (current) select.value = current;
  }

  private syncAlertControls(): void {
    const mvp = this.deps.alertManager.get('mvp');
    const largeGift = this.deps.alertManager.get('large_gift');
    const mvpButton = document.getElementById('btnAlertMvpToggle');
    const giftButton = document.getElementById('btnAlertLargeGiftToggle');
    if (mvpButton) {
      mvpButton.textContent = `👑 MVP: ${mvp.enabled ? 'ON' : 'OFF'}`;
      mvpButton.setAttribute('aria-pressed', String(mvp.enabled));
    }
    if (giftButton) {
      giftButton.textContent = `🎁 Regalo grande: ${largeGift.enabled ? 'ON' : 'OFF'}`;
      giftButton.setAttribute('aria-pressed', String(largeGift.enabled));
    }
  }

  syncControlButtons(): void {
    this.syncPlatformControls();

    $('btnDemoToggle').textContent = state.demoMode ? '⏹ Modo Demo: ON' : '▶ Modo Demo: OFF';
    $('btnDemoToggle').className = state.demoMode ? 'btn btn-emerald' : 'btn btn-amber';
    $('demoDotTop').style.background = state.demoMode ? '#34D399' : '#64748B';

    const quickMuteButton = $('btnQuickMute');
    const isMuted = !state.audioEnabled;
    quickMuteButton.setAttribute('aria-pressed', String(isMuted));
    quickMuteButton.setAttribute('aria-label', isMuted ? 'Activar audio' : 'Silenciar audio');
    quickMuteButton.title = isMuted ? 'Activar audio' : 'Silenciar audio';
    $('btnAudioToggle').textContent = state.audioEnabled ? '🔊 Audio: ON' : '🔇 Audio: OFF';
    $('btnTtsToggle').textContent = state.ttsEnabled ? '🗣️ TTS Interno: ON' : '🗣️ TTS Interno: OFF';
    $('btnAiToggle').textContent = state.aiDirectorEnabled ? '🤖 Director IA: ON' : '🤖 Director IA: OFF';
    $('btnTournamentToggle').textContent = state.tournamentMode ? 'Torneo: ON' : 'Torneo: OFF';
    this.syncWorldCupControls();
    $('btnExternalTelemetry').textContent = state.externalObservabilityEnabled
      ? '📡 Externa: ON'
      : '📡 Externa: OFF';
    $('btnExternalTelemetry').className = state.externalObservabilityEnabled
      ? 'btn btn-emerald'
      : 'btn';
    ($('inExternalTelemetryUrl') as HTMLInputElement).value = state.externalObservabilityEndpoint;
    const externalStatus = this.deps.externalObservability.getStatus();
    const statusLabel = {
      off: 'OFF',
      idle: 'Esperando',
      sent: 'Enviado',
      failed: 'Falló',
    }[externalStatus.status];
    const latency = externalStatus.lastLatencyMs === null
      ? ''
      : ` · ${externalStatus.lastLatencyMs} ms`;
    const totals = externalStatus.successCount + externalStatus.failureCount > 0
      ? ` · ${externalStatus.successCount}/${externalStatus.successCount + externalStatus.failureCount} enviados`
      : '';
    $('telExternalStatus').textContent = `Estado externo: ${statusLabel}${latency}${totals}`;
    const snapshots = listPersistenceSnapshots();
    const backups = snapshots.filter((snapshot) => snapshot.kind === 'backup');
    const corrupt = snapshots.filter((snapshot) => snapshot.kind === 'corrupt');
    ($('btnRestoreBackup') as HTMLButtonElement).disabled = backups.length === 0;
    ($('btnRestoreBackup') as HTMLButtonElement).textContent =
      backups.length ? `↩ Restaurar respaldo (${backups.length})` : '↩ Sin respaldos';
    ($('btnRestoreCorrupt') as HTMLButtonElement).disabled = corrupt.length === 0;
    ($('btnRestoreCorrupt') as HTMLButtonElement).textContent =
      corrupt.length ? `↩ Recuperar corrupto (${corrupt.length})` : '↩ Sin datos corruptos';

    ($('selMusicMode') as HTMLSelectElement).value = state.musicMode;
    const volPct = Math.round(state.musicVolume * 100);
    ($('sliderMusicVol') as HTMLInputElement).value = String(volPct);
    $('lblMusicVol').textContent = `${volPct}%`;
    this.deps.synth.syncVolume();

    const tapEmoji = this.deps.platformManager.getActivePreset().labels.tapRulePrefix;
    ($('sliderPersonalTap') as HTMLInputElement).value = String(state.personalTapThreshold);
    $('lblPersonalTap').textContent = `${state.personalTapThreshold} ${tapEmoji}`;
    ($('sliderFrenzyGoal') as HTMLInputElement).value = String(state.frenzyGoalLikes);
    $('lblFrenzyGoal').textContent = `${state.frenzyGoalLikes} ${tapEmoji}`;
    $('lblUnderdogTap').textContent = state.unalignedTapSupportsUnderdog ? 'ON' : 'OFF';
    $('lblUnderdogTap').style.color = state.unalignedTapSupportsUnderdog ? '#34D399' : '#94A3B8';
    $('btnTestTapA').textContent = `${tapEmoji} +${state.personalTapThreshold} Tap Norte`;
    $('btnTestTapB').textContent = `${tapEmoji} +${state.personalTapThreshold} Tap Sur`;

    this.deps.updateFrenzyGaugeUI();
  }

  private syncWorldCupControls(): void {
    const status = $('worldCupStatus');
    const fixture = $('worldCupFixture');
    const rounds = $('worldCupRounds');
    const startButton = $('btnWorldCupStart') as HTMLButtonElement;
    const cup = state.worldCup;
    const completed = countCompletedWorldCupMatches(cup);
    const roundNames = ['Ronda de 64', 'Ronda de 32', 'Octavos de final', 'Cuartos de final', 'Semifinales', 'Final'];
    const roundLabels = ['64', '32', '16', '8', '4', '2'];

    if (cup.status === 'in_progress') {
      const match = getCurrentWorldCupMatch(cup);
      if (!match?.teamA || !match.teamB) {
        throw new Error('La Copa Mundial activa no tiene un partido válido.');
      }
      const roundIndex = cup.rounds.findIndex((round) => round.includes(match));
      const matchIndex = cup.rounds[roundIndex].indexOf(match);
      status.textContent = `En curso · ${roundNames[roundIndex]} · ${completed}/${WORLD_CUP_TOTAL_MATCHES} partidos`;
      fixture.innerHTML = `
        <strong>Partido ${matchIndex + 1}/${WORLD_CUP_ROUND_COUNTS[roundIndex]}</strong>
        <span>${renderTeamFlagHtml(match.teamA.key, match.teamA.flag)} ${escapeHtml(match.teamA.name)}
        vs ${renderTeamFlagHtml(match.teamB.key, match.teamB.flag)} ${escapeHtml(match.teamB.name)}</span>`;
      startButton.textContent = '🔄 Reiniciar Copa';
    } else if (cup.status === 'completed' && cup.champion) {
      status.textContent = `Copa completada · ${WORLD_CUP_TOTAL_MATCHES}/${WORLD_CUP_TOTAL_MATCHES} partidos`;
      fixture.innerHTML = `🏆 Campeón: ${renderTeamFlagHtml(cup.champion.key, cup.champion.flag)} ${escapeHtml(cup.champion.name)}`;
      startButton.textContent = '🏆 Nueva Copa de 64';
    } else {
      status.textContent = `${WORLD_CUP_TEAM_COUNT} países · ${WORLD_CUP_ROUND_COUNTS.length} rondas · ${WORLD_CUP_TOTAL_MATCHES} partidos · siembra inicial por ELO`;
      fixture.textContent = 'Sin Copa Mundial activa.';
      startButton.textContent = '🏆 Iniciar Copa de 64';
    }
    rounds.innerHTML = cup.rounds.length
      ? cup.rounds.map((round, index) => {
          const roundWins = round.filter((match) => match.winner !== null).length;
          return `<span style="padding:2px 4px;border-radius:4px;background:rgba(255,255,255,0.06);">${roundLabels[index]}: ${roundWins}/${round.length}</span>`;
        }).join('')
      : '64 → 32 → 16 → 8 → 4 → 2 → campeón';

    const rosterLocked = cup.status === 'in_progress';
    for (const id of ['btnAddRoster', 'inAddFlag', 'inAddName', 'inAddKey']) {
      ($(id) as HTMLButtonElement | HTMLInputElement).disabled = rosterLocked;
    }
  }

  renderRosterChips(): void {
    const container = $('rosterChips');
    container.innerHTML = state.roster
      .map(
        (r, idx) => `
      <span style="display:inline-flex;align-items:center;gap:4px;background:rgba(255,255,255,0.06);border:1px solid ${hexToRgba(r.color, 0.45)};border-radius:8px;padding:3px 7px;font-size:9.5px;font-weight:700;">
        <span>${renderTeamFlagHtml(r.key, r.flag, 'inline')} ${escapeHtml(r.name)}</span>
        ${state.roster.length > 2 && state.worldCup.status !== 'in_progress' ? `<button data-remove-idx="${idx}" style="background:none;border:none;color:#FDA4AF;cursor:pointer;font-size:10px;padding:0;">✕</button>` : ''}
      </span>`
      )
      .join('');

    container.querySelectorAll<HTMLButtonElement>('[data-remove-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.removeIdx);
        if (state.roster.length > 2 && state.worldCup.status !== 'in_progress') {
          state.roster.splice(idx, 1);
          this.renderRosterChips();
          savePersistentState();
        }
      });
    });
  }

  renderGiftMapperTable(): void {
    const tbody = $('giftMapperBody');
    tbody.innerHTML = state.giftSlots
      .map(
        (slot, idx) => `
      <tr>
        <td style="font-weight:700;color:#E2E8F0;white-space:nowrap;">${escapeHtml(slot.emoji)} ${escapeHtml(slot.label)}</td>
        <td><input data-idx="${idx}" data-field="matchers" class="inp gm-inp" value="${escapeHtml(slot.matchers)}" /></td>
        <td><input data-idx="${idx}" data-field="coins" type="number" min="1" class="inp gm-inp tabular" value="${slot.coins}" style="width:44px;text-align:right;" /></td>
        <td>
          <div style="display:flex;gap:3px;align-items:center;">
            <input data-idx="${idx}" data-field="imgUrl" class="inp gm-inp" placeholder="URL" value="${slot.imgUrl.startsWith('http') ? escapeHtml(slot.imgUrl) : ''}" style="width:48px;" />
            <label class="btn" style="padding:3px 5px;font-size:9px;cursor:pointer;" title="Subir PNG">📁<input data-idx="${idx}" type="file" accept="image/png,image/webp,image/jpeg" class="gm-file hidden" /></label>
            ${slot.imgUrl ? `<button data-clear-img="${idx}" class="btn btn-danger" style="padding:3px 5px;font-size:9px;" title="Volver a emoji">✕</button>` : ''}
          </div>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll<HTMLInputElement>('.gm-file').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const inputEl = e.target as HTMLInputElement;
        const file = inputEl.files?.[0];
        const idx = Number(inputEl.dataset.idx);
        if (file) {
          compressImageFile(file, (url) => {
            state.giftSlots[idx].imgUrl = url;
            this.renderGiftMapperTable();
            this.deps.renderGiftLegend();
            this.deps.platformManager.saveCurrentPlatformGifts();
            savePersistentState();
          });
        }
      });
    });

    tbody.querySelectorAll<HTMLButtonElement>('[data-clear-img]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.clearImg);
        state.giftSlots[idx].imgUrl = '';
        this.renderGiftMapperTable();
        this.deps.renderGiftLegend();
        this.deps.platformManager.saveCurrentPlatformGifts();
        savePersistentState();
      });
    });
  }

  /* ===================== LIGA (Fase A + Bracket Copa + Pase) ===================== */

  private renderLeague(tab: LeagueTab): void {
    const season = state.currentSeason;
    const daysRemaining = Math.max(0, Math.ceil((season.endDate - Date.now()) / 86_400_000));
    const totalRounds = season.standings.reduce((s, e) => s + e.wins, 0);

    const elSeason = $('leagueSeasonNum');
    const elDays = $('leagueSeasonDays');
    const elRounds = $('leagueRoundsCount');
    if (elSeason) elSeason.textContent = String(season.index).padStart(2, '0');
    if (elDays) elDays.textContent = String(daysRemaining);
    if (elRounds) elRounds.textContent = String(totalRounds);

    const content = $('leagueContent');
    if (!content) return;

    if (tab === 'standings') content.innerHTML = this.renderStandingsTab();
    else if (tab === 'cup') content.innerHTML = this.renderCupTab();
    else if (tab === 'mvps') content.innerHTML = this.renderMvpsTab();
    else if (tab === 'gifters') content.innerHTML = this.renderGiftersTab();
    else if (tab === 'pass') content.innerHTML = this.renderPassTab();
    else content.innerHTML = this.renderHistoryTab();

    if (tab === 'cup') {
      content.querySelectorAll<HTMLButtonElement>('[data-cup-round]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.cupRoundIdx = Number(btn.dataset.cupRound);
          this.renderLeague('cup');
        });
      });
      content.querySelector<HTMLButtonElement>('[data-start-cup-inline]')?.addEventListener('click', () => {
        this.deps.startWorldCup();
        this.cupRoundIdx = 0;
        this.renderLeague('cup');
      });
      const liveCard = content.querySelector<HTMLElement>('.cup-match-card.is-live');
      if (liveCard) {
        requestAnimationFrame(() => liveCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
      }
    } else if (tab === 'gifters') {
      content.querySelectorAll<HTMLButtonElement>('[data-gifter-period]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.gifterPeriod = (btn.dataset.gifterPeriod as GifterPeriod) || 'season';
          this.renderLeague('gifters');
        });
      });
    }
  }

  private renderCupTab(): string {
    const cup = state.worldCup;
    if (!cup.rounds.length) {
      return `
        <div class="league-empty">
          <div style="margin-bottom:10px;">No hay una Copa Mundial de 64 activa en este momento.</div>
          <button data-start-cup-inline class="btn btn-amber">🏆 Iniciar Copa de 64</button>
        </div>`;
    }

    const roundLabels = ['64', '32', '16', '8', '4', '🏆'];
    const roundTitles = [
      'Ronda de 64',
      'Ronda de 32',
      'Octavos de Final',
      'Cuartos de Final',
      'Semifinales',
      'Gran Final',
    ];
    const completed = countCompletedWorldCupMatches(cup);
    const currentMatch = getCurrentWorldCupMatch(cup);
    const liveRoundIdx = currentMatch
      ? cup.rounds.findIndex((r) => r.includes(currentMatch))
      : cup.status === 'completed'
        ? cup.rounds.length - 1
        : 0;

    if (this.cupRoundIdx === null || this.cupRoundIdx < 0 || this.cupRoundIdx >= cup.rounds.length) {
      this.cupRoundIdx = Math.max(0, liveRoundIdx);
    }

    const selectedIdx = this.cupRoundIdx;
    const selectedRound = cup.rounds[selectedIdx];

    const summaryText = cup.status === 'completed' && cup.champion
      ? `🏆 Campeón: ${escapeHtml(cup.champion.name)}`
      : `${roundTitles[Math.max(0, liveRoundIdx)]} · ${completed}/${WORLD_CUP_TOTAL_MATCHES} partidos`;

    const pillsHtml = cup.rounds.map((round, idx) => {
      const doneCount = round.filter((m) => m.winner !== null).length;
      const isDone = doneCount === round.length;
      const isActive = idx === selectedIdx;
      const cls = isActive ? 'active' : isDone ? 'done' : '';
      return `
        <button data-cup-round="${idx}" class="cup-round-pill ${cls}">
          <strong>${roundLabels[idx]}</strong>
          <span class="tabular">${doneCount}/${round.length}</span>
        </button>`;
    }).join('');

    const renderTeamRow = (
      team: TeamPreset | null,
      winnerKey: string | null
    ) => {
      if (!team) {
        return `<div class="cup-team-row is-tbd"><span class="cup-team-name">Por definir</span></div>`;
      }
      const isWinner = winnerKey !== null && winnerKey === team.key;
      const isLoser = winnerKey !== null && winnerKey !== team.key;
      const cls = isWinner ? 'is-winner' : isLoser ? 'is-loser' : '';
      return `
        <div class="cup-team-row ${cls}">
          ${renderTeamFlagHtml(team.key, team.flag, 'inline')}
          <span class="cup-team-name">${escapeHtml(team.name)}</span>
          ${isWinner ? '<span class="cup-team-tag">✓ AVANZA</span>' : ''}
        </div>`;
    };

    const renderMatchCard = (match: typeof selectedRound[number], idx: number) => {
      const isLive = currentMatch === match;
      const isDone = match.winner !== null;
      const cardCls = isLive ? 'is-live' : isDone ? 'is-done' : '';
      const badge = isLive
        ? '<span class="cup-match-badge live">🔴 EN VIVO</span>'
        : isDone
          ? '<span class="cup-match-badge done">✓ FINAL</span>'
          : '<span class="cup-match-badge pending">⏳ PENDIENTE</span>';
      return `
        <div class="cup-match-card ${cardCls}">
          <div class="cup-match-head">
            <span>Partido #${idx + 1}</span>
            ${badge}
          </div>
          ${renderTeamRow(match.teamA, match.winner?.key ?? null)}
          ${renderTeamRow(match.teamB, match.winner?.key ?? null)}
        </div>`;
    };

    let matchesHtml = '';
    if (selectedIdx === 3 || selectedIdx === 4) {
      for (let i = 0; i < selectedRound.length; i += 2) {
        matchesHtml += `<div class="cup-bracket-pair">
          ${renderMatchCard(selectedRound[i], i)}
          ${selectedRound[i + 1] ? renderMatchCard(selectedRound[i + 1], i + 1) : ''}
        </div>`;
      }
    } else {
      matchesHtml = selectedRound.map((m, idx) => renderMatchCard(m, idx)).join('');
    }

    return `
      <div class="cup-summary-bar">
        <span>${summaryText}</span>
        <span class="tabular">${Math.round((completed / WORLD_CUP_TOTAL_MATCHES) * 100)}%</span>
      </div>
      <div class="cup-round-pills">${pillsHtml}</div>
      <div class="league-subhead">${roundTitles[selectedIdx]} (${selectedRound.length} ${selectedRound.length === 1 ? 'partido' : 'partidos'})</div>
      <div class="cup-match-list">${matchesHtml}</div>
    `;
  }

  private renderStandingsTab(): string {
    const standings = getStandings();
    const tAKey = state.teamA.key;
    const tBKey = state.teamB.key;

    const calendarRows = getWeeklyCalendar()
      .map((item) => `
        <div class="league-row${item.isToday ? ' podium-1' : ''}" style="padding:5px 8px;">
          <div class="league-pos" style="width:28px;font-size:9px;">${item.dayShort}</div>
          <div class="league-flag" style="font-size:12px;">${item.badge}</div>
          <div class="league-name" style="font-size:9.5px;">${escapeHtml(item.title)}</div>
          <div class="league-meta" style="font-size:8.5px;color:${item.isToday ? '#FDE68A' : '#94A3B8'};">${item.isToday ? 'HOY · ' : ''}${escapeHtml(item.detail)}</div>
        </div>`)
      .join('');

    const rows = standings.map((s, idx) => {
      const podium = idx < 3 ? ` podium-${idx + 1}` : '';
      const isCurrent = s.key === tAKey || s.key === tBKey;
      const highlight = isCurrent ? ` style="border-color:${s.color};box-shadow:0 0 8px ${hexToRgba(s.color, 0.28)};"` : '';
      const streakRec = state.teamRecords[s.key];
      const streakBadge = streakRec && streakRec.streak >= 2
        ? `<span style="font-size:8.5px;color:#FB923C;font-weight:800;">🔥${streakRec.streak}</span>`
        : '';
      return `
        <div class="league-row${podium}"${highlight}>
          <div class="league-pos">${idx + 1}</div>
          <div class="league-flag">${escapeHtml(s.flag)}</div>
          <div class="league-name" style="color:${s.color};">${escapeHtml(s.name)}${streakBadge ? ' ' + streakBadge : ''}</div>
          <div class="league-meta">${s.wins}W-${s.losses}L</div>
          <div class="league-pts tabular">${s.points}</div>
        </div>`;
    }).join('');

    const records = state.globalRecords;
    const recItem = (label: string, val: string, icon: string, color: string) =>
      `<div style="display:flex;align-items:center;gap:6px;padding:5px 7px;border-radius:8px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.06);margin-bottom:3px;font-size:9.5px;">
        <span style="font-size:12px;">${icon}</span>
        <span style="flex:1;color:#CBD5E1;font-weight:700;">${label}</span>
        <span class="tabular" style="color:${color};font-weight:800;">${val}</span>
      </div>`;

    const recordsBlock = `
      <div class="league-subhead">🏅 Récords Globales</div>
      ${records.biggestSingleRound
        ? recItem('Ronda con más coins', `${fmtCoins(records.biggestSingleRound.coins)} 🪙`, '💰', '#FDE047')
        : ''}
      ${records.fastestRound
        ? recItem('Ronda más rápida', fmtDuration(records.fastestRound.durationSec), '⚡', '#34D399')
        : ''}
      ${records.longestRound
        ? recItem('Ronda más larga', fmtDuration(records.longestRound.durationSec), '🕰️', '#38BDF8')
        : ''}
      ${records.biggestUpset
        ? recItem('Mayor upset (ELO)', `+${records.biggestUpset.eloDiff} pts`, '🎯', '#F472B6')
        : ''}`;

    if (!rows) return `<div class="league-empty">Sin partidos jugados en esta temporada.</div>`;

    return `
      <div class="league-subhead">📅 Calendario Semanal</div>
      ${calendarRows}
      <div class="league-subhead">Tabla de la Temporada ${String(state.currentSeason.index).padStart(2, '0')}</div>
      ${rows}
      ${recordsBlock}
    `;
  }

  private renderMvpsTab(): string {
    const sessionTop = Object.values(state.sessionMVP)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);

    const historical = getTopPlayers(20);

    const renderRow = (
      pos: number,
      avatarUrl: string,
      user: string,
      color: string,
      score: number,
      meta: string
    ) => {
      const av = getAvatar(avatarUrl, user);
      const podium = pos < 3 ? ` podium-${pos + 1}` : '';
      return `
        <div class="league-row${podium}">
          <div class="league-pos">${pos + 1}</div>
          <img class="league-avatar" src="${av.dataUrl}" alt="" />
          <div class="league-name">${escapeHtml(user)}</div>
          <div class="league-meta">${meta}</div>
          <div class="league-pts tabular" style="color:${color};">${score >= 1000 ? `${(score / 1000).toFixed(1)}k` : score}</div>
        </div>`;
    };

    const sessionBlock = sessionTop.length
      ? sessionTop.map((m, i) => {
          const teamColor = m.team === 'A' ? state.teamA.color : state.teamB.color;
          const teamName = m.team === 'A' ? state.teamA.key : state.teamB.key;
          return renderRow(i, m.avatarUrl, m.user, teamColor, m.score, teamName);
        }).join('')
      : `<div class="league-empty">Aún sin MVPs en esta sesión.</div>`;

    const lifetimeBlock = historical.length
      ? historical.map((p, i) => {
          const color = p.favoriteTeam === 'A' ? state.teamA.color : p.favoriteTeam === 'B' ? state.teamB.color : '#FBBF24';
          const streakTag = (p.dailyStreak ?? 0) >= 2 ? ` · 🔥${p.dailyStreak}d` : '';
          const meta = `${p.mvpRounds}🏅 · ${fmtCoins(p.lifetime.coins)}🪙${streakTag}`;
          return renderRow(i, p.avatarUrl, p.user, color, p.peaks.maxSessionScore, meta);
        }).join('')
      : `<div class="league-empty">Sin históricos todavía. La próxima ronda abrirá el registro.</div>`;

    return `
      <div class="league-subhead">👑 MVPs de la Sesión (Live)</div>
      ${sessionBlock}
      <div class="league-subhead" style="margin-top:12px;">🏆 Top Histórico (Peak Score)</div>
      ${lifetimeBlock}
    `;
  }

  private renderGiftersTab(): string {
    const sel = (p: GifterPeriod, label: string) => {
      const active = this.gifterPeriod === p ? ' active' : '';
      return `<button data-gifter-period="${p}" class="${active.trim()}">${label}</button>`;
    };

    const gifters = getTopGifters(this.gifterPeriod, 10);

    const rows = gifters.length
      ? gifters.map((g, i) => {
          const av = getAvatar(g.avatarUrl, g.user);
          const podium = i < 3 ? ` podium-${i + 1}` : '';
          const player = state.playerRecords[g.user];
          const meta = player
            ? `${player.lifetime.gifts}g · ${player.mvpRounds}🏅`
            : '';
          return `
            <div class="league-row${podium}">
              <div class="league-pos">${i + 1}</div>
              <img class="league-avatar" src="${av.dataUrl}" alt="" />
              <div class="league-name">${escapeHtml(g.user)}</div>
              <div class="league-meta">${meta}</div>
              <div class="league-pts tabular" style="color:#FDE047;">${fmtCoins(g.coins)}🪙</div>
            </div>`;
        }).join('')
      : `<div class="league-empty">Aún sin gifters registrados en este periodo.</div>`;

    return `
      <div class="league-subhead">💰 Top Gifters</div>
      <div class="league-period-sel">
        ${sel('today', 'Hoy')}
        ${sel('season', 'Temporada')}
        ${sel('lifetime', 'Histórico')}
      </div>
      ${rows}
    `;
  }

  private renderPassTab(): string {
    const prevChamp = getPreviousSeasonChampion(state.seasonHistory);
    const champBanner = prevChamp
      ? `<div class="league-row podium-1" style="margin-bottom:8px;">
          <div class="league-flag">${escapeHtml(prevChamp.championFlag || '🏆')}</div>
          <div class="league-name">
            <div style="font-size:8px;color:#FDE68A;letter-spacing:0.08em;">CAMPEÓN ERA ${String(prevChamp.index).padStart(2, '0')}</div>
            <div style="color:#FFFFFF;">${escapeHtml(prevChamp.championName || '')}</div>
          </div>
          <div class="league-meta">${prevChamp.championMvp ? `👑 ${escapeHtml(prevChamp.championMvp.user)}` : 'Campeón'}</div>
        </div>`
      : `<div class="league-history-item" style="margin-bottom:8px;color:#CBD5E1;">
          ✨ <strong>Temporada ${String(state.currentSeason.index).padStart(2, '0')}</strong> · El campeón será coronado en la cinemática de la próxima era.
        </div>`;

    const tiersHtml = SEASON_PASS_TIERS.map((t) => `
      <div class="league-row" style="border-color:${hexToRgba(t.ringColor, 0.45)};">
        <div class="league-pos" style="color:${t.ringColor};">T${t.tier}</div>
        <div class="league-flag">${t.emblem}</div>
        <div class="league-name" style="color:${t.ringColor};">${escapeHtml(t.title)}</div>
        <div class="league-meta">Marco ${t.outerRingColor ? 'Doble' : 'Élite'}</div>
        <div class="league-pts tabular" style="color:#E2E8F0;font-size:10px;">${t.xpRequired} XP</div>
      </div>`).join('');

    const explorerRow = `
      <div class="league-row" style="border-color:rgba(163,230,53,0.45);">
        <div class="league-pos" style="color:#A3E635;">★</div>
        <div class="league-flag">🧭</div>
        <div class="league-name" style="color:#A3E635;">Explorador</div>
        <div class="league-meta">Marco Gratis</div>
        <div class="league-pts tabular" style="color:#E2E8F0;font-size:10px;">3 Biomas</div>
      </div>`;

    const playersWithXp = Object.values(state.playerRecords)
      .map((rec) => ({ rec, progress: getSeasonPassProgress(computeSeasonXp(rec)) }))
      .filter((entry) => entry.progress.xp > 0)
      .sort((a, b) => b.progress.xp - a.progress.xp)
      .slice(0, 10);

    const playersHtml = playersWithXp.length
      ? playersWithXp.map(({ rec, progress }, i) => {
          const av = getAvatar(rec.avatarUrl, rec.user);
          const cur = progress.current;
          const border = cur ? cur.ringColor : 'rgba(255,255,255,0.35)';
          const badgeText = cur ? `${cur.emblem} T${cur.tier}` : 'T0';
          const streakTag = (rec.dailyStreak ?? 0) >= 2 ? ` · 🔥${rec.dailyStreak}d` : '';
          return `
            <div class="league-row${i < 3 ? ` podium-${i + 1}` : ''}">
              <div class="league-pos">${i + 1}</div>
              <img class="league-avatar" src="${av.dataUrl}" alt="" style="border-color:${border};" />
              <div class="league-name">${escapeHtml(rec.user)}</div>
              <div class="league-meta">${badgeText} · ${progress.progressPct}%${streakTag}</div>
              <div class="league-pts tabular" style="color:${cur ? cur.ringColor : '#94A3B8'};font-size:10px;">${progress.xp} XP</div>
            </div>`;
        }).join('')
      : `<div class="league-empty">Los viewers suben en el Pase con taps, follows, shares, rachas diarias y regalos reales.</div>`;

    return `
      ${champBanner}
      <div class="league-subhead">🎟️ Pase Gratuito · Recompensas Cosméticas</div>
      ${tiersHtml}
      ${explorerRow}
      <div class="league-subhead" style="margin-top:12px;">⭐ Top Progreso del Pase</div>
      ${playersHtml}
    `;
  }

  private renderHistoryTab(): string {
    const rounds = getRecentRounds(20);

    if (!rounds.length) {
      return `<div class="league-empty">Aún no hay rondas cerradas. Juega la primera batalla para ver el historial.</div>`;
    }

    const items = rounds.map((r) => {
      const featured = r.featured ? ' featured' : '';
      const suddenTag = r.suddenDeath
        ? `<span class="league-record-badge" style="background:rgba(239,68,68,0.2);color:#FCA5A5;">💀 Súbita</span>`
        : '';
      const featTag = r.featured
        ? `<span class="league-record-badge" style="background:rgba(251,191,36,0.18);color:#FDE68A;">⭐ Featured</span>`
        : '';
      const mvpLine = r.mvp
        ? `<span style="color:#FDE68A;">👑 ${escapeHtml(r.mvp.user)} · ${r.mvp.score.toLocaleString()}</span>`
        : `<span style="color:#64748B;">— sin MVP</span>`;
      const gifterLine = r.topGifter
        ? `<span style="color:#FDE047;">💰 ${escapeHtml(r.topGifter.user)} · ${fmtCoins(r.topGifter.coins)}</span>`
        : '';
      return `
        <div class="league-history-item${featured}">
          <div class="league-history-line">
            <span class="league-history-winner">${escapeHtml(r.winnerName)}</span>
            <span style="color:#475569;font-size:8px;">def.</span>
            <span class="league-history-loser">${escapeHtml(r.loserName)}</span>
            ${featTag}${suddenTag}
            <span style="margin-left:auto;color:#64748B;font-size:8px;">${fmtAgo(r.ts)}</span>
          </div>
          <div class="league-history-meta">
            <span>⏱️ ${fmtDuration(r.durationSec)}</span>
            <span>🪙 ${fmtCoins(r.totalCoins)}</span>
            <span>❤️ ${r.totalTaps}</span>
            ${mvpLine}
            ${gifterLine}
          </div>
        </div>`;
    }).join('');

    return `
      <div class="league-subhead">📜 Últimas 20 Rondas</div>
      ${items}
    `;
  }

  /* ===================== ROSTER / GIFTS ===================== */

  private applyRosterPreset(list: TeamPreset[]): void {
    state.worldCup = createEmptyWorldCup();
    state.tournamentMode = true;
    state.roster = structuredClone(list);
    state.rosterCursor = 2;
    state.teamA = makeBaseState(state.roster[0], true);
    state.teamB = makeBaseState(state.roster[1], false);
    this.renderRosterChips();
    this.deps.applyTeamUI();
    savePersistentState();
    this.deps.resetRound();
  }

  private bindEvents(): void {
    const { synth, platformManager } = this.deps;

    document.getElementById('btnPreviewVictoryCamera')?.addEventListener('click', () => {
      this.deps.previewVictoryCamera();
    });

    $('btnSaveCustomBiome').addEventListener('click', () => {
      const name = ($('inCustomBiomeName') as HTMLInputElement).value;
      const icon = ($('inCustomBiomeIcon') as HTMLInputElement).value || '✨';
      const accent = ($('inCustomBiomeAccent') as HTMLInputElement).value;
      const ground = ($('inCustomBiomeGround') as HTMLInputElement).value;
      const id = `custom:${Date.now().toString(36)}` as `custom:${string}`;
      const saved = this.deps.customBiomeLibrary.save({
        id,
        name: name.trim() || 'MI BIOMA',
        icon,
        accent,
        sky: [ground, '#202c46', '#111827'],
        ground: [ground, '#334155', ground],
        water: [accent, '#38bdf8', '#1e3a5f'],
        bank: '#475569',
        bridge: ['#64748b', '#cbd5e1', '#334155'],
        bridgeLine: 'rgba(255,255,255,.55)',
        tower: {
          platform: '#64748b',
          wall: '#cbd5e1',
          roof: ground,
          stroke: '#1e293b',
          gem: accent,
          trim: '#f8fafc',
        },
      });
      if (saved) {
        registerCustomBiome(saved);
        this.syncCustomBiomeLibrary();
      }
    });
    $('btnActivateCustomBiome').addEventListener('click', () => {
      const select = $('selectCustomBiome') as HTMLSelectElement;
      if (!select.value) return;
      setActiveBiome(select.value as BiomeTheme['id']);
      savePersistentState();
    });
    $('btnDeleteCustomBiome').addEventListener('click', () => {
      const select = $('selectCustomBiome') as HTMLSelectElement;
      if (!select.value) return;
      unregisterCustomBiome(select.value as BiomeTheme['id']);
      if (this.deps.customBiomeLibrary.remove(select.value)) this.syncCustomBiomeLibrary();
      savePersistentState();
    });
    $('btnExportCustomBiomes').addEventListener('click', () => {
      downloadFile(
        `tactical_arena_biomes_${Date.now()}.json`,
        this.deps.customBiomeLibrary.exportJson(),
        'application/json'
      );
    });
    $('btnImportCustomBiomes').addEventListener('click', () => {
      ($('inImportCustomBiomes') as HTMLInputElement).click();
    });
    $('inImportCustomBiomes').addEventListener('change', (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const imported = this.deps.customBiomeLibrary.importJson(String(reader.result || ''));
        if (!imported) {
          window.alert('No se pudo importar la biblioteca de biomas.');
          return;
        }
        this.deps.customBiomeLibrary.list().forEach(registerCustomBiome);
        this.syncCustomBiomeLibrary();
        window.alert(`${imported} biomas importados.`);
      };
      reader.readAsText(file);
    });

    const applySceneSlider = () => {
      const hudInset = Number(($('sliderSceneHudInset') as HTMLInputElement).value);
      const notificationTop = Number(($('sliderSceneDockTop') as HTMLInputElement).value);
      const victoryInset = Number(($('sliderSceneVictoryInset') as HTMLInputElement).value);
      this.deps.setSceneOverrides({ hudInset, notificationTop, victoryInset });
      if ($('lblHudInset')) $('lblHudInset').textContent = `${hudInset}px`;
      if ($('lblSceneDockTop')) $('lblSceneDockTop').textContent = `${notificationTop}%`;
      if ($('lblSceneVictoryInset')) $('lblSceneVictoryInset').textContent = `${victoryInset}%`;
    };
    $('sliderSceneHudInset').addEventListener('input', applySceneSlider);
    $('sliderSceneDockTop').addEventListener('input', applySceneSlider);
    $('sliderSceneVictoryInset').addEventListener('input', applySceneSlider);
    $('btnResetSceneOverrides').addEventListener('click', () => {
      this.deps.resetSceneOverrides();
      const presetValue = document.documentElement.dataset.scenePreset;
      const presetId: ScenePresetId = isScenePresetId(presetValue) ? presetValue : 'arena';
      const preset = getScenePreset(presetId);
      ($('sliderSceneHudInset') as HTMLInputElement).value = String(preset.hudInset);
      ($('sliderSceneDockTop') as HTMLInputElement).value = String(preset.notificationTop);
      ($('sliderSceneVictoryInset') as HTMLInputElement).value = String(preset.victoryInset);
      $('lblHudInset').textContent = `${preset.hudInset}px`;
      $('lblSceneDockTop').textContent = `${preset.notificationTop}%`;
      $('lblSceneVictoryInset').textContent = `${preset.victoryInset}%`;
    });

    $('btnSaveScene').addEventListener('click', () => {
      const input = $('inSceneName') as HTMLInputElement;
      this.deps.saveScene(input.value);
      input.value = '';
      this.syncSceneLibrary();
    });
    $('btnLoadScene').addEventListener('click', () => {
      const select = $('selectSceneLibrary') as HTMLSelectElement;
      if (!select.value) return;
      if (!this.deps.loadScene(select.value)) return;
      this.syncScenePresetControls();
      this.syncSceneLibrary();
    });
    $('btnDeleteScene').addEventListener('click', () => {
      const select = $('selectSceneLibrary') as HTMLSelectElement;
      if (!select.value) return;
      if (!window.confirm('¿Eliminar esta escena guardada?')) return;
      if (this.deps.deleteScene(select.value)) this.syncSceneLibrary();
    });
    $('btnExportSceneLibrary').addEventListener('click', () => {
      downloadFile(
        `tactical_arena_scenes_${Date.now()}.json`,
        this.deps.exportSceneLibrary(),
        'application/json'
      );
    });
    $('btnImportSceneLibrary').addEventListener('click', () => {
      ($('inImportSceneLibrary') as HTMLInputElement).click();
    });
    $('inImportSceneLibrary').addEventListener('change', (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const imported = this.deps.importSceneLibrary(String(reader.result || ''));
        if (!imported) {
          window.alert('No se pudo importar la biblioteca de escenas.');
          return;
        }
        this.syncSceneLibrary();
        window.alert(`${imported} escenas importadas.`);
      };
      reader.readAsText(file);
    });

    document.getElementById('btnAlertMvpToggle')?.addEventListener('click', () => {
      const kind = 'mvp';
      this.deps.alertManager.setEnabled(kind, !this.deps.alertManager.get(kind).enabled);
      this.syncAlertControls();
    });
    document.getElementById('btnAlertLargeGiftToggle')?.addEventListener('click', () => {
      const kind = 'large_gift';
      this.deps.alertManager.setEnabled(kind, !this.deps.alertManager.get(kind).enabled);
      this.syncAlertControls();
    });

    document.querySelectorAll<HTMLButtonElement>('[data-scene-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.scenePreset;
        if (!isScenePresetId(id)) return;
        this.deps.applyScenePreset(id);
        const label = document.getElementById('lblScenePreset');
        if (label) label.textContent = getScenePreset(id).name;
        document.querySelectorAll<HTMLButtonElement>('[data-scene-preset]').forEach((sceneBtn) => {
          sceneBtn.setAttribute(
            'aria-pressed',
            String(sceneBtn.dataset.scenePreset === id)
          );
        });
      });
    });

    document.querySelectorAll<HTMLButtonElement>('[data-broadcast-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.broadcastLayout;
        if (!isBroadcastLayoutId(id)) return;
        this.deps.applyBroadcastLayout(id);
        const label = document.getElementById('lblBroadcastLayout');
        if (label) label.textContent = getBroadcastLayout(id).name;
        document.querySelectorAll<HTMLButtonElement>('[data-broadcast-layout]').forEach((layoutBtn) => {
          layoutBtn.setAttribute(
            'aria-pressed',
            String(layoutBtn.dataset.broadcastLayout === id)
          );
        });
      });
    });

    // Selector modular de plataforma
    document.querySelectorAll<HTMLButtonElement>('[data-platform-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.platformId as PlatformId | undefined;
        if (!id || id === platformManager.getActiveId()) return;
        platformManager.switchPlatform(id);
        this.renderGiftMapperTable();
        this.deps.renderGiftLegend();
        this.deps.applyTeamUI();
        this.syncControlButtons();
      });
    });

    $('wsUrl').addEventListener('input', (e) => {
      (e.target as HTMLInputElement).dataset.userEdited = '1';
    });

    // Barra superior y modales
    $('btnOpenPanel').addEventListener('click', () => this.togglePanel());
    $('btnClosePanel').addEventListener('click', () => this.togglePanel());
    $('wsPillTop').addEventListener('click', () => this.togglePanel());
    $('btnOpenTelemetry').addEventListener('click', () => this.toggleTelemetry());
    $('btnCloseTelemetry').addEventListener('click', () => this.toggleTelemetry());
    $('btnOpenLeague')?.addEventListener('click', () => this.toggleLeague());
    $('btnCloseLeague')?.addEventListener('click', () => this.toggleLeague());
    $('obsAudioUnlock').addEventListener('click', () => synth.unlock());

    // Tabs de la Liga (solo UI, el shortcut de teclado vive en InputShortcuts)
    document.querySelectorAll<HTMLButtonElement>('.league-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.leagueTab as LeagueTab | undefined;
        if (!tab) return;
        document.querySelectorAll('.league-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.leagueTab = tab;
        this.renderLeague(tab);
      });
    });

    // Controles generales
    $('btnQuickDemo').addEventListener('click', () => this.toggleDemoMode());
    $('btnDemoToggle').addEventListener('click', () => this.toggleDemoMode());
    $('btnQuickSafe').addEventListener('click', () => this.toggleSafeZones());
    $('btnSafeToggle').addEventListener('click', () => this.toggleSafeZones());

    const toggleAudio = () => {
      state.audioEnabled = !state.audioEnabled;
      this.syncControlButtons();
      savePersistentState();
    };
    $('btnQuickMute').addEventListener('click', toggleAudio);
    $('btnAudioToggle').addEventListener('click', toggleAudio);

    $('btnTtsToggle').addEventListener('click', () => {
      state.ttsEnabled = !state.ttsEnabled;
      this.syncControlButtons();
      savePersistentState();
    });

    $('btnAiToggle').addEventListener('click', () => {
      state.aiDirectorEnabled = !state.aiDirectorEnabled;
      this.syncControlButtons();
      savePersistentState();
    });

    $('btnExternalTelemetry').addEventListener('click', () => {
      const endpointInput = $('inExternalTelemetryUrl') as HTMLInputElement;
      const endpoint = sanitizeExternalEndpoint(endpointInput.value);
      if (!state.externalObservabilityEnabled && !endpoint) {
        window.alert('Introduce una URL HTTPS válida antes de activar observabilidad externa.');
        return;
      }
      state.externalObservabilityEndpoint = endpoint || '';
      state.externalObservabilityEnabled = !state.externalObservabilityEnabled;
      this.syncControlButtons();
      savePersistentState();
      if (state.externalObservabilityEnabled) this.deps.externalObservability.start();
      else this.deps.externalObservability.stop();
    });
    $('inExternalTelemetryUrl').addEventListener('change', (event) => {
      const endpoint = sanitizeExternalEndpoint((event.target as HTMLInputElement).value);
      if (!endpoint && (event.target as HTMLInputElement).value.trim()) {
        window.alert('La URL debe usar HTTPS o HTTP local.');
        (event.target as HTMLInputElement).value = '';
        return;
      }
      state.externalObservabilityEndpoint = endpoint || '';
      savePersistentState();
    });

    $('btnTriggerSudden').addEventListener('click', () => this.deps.activateSuddenDeath());
    $('btnResetRound').addEventListener('click', () => this.deps.resetRound());
    $('btnResetSession').addEventListener('click', () => this.deps.resetSession());
    $('btnTelReset').addEventListener('click', () => this.deps.resetSession());
    $('btnNewTournament').addEventListener('click', () => {
      const activeCupWarning = state.worldCup.status === 'in_progress'
        ? ' Se cancelará la Copa Mundial activa.'
        : '';
      if (!window.confirm(`¿Iniciar un torneo nuevo con los dos primeros equipos del roster? Se reiniciarán la pareja actual, sus victorias y la rotación; se activará el modo Torneo y se conservarán el resto de ajustes y el historial.${activeCupWarning}`)) return;
      this.deps.startNewTournament();
    });
    $('btnWorldCupStart').addEventListener('click', () => {
      if (state.worldCup.status === 'in_progress' &&
        !window.confirm('¿Reiniciar la Copa Mundial? Se perderá el avance de los partidos ya jugados.')) return;
      if (state.worldCup.status === 'completed' &&
        !window.confirm('¿Iniciar una nueva Copa Mundial de 64 equipos?')) return;
      this.deps.startWorldCup();
    });
    $('btnExportState').addEventListener('click', () => {
      const raw = exportPersistentState();
      if (!raw) return;
      downloadFile(`tactical_arena_state_v3_2_0_${Date.now()}.json`, raw, 'application/json');
    });
    $('btnImportState').addEventListener('click', () => {
      ($('inImportState') as HTMLInputElement).click();
    });
    $('inImportState').addEventListener('change', (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const imported = importPersistentState(String(reader.result || ''));
        if (!imported) {
          window.alert('No se pudo importar el estado: archivo inválido o versión incompatible.');
          return;
        }
        window.location.reload();
      };
      reader.readAsText(file);
    });
    $('btnExportEventJournal').addEventListener('click', () => {
      const raw = platformEventJournal.exportJson();
      downloadFile(
        `tactical_arena_events_${Date.now()}.json`,
        raw,
        'application/json'
      );
    });
    $('btnImportEventJournal').addEventListener('click', () => {
      ($('inImportEventJournal') as HTMLInputElement).click();
    });
    $('inImportEventJournal').addEventListener('change', (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const imported = platformEventJournal.importJson(String(reader.result || ''));
        if (!imported) {
          window.alert('No se pudo importar el journal: archivo inválido o formato incompatible.');
          return;
        }
        if (!window.confirm(`Importados ${imported} eventos. ¿Reproducirlos ahora?`)) return;
        const replayed = platformEventJournal.replay(
          new PlatformEventDeduplicator()
        );
        window.alert(`Journal reproducido: ${replayed} eventos emitidos.`);
      };
      reader.readAsText(file);
    });
    $('btnRestoreBackup').addEventListener('click', () => {
      const snapshot = listPersistenceSnapshots().find((item) => item.kind === 'backup');
      if (!snapshot) return;
      if (!window.confirm('¿Restaurar el respaldo persistido más reciente?')) return;
      if (!restorePersistenceSnapshot(snapshot.key)) {
        window.alert('No se pudo restaurar el respaldo.');
        return;
      }
      window.location.reload();
    });
    $('btnRestoreCorrupt').addEventListener('click', () => {
      const snapshot = listPersistenceSnapshots().find((item) => item.kind === 'corrupt');
      if (!snapshot) return;
      if (!window.confirm('¿Intentar recuperar el último estado marcado como corrupto?')) return;
      if (!restorePersistenceSnapshot(snapshot.key)) {
        window.alert('No se pudo recuperar el estado corrupto.');
        return;
      }
      window.location.reload();
    });

    // Música
    $('selMusicMode').addEventListener('change', (e) => {
      state.musicMode = (e.target as HTMLSelectElement).value as typeof state.musicMode;
      synth.applyMusicMode();
      savePersistentState();
    });
    $('sliderMusicVol').addEventListener('input', (e) => {
      const val = (e.target as HTMLInputElement).value;
      state.musicVolume = Number(val) / 100;
      $('lblMusicVol').textContent = `${val}%`;
      synth.syncVolume();
      savePersistentState();
    });
    $('inMusicFile').addEventListener('change', (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        synth.loadCustomFile(file);
        this.syncControlButtons();
        savePersistentState();
      }
    });

    // Tap Tap y Pruebas Manuales
    $('sliderPersonalTap').addEventListener('input', (e) => {
      state.personalTapThreshold = Number((e.target as HTMLInputElement).value);
      this.syncControlButtons();
      savePersistentState();
    });
    $('sliderFrenzyGoal').addEventListener('input', (e) => {
      state.frenzyGoalLikes = Number((e.target as HTMLInputElement).value);
      this.syncControlButtons();
      savePersistentState();
    });
    $('btnUnderdogTapToggle').addEventListener('click', () => {
      state.unalignedTapSupportsUnderdog = !state.unalignedTapSupportsUnderdog;
      this.syncControlButtons();
      savePersistentState();
    });
    $('btnTestTapA').addEventListener('click', () => this.deps.simulateTap('A'));
    $('btnTestTapB').addEventListener('click', () => this.deps.simulateTap('B'));
    $('btnTestFrenzy').addEventListener('click', () => this.deps.activateFrenzy());
    $('btnTestFollow').addEventListener('click', () => this.deps.simulateFollow());
    $('btnTestShare').addEventListener('click', () => this.deps.simulateShare());
    $('btnTestMeteor').addEventListener('click', () => this.deps.triggerMeteorShower('Manual'));
    document.querySelectorAll<HTMLButtonElement>('[data-test-gift-team]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const team = btn.dataset.testGiftTeam === 'B' ? 'B' : 'A';
        const tier = Number(btn.dataset.testGiftTier) || 1;
        this.deps.manualTestGift(team, tier);
      });
    });

    // WebSocket / Plataforma activa
    $('btnWsConnect').addEventListener('click', () => {
      if (platformManager.isConnected) platformManager.disconnect();
      else platformManager.connect(($('wsUrl') as HTMLInputElement).value);
    });

    // Torneo y Roster
    $('btnTournamentToggle').addEventListener('click', () => {
      if (!state.tournamentMode && state.worldCup.status === 'in_progress') {
        if (!window.confirm('Activar King of the Hill cancelará la Copa Mundial activa. ¿Continuar?')) return;
        state.worldCup = createEmptyWorldCup();
      }
      state.tournamentMode = !state.tournamentMode;
      this.deps.applyTeamUI();
      savePersistentState();
    });
    $('btnPresetWorld').addEventListener('click', () => this.applyRosterPreset(WORLD_ROSTER));
    $('btnPresetLigaMX').addEventListener('click', () => this.applyRosterPreset(LIGAMX_ROSTER));
    $('btnPresetMexicoCities').addEventListener('click', () => this.applyRosterPreset(MEXICO_CITIES_ROSTER));
    $('btnAddRoster').addEventListener('click', () => {
      const flagInp = $('inAddFlag') as HTMLInputElement;
      const nameInp = $('inAddName') as HTMLInputElement;
      const keyInp = $('inAddKey') as HTMLInputElement;
      const name = nameInp.value.trim().toUpperCase();
      if (!name) return;
      if (state.roster.length >= WORLD_CUP_TEAM_COUNT) {
        window.alert(`El roster puede tener como máximo ${WORLD_CUP_TEAM_COUNT} equipos.`);
        return;
      }
      const flag = flagInp.value.trim() || '🏳️';
      const key = (keyInp.value.trim() || name.slice(0, 2)).toUpperCase();
      const colors = ['#10B981', '#38BDF8', '#F59E0B', '#F43F5E', '#8B5CF6', '#EC4899'];
      state.roster.push({
        name,
        flag,
        key,
        aliases: [key.toLowerCase(), name.toLowerCase()],
        color: colors[state.roster.length % colors.length],
      });
      flagInp.value = '';
      nameInp.value = '';
      keyInp.value = '';
      this.renderRosterChips();
      savePersistentState();
    });

    // Gift Mapper
    $('btnSaveGifts').addEventListener('click', () => {
      document.querySelectorAll<HTMLInputElement>('.gm-inp').forEach((inp) => {
        const idx = Number(inp.dataset.idx);
        const field = inp.dataset.field;
        if (field === 'coins') {
          state.giftSlots[idx].coins = Math.max(1, Number(inp.value) || 1);
        } else if (field === 'imgUrl') {
          const val = inp.value.trim();
          if (val) {
            state.giftSlots[idx].imgUrl = val;
          } else if (state.giftSlots[idx].imgUrl.startsWith('http')) {
            state.giftSlots[idx].imgUrl = '';
          }
        } else if (field === 'matchers') {
          const val = inp.value.trim();
          if (val) {
            state.giftSlots[idx].matchers = val;
            const firstAlias = val.split(',').map((x) => x.trim()).find((x) => isNaN(Number(x)));
            if (firstAlias) state.giftSlots[idx].display = firstAlias;
          }
        }
      });
      this.renderGiftMapperTable();
      this.deps.renderGiftLegend();
      this.deps.updatePanicAlerts();
      platformManager.saveCurrentPlatformGifts();
      savePersistentState();
      synth.playSFX('frenzy');
    });

    // Exportación Telemetría
    $('btnExportJson').addEventListener('click', () => {
      const payload = {
        ...state.telemetry,
        topMVP: Object.values(state.sessionMVP).sort((a, b) => b.score - a.score).slice(0, 10),
        balance: computeBalanceReport(state.roundLogs, state.giftSlots, state.telemetry.giftBreakdown),
        league: {
          season: state.currentSeason,
          teamRecords: state.teamRecords,
          globalRecords: state.globalRecords,
          recentRounds: state.roundLogs.slice(0, 50),
        },
      };
      downloadFile(`tactical_v3_2_0_telemetry_${Date.now()}.json`, JSON.stringify(payload, null, 2), 'application/json');
    });
    $('btnExportCsv').addEventListener('click', () => {
      const rows: [string, string | number][] = [
        ['Metrica', 'Valor'],
        ['Monedas', state.telemetry.totalCoins],
        ['Regalos', state.telemetry.totalGifts],
        ['Taps', state.telemetry.totalTaps],
        ['Follows', state.telemetry.totalFollows],
        ['Shares', state.telemetry.totalShares],
      ];
      Object.entries(state.telemetry.giftBreakdown).forEach(([n, inf]) => {
        rows.push([n, `${inf.count} (${inf.coins} coins)`]);
      });
      downloadFile(`tactical_v3_2_0_telemetry_${Date.now()}.csv`, rows.map((r) => r.join(',')).join('\n'), 'text/csv;charset=utf-8;');
    });
  }
}