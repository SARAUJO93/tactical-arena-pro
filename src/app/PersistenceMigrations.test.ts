import { describe, expect, it } from 'vitest';
import { migratePersistencePayload } from './PersistenceMigrations';

describe('PersistenceMigrations', () => {
  it('migra payload antiguo y marca la versión actual', () => {
    const migrated = migratePersistencePayload({ personalTapThreshold: 25 }, 5);

    expect(migrated?.schemaVersion).toBe(5);
    expect(migrated?.roster).toEqual([]);
    expect(migrated?.playerRecords).toEqual({});
    expect(migrated?.roundLogs).toEqual([]);
  });

  it('rechaza una versión futura', () => {
    expect(migratePersistencePayload({ schemaVersion: 6 }, 5)).toBeNull();
  });
});
