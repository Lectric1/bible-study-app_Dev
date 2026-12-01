import { useState, useEffect, useMemo, useCallback } from 'react';
import { X, Lock, Unlock, Trash2 } from 'lucide-react';

// ─── Computed field helpers ───────────────────────────────────────────────

function computeDuration(node) {
    const t = node.time?.derived;
    if (t?.start != null && t?.end != null) {
        return t.end - t.start;
    }
    return null;
}

function computeGapToNext(node, doc) {
    const t = node.time?.derived;
    if (t?.start == null) return null;
    const end = t.end ?? t.start;
    const sorted = doc.nodes
    .filter((n) => n.time?.derived?.start != null)
    .sort((a, b) => a.time.derived.start - b.time.derived.start);
    const idx = sorted.findIndex((n) => n.id === node.id);
    if (idx === -1 || idx >= sorted.length - 1) return null;
    return sorted[idx + 1].time.derived.start - end;
}

function computeYearsSinceCovenant(node, doc) {
    const t = node.time?.derived;
    if (t?.start == null) return null;
    const covenants = doc.nodes
    .filter((n) => n.kind === 'covenant' && n.time?.derived?.start != null)
    .filter((n) => n.time.derived.start <= t.start)
    .sort((a, b) => b.time.derived.start - a.time.derived.start);
    if (!covenants.length) return null;
    return { years: t.start - covenants[0].time.derived.start, covenant: covenants[0] };
}

// ─── Path helper (local, same as store) ────────────────────────────────────

function getByPath(obj, path) {
    const keys = path.split('.');
    let cur = obj;
    for (const k of keys) {
        if (cur == null) return undefined;
        cur = cur[k];
    }
    return cur;
}

// ─── Batch field helpers ───────────────────────────────────────────────────

function getMajority(values) {
    const counts = new Map();
    for (const v of values) {
        const key = JSON.stringify(v);
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    let best = values[0];
    let bestCount = 0;
    for (const [key, count] of counts) {
        if (count > bestCount) {
            bestCount = count;
            best = values.find((v) => JSON.stringify(v) === key);
        }
    }
    return best;
}

function getMismatchCount(values) {
    const majority = getMajority(values);
    const majorityKey = JSON.stringify(majority);
    return values.filter((v) => JSON.stringify(v) !== majorityKey).length;
}

// ─── Small field components ───────────────────────────────────────────────

function Field({ label, children, className = '', badge = null }) {
    return (
        <label className={`flex flex-col gap-0.5 ${className}`}>
        <span className="text-micro uppercase tracking-wide text-muted flex items-center gap-1">
        {label}
        {badge}
        </span>
        {children}
        </label>
    );
}

function MismatchBadge({ count }) {
    if (!count) return null;
    return (
        <span className="text-amber-500 text-micro" title={`${count} item${count > 1 ? 's' : ''} differ from majority`}>
        ≠{count}
        </span>
    );
}

function TextInput({ value, onChange, placeholder = '', type = 'text', className = '', disabled = false }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(value ?? '');

    useEffect(() => {
        if (!editing) setDraft(value ?? '');
    }, [value, editing]);

        const commit = () => {
            setEditing(false);
            if (draft !== (value ?? '')) onChange(draft);
        };

            if (editing) {
                return (
                    <input
                    autoFocus
                    type={type}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onBlur={commit}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter') commit();
                        if (e.key === 'Escape') { setDraft(value ?? ''); setEditing(false); }
                    }}
                    className={`text-xs border border-rule rounded px-1.5 py-0.5 bg-ink/30 text-parchment placeholder:text-muted/50 focus:border-brass focus:outline-none ${className}`}
                    />
                );
            }

            return (
                <input
                type={type}
                value={draft}
                placeholder={placeholder}
                disabled={disabled}
                onFocus={() => !disabled && setEditing(true)}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') commit();
                    if (e.key === 'Escape') { setDraft(value ?? ''); setEditing(false); }
                }}
                className={`text-xs border border-rule rounded px-1.5 py-0.5 bg-ink/30 text-parchment placeholder:text-muted/50 focus:border-brass focus:outline-none ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
                />
            );
}

function NumberInput({ value, onChange, placeholder = '', step = 1, className = '', disabled = false }) {
    const [draft, setDraft] = useState(value != null ? String(value) : '');

    useEffect(() => {
        setDraft(value != null ? String(value) : '');
    }, [value]);

    const commit = () => {
        const num = draft === '' ? null : Number(draft);
        if (num !== value && (num === null || !isNaN(num))) onChange(num);
    };

        return (
            <input
            type="number"
            value={draft}
            placeholder={placeholder}
            step={step}
            disabled={disabled}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
                if (e.key === 'Enter') commit();
                if (e.key === 'Escape') setDraft(value != null ? String(value) : '');
            }}
            className={`text-xs border border-rule rounded px-1.5 py-0.5 bg-ink/30 text-parchment placeholder:text-muted/50 focus:border-brass focus:outline-none ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
            />
        );
}

