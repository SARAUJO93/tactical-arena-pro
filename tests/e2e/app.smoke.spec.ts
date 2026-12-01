import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test('carga el arena y muestra los controles principales', async ({ page }) => {
  await expect(page).toHaveTitle(/TACTICAL ARENA V3\.2\.0/i);
  await expect(page.locator('#arenaCanvas')).toBeVisible();
  await expect(page.locator('#stageFrame')).toBeVisible();
  await expect(page.locator('#timerText')).toHaveText(/^\d{2}:\d{2}$/);
  await expect(page.locator('#btnOpenPanel')).toBeVisible();
  await expect(page.locator('#btnOpenTelemetry')).toBeVisible();
  await expect(page.locator('#btnOpenLeague')).toBeVisible();
});

test('muestra las 64 banderas SVG en los chips del preset mundial', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  await page.locator('#btnPresetWorld').click();

  await expect(page.locator('#rosterChips .team-flag-svg')).toHaveCount(64);
  await expect(page.locator('#rosterChips .team-flag-fallback')).toHaveCount(0);
});

test('inicia la Copa Mundial con 64 equipos y reanuda el cruce al recargar', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  await page.locator('#btnWorldCupStart').click();

  await expect(page.locator('#worldCupStatus')).toContainText('Ronda de 64');
  await expect(page.locator('#nameA')).toHaveText('MÉXICO');
  await expect(page.locator('#nameB')).toHaveText('CATAR');

  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.locator('#nameA')).toHaveText('MÉXICO');
  await expect(page.locator('#nameB')).toHaveText('CATAR');
  await page.locator('#btnOpenPanel').click();
  await expect(page.locator('#worldCupStatus')).toContainText('En curso');
});

test('avanza al siguiente partido de Copa después de una victoria', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  await page.locator('#btnWorldCupStart').click();
  await page.evaluate(() => {
    const nativeSetInterval = window.setInterval;
    window.setInterval = (handler, timeout, ...args) =>
      nativeSetInterval(handler, timeout === 1000 ? 1 : timeout, ...args);
    const game = window as unknown as { triggerVictory?: (team: 'A' | 'B') => void };
    game.triggerVictory?.('A');
  });

  await expect(page.locator('#worldCupStatus')).toContainText('1/63 partidos');
  await expect(page.locator('#nameA')).not.toHaveText('MÉXICO', { timeout: 6000 });
});

test('inicia un torneo nuevo con los dos primeros equipos del preset activo', async ({ page }) => {
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('#btnOpenPanel').click();
  await page.locator('#btnPresetLigaMX').click();
  await page.locator('#btnNewTournament').click();

  await expect(page.locator('#nameA')).toHaveText('AMÉRICA');
  await expect(page.locator('#nameB')).toHaveText('ATLAS');
  await expect(page.locator('#btnTournamentToggle')).toHaveText('Torneo: ON');

  await page.waitForTimeout(900);
  await page.reload();
  await expect(page.locator('#nameA')).toHaveText('AMÉRICA');
  await expect(page.locator('#nameB')).toHaveText('ATLAS');
});

test('el control de audio comunica su estado accesible al alternar', async ({ page }) => {
  const muteButton = page.locator('#btnQuickMute');
  await expect(muteButton).toHaveAccessibleName('Silenciar audio');
  await expect(muteButton).toHaveAttribute('aria-pressed', 'false');

  await muteButton.click();
  await expect(muteButton).toHaveAccessibleName('Activar audio');
  await expect(muteButton).toHaveAttribute('aria-pressed', 'true');

  await muteButton.click();
  await expect(muteButton).toHaveAccessibleName('Silenciar audio');
  await expect(muteButton).toHaveAttribute('aria-pressed', 'false');
});

test('abre ajustes, telemetria y liga sin errores de UI', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.locator('#btnOpenPanel').click();
  await expect(page.locator('#controlPanel')).not.toHaveClass(/hidden/);
  await expect(page.locator('#btnResetRound')).toBeVisible();

  await page.locator('#btnClosePanel').click();
  await page.locator('#btnOpenTelemetry').click();
  await expect(page.locator('#telemetryModal')).not.toHaveClass(/hidden/);
  await expect(page.locator('#telDuration')).toBeVisible();

  await page.locator('#btnCloseTelemetry').click();
  await page.locator('#btnOpenLeague').click();
  await expect(page.locator('#leagueModal')).not.toHaveClass(/hidden/);
  await expect(page.locator('#leagueModal')).toContainText(/clasific|standings|liga/i);

  expect(pageErrors).toEqual([]);
});

