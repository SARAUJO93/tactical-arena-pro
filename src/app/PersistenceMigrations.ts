export const FIRST_SUPPORTED_PERSISTENCE_VERSION = 1;

export function migratePersistencePayload(
  raw: unknown,
  currentVersion: number
): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const payload = raw as Record<string, unknown>;
  const sourceVersion = typeof payload.schemaVersion === 'number'
    ? Math.max(FIRST_SUPPORTED_PERSISTENCE_VERSION, Math.floor(payload.schemaVersion))
    : FIRST_SUPPORTED_PERSISTENCE_VERSION;

  if (sourceVersion > currentVersion) return null;

  let migrated = { ...payload };
  for (let version = sourceVersion; version < currentVersion; version++) {
    if (version === 1) {
      migrated = {
        ...migrated,
        roster: Array.isArray(migrated.roster) ? migrated.roster : [],
      };
    }
    if (version === 2) {
      migrated = {
        ...migrated,
        playerRecords: migrated.playerRecords ?? {},
        teamRecords: migrated.teamRecords ?? {},
      };
    }
    if (version === 3) {
      migrated = {
        ...migrated,
        roundLogs: migrated.roundLogs ?? [],
        currentSeason: migrated.currentSeason ?? null,
      };
    }
    if (version === 4) {
      migrated = {
        ...migrated,
        globalRecords: migrated.globalRecords ?? null,
        biomeRotationRemaining: migrated.biomeRotationRemaining ?? [],
      };
    }
  }
  migrated.schemaVersion = currentVersion;
  return migrated;
}