function SelectInput({ value, onChange, options, className = '', disabled = false }) {
    return (
        <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        disabled={disabled}
        className={`text-xs border border-rule rounded px-1.5 py-0.5 bg-ink text-parchment appearance-none cursor-pointer focus:border-brass focus:outline-none ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
        >
        <option value="" disabled>—</option>
        {options.map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
        ))}
        </select>
    );
}

function TagInput({ value = [], onChange, disabled = false }) {
    const [draft, setDraft] = useState('');

    const addTag = () => {
        const t = draft.trim();
        if (t && !value.includes(t)) onChange([...value, t]);
        setDraft('');
    };

    const removeTag = (tag) => onChange(value.filter((v) => v !== tag));

    return (
        <div className="flex flex-wrap gap-1 items-center">
        {value.map((tag) => (
            <span key={tag} className="inline-flex items-center gap-0.5 bg-ink/40 rounded px-1.5 py-0.5 text-micro text-parchment/80">
            {tag}
            {!disabled && (
                <button onClick={() => removeTag(tag)} className="text-muted hover:text-red-400">×</button>
            )}
            </span>
        ))}
        {!disabled && (
            <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); }
                if (e.key === 'Backspace' && !draft && value.length) removeTag(value[value.length - 1]);
            }}
            onBlur={addTag}
            placeholder="+ tag"
            className="text-micro border border-rule rounded px-1 py-0.5 w-16 bg-ink/30 text-parchment placeholder:text-muted/50 focus:border-brass focus:outline-none"
            />
        )}
        </div>
    );
}

function StringArrayInput({ value = [], onChange, placeholder = 'Add entry…', disabled = false }) {
    const [draft, setDraft] = useState('');

    const add = () => {
        const s = draft.trim();
        if (s) onChange([...value, s]);
        setDraft('');
    };

    const remove = (idx) => onChange(value.filter((_, i) => i !== idx));

    return (
        <div className="flex flex-col gap-1">
        {value.map((s, i) => (
            <div key={i} className="flex items-center gap-1">
            <span className="text-xs flex-1 text-parchment/80">{s}</span>
            {!disabled && (
                <button onClick={() => remove(i)} className="text-muted hover:text-red-400 text-xs">×</button>
            )}
            </div>
        ))}
        {!disabled && (
            <div className="flex gap-1">
            <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
            onBlur={add}
            placeholder={placeholder}
            className="text-xs border border-rule rounded px-1.5 py-0.5 flex-1 bg-ink/30 text-parchment placeholder:text-muted/50 focus:border-brass focus:outline-none"
            />
            </div>
        )}
        </div>
    );
}

function ColorInput({ value, onChange, disabled = false }) {
    return (
        <div className="flex items-center gap-1.5">
        <input
        type="color"
        value={value || '#000000'}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="w-6 h-6 rounded border border-rule cursor-pointer"
        />
        <TextInput value={value} onChange={onChange} placeholder="#hex" className="w-20" disabled={disabled} />
        </div>
    );
}

// ─── Section wrapper ──────────────────────────────────────────────────────

function Section({ title, children, defaultOpen = true }) {
    const [open, setOpen] = useState(defaultOpen);
    return (
        <div className="border-b border-rule/50 pb-2 mb-2 last:border-0 last:mb-0">
        <button
        className="text-micro font-semibold uppercase tracking-wider text-muted hover:text-parchment w-full text-left"
        onClick={() => setOpen(!open)}
        >
        {open ? '▾' : '▸'} {title}
        </button>
        {open && <div className="mt-1.5 flex flex-col gap-2">{children}</div>}
        </div>
    );
}

// ─── Computed fields display ──────────────────────────────────────────────

function ComputedFields({ node, doc }) {
    const duration = computeDuration(node);
    const gap = computeGapToNext(node, doc);
    const covenant = computeYearsSinceCovenant(node, doc);

    const items = [];
    if (duration != null) items.push({ label: 'Duration', value: `${duration} yr` });
    if (gap != null) items.push({ label: 'Gap to next', value: `+${gap} yr` });
    if (covenant) items.push({ label: 'Since covenant', value: `${covenant.years} yr since ${covenant.covenant.label}` });

    if (!items.length) return null;

    return (
        <div className="flex gap-3 flex-wrap bg-brass/10 border border-brass/30 rounded px-2 py-1">
        {items.map((item) => (
            <span key={item.label} className="text-micro text-brass">
            <span className="text-brass/60">{item.label}:</span> {item.value}
            </span>
        ))}
        </div>
    );
}

// ─── Lock banner ──────────────────────────────────────────────────────────

function LockBanner({ locked, onToggle, count = 1 }) {
    if (!locked) return null;
    return (
        <div className="flex items-center gap-2 bg-brass/10 border border-brass/40 rounded px-2 py-1">
        <span className="text-micro text-brass">
        🔒 {count > 1 ? `${count} items locked` : 'Locked'} — unlock to edit
        </span>
        <button
        onClick={onToggle}
        className="text-micro text-brass underline hover:text-parchment"
        >
        Unlock
        </button>
        </div>
    );
}

// ─── Warning banner ─────────────────────────────────────────────────────────

function WarningBanner({ warnings }) {
    if (!warnings?.length) return null;
    const real = warnings.filter((w) => w.severity === 'warning');
    const info = warnings.filter((w) => w.severity === 'info');

    return (
        <div className="flex flex-col gap-1">
        {real.length > 0 && (
            <div className="bg-amber-500/10 border border-amber-500/40 rounded px-2 py-1.5">
            <span className="text-micro font-semibold text-amber-600 uppercase tracking-wide">
            ⚠ {real.length} warning{real.length > 1 ? 's' : ''}
            </span>
            <ul className="mt-1 flex flex-col gap-0.5">
            {real.map((w, i) => (
                <li key={i} className="text-micro text-amber-700/90 leading-snug">
                {w.message}
                </li>
            ))}
            </ul>
            </div>
        )}
        {info.length > 0 && (
            <div className="bg-ink/20 border border-rule rounded px-2 py-1">
            <span className="text-micro text-muted">
            ℹ {info[0].message}{info.length > 1 ? ` (+${info.length - 1} more)` : ''}
            </span>
            </div>
        )}
        </div>
    );
}

// ─── Batch field row ──────────────────────────────────────────────────────

function BatchField({ label, path, items, dispatch, nodeIds, edgeIds, type = 'text', options, disabled = false }) {
    const values = items.map((item) => getByPath(item, path));
    const majority = getMajority(values);
    const mismatch = getMismatchCount(values);

    const handleChange = (v) => {
        dispatch({ type: 'batch.update', nodeIds, edgeIds, path, value: v });
    };

    const badge = mismatch > 0 ? <MismatchBadge count={mismatch} /> : null;

    return (
        <Field label={label} badge={badge}>
        {type === 'select' ? (
            <SelectInput value={majority} onChange={handleChange} options={options} disabled={disabled} />
        ) : type === 'number' ? (
            <NumberInput value={majority} onChange={handleChange} disabled={disabled} />
        ) : type === 'tags' ? (
            <TagInput value={Array.isArray(majority) ? majority : []} onChange={handleChange} disabled={disabled} />
        ) : type === 'stringArray' ? (
            <StringArrayInput value={Array.isArray(majority) ? majority : []} onChange={handleChange} disabled={disabled} />
        ) : (
            <TextInput value={typeof majority === 'string' ? majority : (majority ?? '')} onChange={handleChange} disabled={disabled} />
        )}
        </Field>
    );
}

// ─── Node Inspector (single) ──────────────────────────────────────────────

function NodeInspector({ node, doc, dispatch, warnings = [] }) {
    const setField = useCallback((path, value) => {
        dispatch({ type: 'node.update', id: node.id, fields: path, value });
    }, [dispatch, node.id]);

    const isLocked = node.locked === true;

    const KINDS = ['event', 'span', 'person', 'place', 'covenant', 'book', 'political', 'theme', 'period'];
    const NODE_CONFIDENCE = ['scriptural', 'traditional', 'archaeological', 'inferred'];
    const TIME_CONFIDENCE = ['exact', 'approximate', 'disputed', 'undated'];
    const COVENANT_STATUS = ['active', 'fulfilled', 'superseded', 'awaiting'];
    const TRAJECTORY = ['rising', 'stable', 'declining', 'collapsed'];
    const CHRONOLOGIES = ['thiele', 'early', 'late', 'ussher', 'standard'];

    return (
        <div className="flex flex-col gap-2">
        <ComputedFields node={node} doc={doc} />
        <LockBanner locked={isLocked} onToggle={() => setField('locked', !isLocked)} />
        <WarningBanner warnings={warnings} />

        {/* Identity */}
        <Section title="Identity">
        <Field label="Label">
        <TextInput value={node.label} onChange={(v) => setField('label', v)} disabled={isLocked} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
        <Field label="Kind">
        <SelectInput value={node.kind} onChange={(v) => v && setField('kind', v)} options={KINDS} disabled={isLocked} />
        </Field>
        <Field label="Subtype">
        <TextInput value={node.subtype} onChange={(v) => setField('subtype', v || undefined)} placeholder="e.g. patriarch" disabled={isLocked} />
        </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
        <Field label="Confidence">
        <SelectInput value={node.confidence} onChange={(v) => setField('confidence', v)} options={NODE_CONFIDENCE} disabled={isLocked} />
        </Field>
        <Field label="Display Order">
        <NumberInput value={node.displayOrder} onChange={(v) => setField('displayOrder', v)} placeholder="auto" disabled={isLocked} />
        </Field>
        </div>
        </Section>

        {/* Time */}
        <Section title="Time">
        <div className="grid grid-cols-2 gap-2">
        <Field label="Start (yr)">
        <NumberInput value={node.time?.derived?.start} onChange={(v) => setField('time.derived.start', v)} placeholder="e.g. -1446" disabled={isLocked} />
        </Field>
        <Field label="End (yr)">
        <NumberInput value={node.time?.derived?.end} onChange={(v) => setField('time.derived.end', v)} placeholder="e.g. -1406" disabled={isLocked} />
        </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
        <Field label="Chronology">
        <SelectInput value={node.time?.derived?.chronology} onChange={(v) => setField('time.derived.chronology', v)} options={CHRONOLOGIES} disabled={isLocked} />
        </Field>
        <Field label="Confidence">
        <SelectInput value={node.time?.confidence} onChange={(v) => setField('time.confidence', v)} options={TIME_CONFIDENCE} disabled={isLocked} />
        </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
        <Field label="Stated Length">
        <NumberInput value={node.time?.statedLength} onChange={(v) => setField('time.statedLength', v)} placeholder="e.g. 430" disabled={isLocked} />
        </Field>
        <Field label="Stated Unit">
        <SelectInput
        value={node.time?.statedUnit}
        onChange={(v) => setField('time.statedUnit', v)}
        options={['years', 'months', 'days', 'generations']}
        disabled={isLocked}
        />
        </Field>
        </div>
        <Field label="Anchor">
        <TextInput value={node.time?.anchor} onChange={(v) => setField('time.anchor', v || undefined)} placeholder='e.g. "18th year of Josiah"' disabled={isLocked} />
        </Field>

        {node.time?.derivation?.steps?.length > 0 && (
            <div>
            <span className="text-micro uppercase tracking-wide text-muted">Derivation Steps</span>
            <ol className="mt-1 flex flex-col gap-0.5">
            {node.time.derivation.steps.map((step, i) => (
                <li key={i} className="text-xs text-parchment/70 flex gap-1">
                <span className="text-muted shrink-0">{i + 1}.</span>
                <span>{step}</span>
                </li>
            ))}
            </ol>
            </div>
        )}
        <Field label="Derivation Steps (add)">
        <StringArrayInput
        value={node.time?.derivation?.steps || []}
        onChange={(v) => setField('time.derivation.steps', v)}
        placeholder="Add derivation step…"
        disabled={isLocked}
        />
        </Field>
        <Field label="Derivation Sources">
        <StringArrayInput
        value={node.time?.derivation?.sources || []}
        onChange={(v) => setField('time.derivation.sources', v)}
        placeholder="e.g. 1 Kgs 6:1"
        disabled={isLocked}
        />
        </Field>

        {node.time?.alternatives?.length > 0 && (
            <div>
            <span className="text-micro uppercase tracking-wide text-muted">Alternatives</span>
            <div className="mt-1 flex flex-col gap-1">
            {node.time.alternatives.map((alt, i) => (
                <div key={i} className="flex items-center gap-2 text-xs">
                <NumberInput
                value={alt.year}
                onChange={(v) => {
                    const next = [...node.time.alternatives];
                    next[i] = { ...next[i], year: v };
                    setField('time.alternatives', next);
                }}
                className="w-16"
                disabled={isLocked}
                />
                <SelectInput
                value={alt.chronology}
                onChange={(v) => {
                    const next = [...node.time.alternatives];
                    next[i] = { ...next[i], chronology: v };
                    setField('time.alternatives', next);
                }}
                options={CHRONOLOGIES}
                className="w-20"
                disabled={isLocked}
                />
                <TextInput
                value={alt.note}
                onChange={(v) => {
                    const next = [...node.time.alternatives];
                    next[i] = { ...next[i], note: v };
                    setField('time.alternatives', next);
                }}
                placeholder="note"
                className="flex-1"
                disabled={isLocked}
                />
                {!isLocked && (
                    <button
                    onClick={() => setField('time.alternatives', node.time.alternatives.filter((_, j) => j !== i))}
                    className="text-muted hover:text-red-400"
                    >×</button>
                )}
                </div>
            ))}
            </div>
            </div>
        )}
        </Section>

        {/* Kind-specific */}
        {node.kind === 'person' && (
            <Section title="Person">
            <Field label="Roles">
            <TagInput value={node.roles || []} onChange={(v) => setField('roles', v)} disabled={isLocked} />
            </Field>
            <Field label="Group">
            <TextInput value={node.group} onChange={(v) => setField('group', v || undefined)} placeholder="e.g. tribe of Judah" disabled={isLocked} />
            </Field>
            </Section>
        )}

        {node.kind === 'place' && (
            <Section title="Place">
            <Field label="Modern Name">
            <TextInput value={node.modernName} onChange={(v) => setField('modernName', v || undefined)} disabled={isLocked} />
            </Field>
            <div className="grid grid-cols-2 gap-2">
            <Field label="Lat">
            <NumberInput value={node.coords?.[0]} onChange={(v) => setField('coords', v != null ? [v, node.coords?.[1] ?? null] : null)} step={0.01} disabled={isLocked} />
            </Field>
            <Field label="Lng">
            <NumberInput value={node.coords?.[1]} onChange={(v) => setField('coords', v != null ? [node.coords?.[0] ?? null, v] : null)} step={0.01} disabled={isLocked} />
            </Field>
            </div>
            <Field label="Site Candidates">
            <StringArrayInput value={node.siteCandidates || []} onChange={(v) => setField('siteCandidates', v)} placeholder="Alternate hypothesis…" disabled={isLocked} />
            </Field>
            </Section>
        )}

        {node.kind === 'covenant' && (
            <Section title="Covenant">
            <Field label="Status">
            <SelectInput value={node.status} onChange={(v) => setField('status', v)} options={COVENANT_STATUS} disabled={isLocked} />
            </Field>
            <Field label="Promise">
            <TextInput value={node.terms?.promise} onChange={(v) => setField('terms.promise', v || undefined)} disabled={isLocked} />
            </Field>
            <Field label="Condition">
            <TextInput value={node.terms?.condition} onChange={(v) => setField('terms.condition', v || undefined)} disabled={isLocked} />
            </Field>
            <Field label="Sign">
            <TextInput value={node.terms?.sign} onChange={(v) => setField('terms.sign', v || undefined)} disabled={isLocked} />
            </Field>
            </Section>
        )}

        {node.kind === 'book' && (
            <Section title="Book">
            <div className="grid grid-cols-2 gap-2">
            <Field label="Author">
            <TextInput value={node.author?.name} onChange={(v) => setField('author.name', v || undefined)} disabled={isLocked} />
            </Field>
            <Field label="Author Disputed?">
            <select
            value={node.author?.disputed ? 'yes' : 'no'}
            onChange={(e) => setField('author.disputed', e.target.value === 'yes')}
            disabled={isLocked}
            className="text-xs border border-rule rounded px-1.5 py-0.5 bg-ink text-parchment appearance-none cursor-pointer focus:border-brass focus:outline-none"
            >
            <option value="no">No</option>
            <option value="yes">Yes</option>
            </select>
            </Field>
            </div>
            <Field label="Genre">
            <TextInput value={node.genre} onChange={(v) => setField('genre', v || undefined)} placeholder="e.g. narrative, prophecy" disabled={isLocked} />
            </Field>
            <Field label="Events Described">
            <TextInput value={node.eventsDescribed} onChange={(v) => setField('eventsDescribed', v || undefined)} placeholder="e.g. -1446 to -1406" disabled={isLocked} />
            </Field>
            </Section>
        )}

        {node.kind === 'political' && (
            <Section title="Political">
            <Field label="Trajectory">
            <SelectInput value={node.trajectory} onChange={(v) => setField('trajectory', v)} options={TRAJECTORY} disabled={isLocked} />
            </Field>
            <Field label="Group">
            <TextInput value={node.group} onChange={(v) => setField('group', v || undefined)} placeholder="e.g. israel, judah, world" disabled={isLocked} />
            </Field>
            </Section>
        )}

        {/* Tags */}
        <Section title="Tags">
        <TagInput value={node.tags || []} onChange={(v) => setField('tags', v)} disabled={isLocked} />
        </Section>

        {/* Source */}
        <Section title="Source">
        <StringArrayInput
        value={node.source || []}
        onChange={(v) => setField('source', v)}
        placeholder="e.g. Ex 12:41"
        disabled={isLocked}
        />
        </Section>

        {/* Image & Ref */}
        <Section title="Image & Reference" defaultOpen={false}>
        <Field label="Image URL">
        <TextInput value={node.image} onChange={(v) => setField('image', v || undefined)} placeholder="https://…" disabled={isLocked} />
        </Field>
        <Field label="Cross-timeline Ref">
        <TextInput value={node.ref} onChange={(v) => setField('ref', v || undefined)} placeholder="e.g. nt-timeline:evt-cross" disabled={isLocked} />
        </Field>
        </Section>

        {/* Note */}
        <Section title="Note">
        <textarea
        value={node.note || ''}
        onChange={(e) => setField('note', e.target.value || undefined)}
        rows={2}
        placeholder="Free-text annotation…"
        disabled={isLocked}
        className="text-xs border border-rule rounded px-1.5 py-1 bg-ink/30 text-parchment placeholder:text-muted/50 focus:border-brass focus:outline-none resize-y w-full"
        />
        </Section>
        </div>
    );
}

// ─── Edge Inspector (single) ──────────────────────────────────────────────

const EDGE_KINDS = [
    'causes', 'precedes', 'concurrent', 'contains', 'synchronizes',
'responds', 'prophesies', 'fulfills', 'types', 'escalates', 'contrasts', 'covenants',
'father_of', 'teacher_of', 'succeeds', 'rival_of', 'allied_with',
'vassal_of', 'located_in', 'governs',
'part_of', 'echoes', 'references',
];

const EDGE_CONFIDENCE = ['certain', 'probable', 'traditional', 'speculative'];

const EDGE_KIND_GROUPS = {
    temporal: ['causes', 'precedes', 'concurrent', 'contains', 'synchronizes'],
    narrative: ['responds', 'prophesies', 'fulfills', 'types', 'escalates', 'contrasts', 'covenants'],
    relational: ['father_of', 'teacher_of', 'succeeds', 'rival_of', 'allied_with', 'vassal_of', 'located_in', 'governs'],
    structural: ['part_of', 'echoes', 'references'],
};

function EdgeKindSelect({ value, onChange, disabled = false }) {
    return (
        <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        disabled={disabled}
        className={`text-xs border border-rule rounded px-1.5 py-0.5 bg-ink text-parchment appearance-none cursor-pointer focus:border-brass focus:outline-none ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
        <option value="" disabled>—</option>
        {Object.entries(EDGE_KIND_GROUPS).map(([group, kinds]) => (
            <optgroup key={group} label={group}>
            {kinds.map((k) => (
                <option key={k} value={k}>{k}</option>
            ))}
            </optgroup>
        ))}
        </select>
    );
}

function EdgeInspector({ edge, doc, dispatch, warnings = [] }) {
    const setField = useCallback((path, value) => {
        dispatch({ type: 'edge.update', id: edge.id, fields: path, value });
    }, [dispatch, edge.id]);

    const isLocked = edge.locked === true;

    const fromNode = doc?.nodes?.find((n) => n.id === edge.from);
    const toNode = doc?.nodes?.find((n) => n.id === edge.to);

    return (
        <div className="flex flex-col gap-2">
        <LockBanner locked={isLocked} onToggle={() => setField('locked', !isLocked)} />
        <WarningBanner warnings={warnings} />

        <Section title="Connection">
        <div className="flex items-center gap-2 text-xs text-parchment/70">
        <span className="bg-ink/40 rounded px-1.5 py-0.5">{fromNode?.label || edge.from}</span>
        <span className="text-muted">→</span>
        <span className="bg-ink/40 rounded px-1.5 py-0.5">{toNode?.label || edge.to}</span>
        </div>
        </Section>

        <Section title="Identity">
        <div className="grid grid-cols-2 gap-2">
        <Field label="Kind">
        <EdgeKindSelect value={edge.kind} onChange={(v) => v && setField('kind', v)} disabled={isLocked} />
        </Field>
        <Field label="Confidence">
        <SelectInput value={edge.confidence} onChange={(v) => setField('confidence', v)} options={EDGE_CONFIDENCE} disabled={isLocked} />
        </Field>
        </div>
        <Field label="Subtype">
        <TextInput value={edge.subtype} onChange={(v) => setField('subtype', v || undefined)} placeholder="e.g. miracle, judgment" disabled={isLocked} />
        </Field>
        </Section>

        <Section title="Claim" defaultOpen={!!edge.claim}>
        <textarea
        value={edge.claim || ''}
        onChange={(e) => setField('claim', e.target.value || undefined)}
        rows={2}
        placeholder='Interpretive claim (e.g. "Deliverance from Egypt prefigures deliverance from sin")'
    disabled={isLocked}
    className="text-xs border border-rule rounded px-1.5 py-1 bg-ink/30 text-parchment placeholder:text-muted/50 focus:border-brass focus:outline-none resize-y w-full"
    />
    </Section>

    <Section title="Color">
    <ColorInput value={edge.color} onChange={(v) => setField('color', v || undefined)} disabled={isLocked} />
    <p className="text-micro text-muted">Leave empty to use kind-based default.</p>
    </Section>

    <Section title="Source">
    <StringArrayInput
    value={edge.source || []}
    onChange={(v) => setField('source', v)}
    placeholder="e.g. 2 Chr 3:1"
    disabled={isLocked}
    />
    </Section>

    <Section title="Note">
    <textarea
    value={edge.note || ''}
    onChange={(e) => setField('note', e.target.value || undefined)}
    rows={2}
    placeholder="Free-text annotation…"
    disabled={isLocked}
    className="text-xs border border-rule rounded px-1.5 py-1 bg-ink/30 text-parchment placeholder:text-muted/50 focus:border-brass focus:outline-none resize-y w-full"
    />
    </Section>
    </div>
    );
}

// ─── Batch Inspector ──────────────────────────────────────────────────────

function BatchInspector({ nodes, edges, doc, dispatch, warnings = [], onToggleLock, onDelete }) {
    const nodeIds = nodes.map((n) => n.id);
    const edgeIds = edges.map((e) => e.id);
    const anyLocked = nodes.some((n) => n.locked) || edges.some((e) => e.locked);
    const lockedCount = nodes.filter((n) => n.locked).length + edges.filter((e) => e.locked).length;
    const allLocked = nodes.every((n) => n.locked) && nodes.length > 0;

    const KINDS = ['event', 'span', 'person', 'place', 'covenant', 'book', 'political', 'theme', 'period'];
    const NODE_CONFIDENCE = ['scriptural', 'traditional', 'archaeological', 'inferred'];
    const TIME_CONFIDENCE = ['exact', 'approximate', 'disputed', 'undated'];
    const CHRONOLOGIES = ['thiele', 'early', 'late', 'ussher', 'standard'];

    return (
        <div className="flex flex-col gap-2">
        {/* Batch header */}
        <div className="flex items-center justify-between">
        <span className="text-xs text-parchment/80">
        {nodes.length} node{nodes.length > 1 ? 's' : ''}
        {edges.length ? ` + ${edges.length} edge${edges.length > 1 ? 's' : ''}` : ''} selected
        </span>
        <div className="flex items-center gap-1">
        <button
        onClick={() => onToggleLock(!allLocked)}
        className="p-1 rounded text-muted hover:text-parchment hover:bg-ink/30"
        title={allLocked ? 'Unlock all (Ctrl+L)' : 'Lock all (Ctrl+L)'}
        >
        {allLocked ? <Unlock size={14} /> : <Lock size={14} />}
        </button>
        <button
        onClick={onDelete}
        className="p-1 rounded text-muted hover:text-red-400 hover:bg-ink/30"
        title="Delete (Delete)"
        >
        <Trash2 size={14} />
        </button>
        </div>
        </div>

        <LockBanner locked={anyLocked} onToggle={() => onToggleLock(false)} count={lockedCount} />
        <WarningBanner warnings={warnings} />

        {/* Node batch fields */}
        {nodes.length > 0 && (
            <>
            <Section title={`Nodes (${nodes.length})`}>
            <BatchField label="Label" path="label" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} disabled={anyLocked} />
            <BatchField label="Kind" path="kind" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} type="select" options={KINDS} disabled={anyLocked} />
            <BatchField label="Subtype" path="subtype" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} disabled={anyLocked} />
            <BatchField label="Confidence" path="confidence" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} type="select" options={NODE_CONFIDENCE} disabled={anyLocked} />
            <BatchField label="Display Order" path="displayOrder" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} type="number" disabled={anyLocked} />
            </Section>

            <Section title="Time" defaultOpen={false}>
            <BatchField label="Start (yr)" path="time.derived.start" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} type="number" disabled={anyLocked} />
            <BatchField label="End (yr)" path="time.derived.end" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} type="number" disabled={anyLocked} />
            <BatchField label="Chronology" path="time.derived.chronology" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} type="select" options={CHRONOLOGIES} disabled={anyLocked} />
            <BatchField label="Time Confidence" path="time.confidence" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} type="select" options={TIME_CONFIDENCE} disabled={anyLocked} />
            </Section>

            <Section title="Tags & Source" defaultOpen={false}>
            <BatchField label="Tags" path="tags" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} type="tags" disabled={anyLocked} />
            <BatchField label="Source" path="source" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} type="stringArray" disabled={anyLocked} />
            <BatchField label="Group" path="group" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} disabled={anyLocked} />
            <BatchField label="Note" path="note" items={nodes} dispatch={dispatch} nodeIds={nodeIds} edgeIds={[]} disabled={anyLocked} />
            </Section>
            </>
        )}

        {/* Edge batch fields */}
        {edges.length > 0 && (
            <Section title={`Edges (${edges.length})`}>
            <BatchField label="Kind" path="kind" items={edges} dispatch={dispatch} nodeIds={[]} edgeIds={edgeIds} type="select" options={EDGE_KINDS} disabled={anyLocked} />
            <BatchField label="Confidence" path="confidence" items={edges} dispatch={dispatch} nodeIds={[]} edgeIds={edgeIds} type="select" options={EDGE_CONFIDENCE} disabled={anyLocked} />
            <BatchField label="Subtype" path="subtype" items={edges} dispatch={dispatch} nodeIds={[]} edgeIds={edgeIds} disabled={anyLocked} />
            <BatchField label="Note" path="note" items={edges} dispatch={dispatch} nodeIds={[]} edgeIds={edgeIds} disabled={anyLocked} />
            </Section>
        )}
        </div>
    );
}

