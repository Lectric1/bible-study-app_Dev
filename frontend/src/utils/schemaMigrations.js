// frontend/src/utils/schemaMigrations.js

export const CURRENT_SCHEMA_VERSION = 1;

const defaultMigrations = [
    // { from: 1, to: 2, fn: (doc) => { ... return doc; } },
];

export function migrateDoc(doc, migrations = defaultMigrations) {
    let version = doc.meta?.schemaVersion ?? 1;

    if (version > CURRENT_SCHEMA_VERSION) {
        return { ok: false, error: `Schema version ${version} is newer than supported (${CURRENT_SCHEMA_VERSION})` };
    }

    let current = doc;
    while (version < CURRENT_SCHEMA_VERSION) {
        const m = migrations.find((m) => m.from === version);
        if (!m) {
            return { ok: false, error: `No migration registered from v${version} to v${version + 1}` };
        }
        current = m.fn(current);
        version = m.to;
    }

    current.meta = { ...current.meta, schemaVersion: CURRENT_SCHEMA_VERSION };
    return { ok: true, doc: current };
}