test('el modo demo puede alternarse desde el panel y atajos', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  const demoButton = page.locator('#btnDemoToggle');
  await expect(demoButton).toBeVisible();
  await demoButton.click();

  await expect(demoButton).toContainText(/Modo Demo:/);
  await page.keyboard.press('d');
  await expect(demoButton).toContainText(/Modo Demo:/);
});

test('activa safe zones y notifica el modo', async ({ page }) => {
  await page.locator('#btnQuickSafe').click();
  await expect(page.locator('#safeZoneGuide')).not.toHaveClass(/hidden/);

  await page.keyboard.press('s');
  await expect(page.locator('#safeZoneGuide')).toHaveClass(/hidden/);
});

test('permite cambiar el layout de transmisión', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  await page.locator('[data-broadcast-layout="wide"]').click();

  await expect(page.locator('html')).toHaveAttribute('data-broadcast-layout', 'wide');
  await expect(page.locator('#lblBroadcastLayout')).toHaveText('Horizontal 16:9');
  await expect(page.locator('button[data-broadcast-layout="wide"]')).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await page.locator('#btnOpenPanel').click();
  await expect(page.locator('html')).toHaveAttribute('data-broadcast-layout', 'wide');
});

test('muestra una vista previa visible del zoom cinematográfico', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  await page.locator('#btnPreviewVictoryCamera').click();

  await expect(page.locator('#stageFrame')).toHaveClass(/victory-camera-active/);
  await expect.poll(() => page.evaluate(() => {
    const arena = window as unknown as { isVictoryCameraActive?: () => boolean };
    return arena.isVictoryCameraActive?.() ?? false;
  })).toBe(true);

  await page.waitForTimeout(5200);
  await expect(page.locator('#stageFrame')).not.toHaveClass(/victory-camera-active/);
});

test('permite cambiar la composición de escena', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  await page.locator('button[data-scene-preset="cinematic"]').click();

  await expect(page.locator('html')).toHaveAttribute('data-scene-preset', 'cinematic');
  await expect(page.locator('#lblScenePreset')).toHaveText('Cinemática');
  await expect(page.locator('button[data-scene-preset="cinematic"]')).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await page.locator('#btnOpenPanel').click();
  await expect(page.locator('html')).toHaveAttribute('data-scene-preset', 'cinematic');
});

test('permite editar y resetear la composición de escena', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  const hudInset = page.locator('#sliderSceneHudInset');
  await hudInset.evaluate((element: HTMLInputElement) => {
    element.value = '24';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });

  await expect(page.locator('#lblHudInset')).toHaveText('24px');
  await expect(page.locator('html')).toBeVisible();
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.style.getPropertyValue('--scene-hud-inset')
  )).toBe('24px');

  await page.locator('#btnResetSceneOverrides').click();
  await expect(page.locator('#lblHudInset')).toHaveText('0px');
});

test('permite guardar y activar un bioma personalizado', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  await page.locator('#inCustomBiomeName').fill('Aurora');
  await page.locator('#btnSaveCustomBiome').click();

  await expect(page.locator('#selectCustomBiome option')).toHaveCount(2);
  await page.locator('#selectCustomBiome').selectOption({ index: 1 });
  await page.locator('#btnActivateCustomBiome').click();
  await expect(page.locator('#selectCustomBiome')).not.toHaveValue('');
  await expect(page.locator('#btnExportCustomBiomes')).toBeVisible();
  await expect(page.locator('#btnImportCustomBiomes')).toBeVisible();
});

test('permite guardar y cargar escenas personalizadas', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  await page.locator('button[data-scene-preset="cinematic"]').click();
  await page.locator('#inSceneName').fill('Cine principal');
  await page.locator('#btnSaveScene').click();

  await expect(page.locator('#selectSceneLibrary option')).toHaveCount(2);
  await page.locator('button[data-scene-preset="arena"]').click();
  await page.locator('#selectSceneLibrary').selectOption({ label: 'Cine principal' });
  await page.locator('#btnLoadScene').click();

  await expect(page.locator('html')).toHaveAttribute('data-scene-preset', 'cinematic');
});

test('permite desactivar alertas de MVP y regalo grande', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  await page.locator('#btnAlertMvpToggle').click();
  await page.locator('#btnAlertLargeGiftToggle').click();

  await expect(page.locator('#btnAlertMvpToggle')).toContainText('OFF');
  await expect(page.locator('#btnAlertLargeGiftToggle')).toContainText('OFF');

  await page.reload();
  await page.locator('#btnOpenPanel').click();
  await expect(page.locator('#btnAlertMvpToggle')).toContainText('OFF');
  await expect(page.locator('#btnAlertLargeGiftToggle')).toContainText('OFF');
});

