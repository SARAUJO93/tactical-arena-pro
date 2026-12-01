import { describe, expect, it } from 'vitest';
import type { PersistenceEnvelope } from './PersistenceStore';

describe('PersistenceEnvelope', () => {
  it('usa una envoltura versionada con fecha y payload', () => {
    const envelope: PersistenceEnvelope = {
      version: 1,
      savedAt: 1000,
      payload: '{"schemaVersion":5}',
    };

    expect(envelope.version).toBe(1);
    expect(envelope.savedAt).toBe(1000);
    expect(JSON.parse(envelope.payload).schemaVersion).toBe(5);
  });
});