// ─── Main export ──────────────────────────────────────────────────────────

export default function InspectorPanel({ nodes = [], edges = [], doc, dispatch, onClose, warnings = [], onToggleLock, onDelete }) {
    const isBatch = nodes.length > 1 || (nodes.length > 0 && edges.length > 0);
    const singleNode = nodes.length === 1 && edges.length === 0 ? nodes[0] : null;
    const singleEdge = edges.length === 1 && nodes.length === 0 ? edges[0] : null;

    // Compute relevant warnings
    const relevantWarnings = useMemo(() => {
        if (!warnings.length) return [];
        const nodeSet = new Set(nodes.map((n) => n.id));
        const edgeSet = new Set(edges.map((e) => e.id));
        return warnings.filter((w) => {
            if (w.nodeId && nodeSet.has(w.nodeId)) return true;
            if (w.edgeId && edgeSet.has(w.edgeId)) return true;
            // Edge warning that connects to a selected node
            if (w.edgeId && doc?.edges) {
                const edge = doc.edges.find((e) => e.id === w.edgeId);
                if (edge && (nodeSet.has(edge.from) || nodeSet.has(edge.to))) return true;
            }
            return false;
        });
    }, [warnings, nodes, edges, doc]);

    return (
        <div className="flex h-full flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-rule px-4 py-1.5 shrink-0">
        <span className="text-xs font-medium text-parchment/80">
        {isBatch
            ? `${nodes.length + edges.length} items selected`
            : singleNode
            ? `📌 ${singleNode.label}`
            : singleEdge
            ? `→ ${singleEdge.kind} (${singleEdge.from} → ${singleEdge.to})`
            : ''}
            </span>
            <button
            className="text-muted hover:text-parchment"
            onClick={onClose}
            aria-label="Close inspector"
            >
            <X size={12} />
            </button>
            </div>
            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 py-2">
            {isBatch ? (
                <BatchInspector
                nodes={nodes}
                edges={edges}
                doc={doc}
                dispatch={dispatch}
                warnings={relevantWarnings}
                onToggleLock={onToggleLock}
                onDelete={onDelete}
                />
            ) : singleNode ? (
                <NodeInspector
                node={singleNode}
                doc={doc}
                dispatch={dispatch}
                warnings={relevantWarnings}
                />
            ) : singleEdge ? (
                <EdgeInspector
                edge={singleEdge}
                doc={doc}
                dispatch={dispatch}
                warnings={relevantWarnings}
                />
            ) : null}
            </div>
            </div>
    );
}