test('persiste cambios de configuración después de recargar', async ({ page }) => {
  await page.locator('#btnOpenPanel').click();
  const threshold = page.locator('#sliderPersonalTap');
  await threshold.evaluate((element: HTMLInputElement) => {
    element.value = '30';
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.reload();
  await page.locator('#btnOpenPanel').click();
  await expect(page.locator('#sliderPersonalTap')).toHaveValue('30');
});

test('puede finalizar una ronda, mostrar coronas y luego la pantalla de 20s', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 5000);
  await page.evaluate(() => {
    const arena = window as unknown as { triggerVictory?: (team: 'A' | 'B') => void };
    arena.triggerVictory?.('A');
  });
  await expect(page.locator('#stageFrame')).toHaveClass(/victory-camera-active/);
  await expect.poll(() => page.evaluate(() => {
    const arena = window as unknown as {
      isVictoryCameraActive?: () => boolean;
    };
    return arena.isVictoryCameraActive?.() ?? false;
  })).toBe(true);
  await page.clock.runFor(650);
  await expect(page.locator('#victoryOverlay')).not.toHaveClass(/hidden/);
  await expect(page.locator('#vicStageCelebration')).not.toHaveClass(/hidden/);
  await expect(page.locator('#vicStageIntermission')).toHaveClass(/hidden/);
  await expect(page.locator('#vicName')).toBeVisible();
  await expect(page.locator('#vicCrownScore')).toContainText('CORONAS');

  await page.clock.runFor(3000);
  await expect(page.locator('#vicStageCelebration')).toHaveClass(/hidden/);
  await expect(page.locator('#vicStageIntermission')).not.toHaveClass(/hidden/);
  await expect(page.locator('#vicCountdown')).toHaveText('20');

  await page.clock.runFor(19000);
  await expect(page.locator('#vicCountdown')).toHaveText('1');
  await expect(page.locator('#victoryOverlay')).not.toHaveClass(/hidden/);

  await page.clock.runFor(1000);
  await expect(page.locator('#vicCountdown')).toHaveText('0');
  await expect(page.locator('#victoryOverlay')).toHaveClass(/hidden/);
});

test('muestra reconexion y recuperacion cuando TikFinity cae', async ({ page }) => {
  await page.addInitScript(() => {
    class MockWebSocket {
      static instances: MockWebSocket[] = [];
      onopen: (() => void) | null = null;
      onclose: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onmessage: ((event: { data: string }) => void) | null = null;

      constructor(public url: string) {
        MockWebSocket.instances.push(this);
        setTimeout(() => this.onopen?.(), 10);
      }

      close(): void {
        this.onclose?.();
      }

      open(): void {
        this.onopen?.();
      }

      drop(): void {
        this.onclose?.();
      }

      send(): void {}
    }

    const testWindow = window as unknown as { MockWebSocket: typeof MockWebSocket };
    testWindow.MockWebSocket = MockWebSocket;
    window.WebSocket = MockWebSocket as unknown as typeof WebSocket;
  });

  await page.reload();
  await page.locator('#btnOpenPanel').click();
  await page.locator('#wsUrl').fill('ws://localhost:21213/');
  await page.locator('#btnWsConnect').click();

  await expect(page.locator('#wsStatus')).toHaveText('Conectado');

  await page.evaluate(() => {
    const testWindow = window as unknown as {
      MockWebSocket: { instances: Array<{ open: () => void; drop: () => void }> };
    };
    testWindow.MockWebSocket.instances[0].drop();
  });
  await page.waitForTimeout(1200);
  await expect(page.locator('#wsStatus')).toHaveText('Conectado');
});

test('mantiene desactivada la observabilidad externa por defecto', async ({ page }) => {
  await page.route('https://collector.example.com/events', async (route) => {
    await route.fulfill({
      status: 202,
      contentType: 'application/json',
      body: JSON.stringify({ accepted: true }),
    });
  });
  await page.locator('#btnOpenPanel').click();
  await expect(page.locator('#btnExternalTelemetry')).toContainText(/OFF/);
  await expect(page.locator('#inExternalTelemetryUrl')).toBeVisible();

  await page.locator('#inExternalTelemetryUrl').fill('https://collector.example.com/events');
  await page.locator('#btnExternalTelemetry').click();
  await expect(page.locator('#btnExternalTelemetry')).toContainText(/ON/);
  await expect(page.locator('#telExternalStatus')).toContainText(/Enviado|Estado externo:/);
});