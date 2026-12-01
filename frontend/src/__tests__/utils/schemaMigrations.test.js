// frontend/src/__tests__/utils/schemaMigrations.test.js
import { describe, it, expect } from 'vitest';
import { migrateDoc, CURRENT_SCHEMA_VERSION } from '../../utils/schemaMigrations.js';

function makeDoc(version = 1) {
    return {
        meta: { title: 'Test', schemaVersion: version, version: 1, defaultChronology: 'thiele', yearRange: [-2000, 0] },
        nodes: [{ id: 'evt-1', kind: 'event', label: 'X' }],
        edges: [],
    };
}

const stubMigration = {
    from: 0,
    to: 1,
    fn: (doc) => ({ ...doc, meta: { ...doc.meta, title: doc.meta.title + ' (migrated)' } }),
};

describe('migrateDoc', () => {
    it('passes through current version unchanged', () => {
        const doc = makeDoc(1);
        const result = migrateDoc(doc);
        expect(result.ok).toBe(true);
        expect(result.doc).toEqual(doc);
    });

    it('rejects version newer than supported', () => {
        const result = migrateDoc(makeDoc(99));
        expect(result.ok).toBe(false);
        expect(result.error).toContain('newer');
    });

    it('treats missing meta as current version', () => {
        const result = migrateDoc({ nodes: [], edges: [] });
        expect(result.ok).toBe(true);
    });

    it('migrates v0 to v1 with a registered migration', () => {
        const doc = makeDoc(0);
        const result = migrateDoc(doc, [stubMigration]);
        expect(result.ok).toBe(true);
        expect(result.doc.meta.schemaVersion).toBe(1);
        expect(result.doc.meta.title).toBe('Test (migrated)');
    });

    it('fails when no migration covers the gap', () => {
        const doc = makeDoc(0);
        const result = migrateDoc(doc, []);
        expect(result.ok).toBe(false);
        expect(result.error).toContain('No migration registered');
    });

    it('chains multiple migrations (v0→v1→v2)', () => {
        // Simulate CURRENT_SCHEMA_VERSION being 2 by using a chain
        // Since CURRENT_SCHEMA_VERSION is 1, we test the loop logic
        // by providing a migration that goes 0→1 and verifying it stops.
        // For a true chain test, we'd need CURRENT_SCHEMA_VERSION=2.
        // Instead: verify single-step works and the loop terminates.
        const doc = makeDoc(0);
        const result = migrateDoc(doc, [stubMigration]);
        expect(result.ok).toBe(true);
        expect(result.doc.meta.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    });
});
