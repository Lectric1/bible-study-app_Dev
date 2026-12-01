import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import {
  readTimeline,
  listTimelinesForUser,
  saveTimeline,
  createTimeline,
  deleteTimeline,
  getPreferences,
  setPreference,
} from '../services/timelineStorage.js';

export const timelinesRouter = Router();

timelinesRouter.use((req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
    next();
});

// ─── POST /api/timelines — create new empty timeline ───────────────────────

timelinesRouter.post('/', async (req, res, next) => {
  try {
    const { title, yearRange, defaultChronology } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Title is required' });
    }
    const result = await createTimeline(req.user.id, {
      title: title.trim(),
                                        yearStart: yearRange?.[0] ?? -5000,
                                        yearEnd: yearRange?.[1] ?? 100,
                                        defaultChronology: defaultChronology || 'thiele',
    });
    res.json({ id: result.id });
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/timelines/:id — delete (owner only) ───────────────────────

timelinesRouter.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const timeline = await prisma.timeline.findUnique({ where: { id }, select: { userId: true } });
    if (!timeline) return res.status(404).json({ error: 'Timeline not found' });
    if (timeline.userId !== req.user.id) {
      return res.status(403).json({ error: 'Only the owner can delete this timeline' });
    }
    await deleteTimeline(id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/timelines/preferences ────────────────────────────────────────

timelinesRouter.get('/preferences', async (req, res, next) => {
  try {
    const prefs = await getPreferences(req.user.id);
    res.json(prefs);
  } catch (err) {
    next(err);
  }
});

// ─── PUT /api/timelines/preferences/:key ───────────────────────────────────

timelinesRouter.put('/preferences/:key', async (req, res, next) => {
  try {
    const { key } = req.params;
    const { value } = req.body;
    if (value === undefined) {
      return res.status(400).json({ error: 'Expected { value }' });
    }
    await setPreference(req.user.id, key, value);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// GET /api/timelines — list user's timelines (owned + shared)
timelinesRouter.get('/', async (req, res, next) => {
  try {
    const timelines = await listTimelinesForUser(req.user.id);
    res.json(timelines);
  } catch (err) {
    next(err);
  }
});

// GET /api/timelines/:id — full TimelineDoc (owner or shared)
timelinesRouter.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const [timeline, share] = await Promise.all([
      prisma.timeline.findUnique({ where: { id }, select: { userId: true } }),
                                                prisma.timelineShare.findUnique({
                                                  where: { timelineId_userId: { timelineId: id, userId: req.user.id } },
                                                }),
    ]);
    if (!timeline) return res.status(404).json({ error: 'Timeline not found' });
    if (timeline.userId !== req.user.id && !share) {
      return res.status(403).json({ error: 'No access to this timeline' });
    }
    const doc = await readTimeline(id);
    if (!doc) return res.status(404).json({ error: 'Timeline not found' });
    res.json(doc);
  } catch (err) {
    next(err);
  }
});
// PUT /api/timelines/:id — manual save (bumps version)
timelinesRouter.put('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;

    const [timeline, share] = await Promise.all([
      prisma.timeline.findUnique({ where: { id }, select: { userId: true } }),
                                                prisma.timelineShare.findUnique({
                                                  where: { timelineId_userId: { timelineId: id, userId: req.user.id } },
                                                }),
    ]);

    if (!timeline) return res.status(404).json({ error: 'Timeline not found' });
    if (timeline.userId !== req.user.id && !share) {
      return res.status(403).json({ error: 'No access to this timeline' });
    }

    const doc = req.body;
    await saveTimeline(id, doc, { bumpVersion: true });
    const updated = await prisma.timeline.findUnique({ where: { id }, select: { version: true } });
    res.json({ ok: true, version: updated.version });
  } catch (err) {
    next(err);
  }
});

// PUT /api/timelines/:id/autosave — autosave (does NOT bump version)
timelinesRouter.put('/:id/autosave', async (req, res, next) => {
  try {
    const { id } = req.params;

    const [timeline, share] = await Promise.all([
      prisma.timeline.findUnique({ where: { id }, select: { userId: true } }),
                                                prisma.timelineShare.findUnique({
                                                  where: { timelineId_userId: { timelineId: id, userId: req.user.id } },
                                                }),
    ]);

    if (!timeline) return res.status(404).json({ error: 'Timeline not found' });
    if (timeline.userId !== req.user.id && !share) {
      return res.status(403).json({ error: 'No access to this timeline' });
    }

    const doc = req.body;
    await saveTimeline(id, doc, { bumpVersion: false });
    const updated = await prisma.timeline.findUnique({ where: { id }, select: { version: true } });
    res.json({ ok: true, version: updated.version });
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/timelines/import ─────────────────────────────────────────────

timelinesRouter.post('/import', async (req, res, next) => {
  try {
    const { doc } = req.body;
    if (!doc || !doc.meta || !Array.isArray(doc.nodes) || !Array.isArray(doc.edges)) {
      return res.status(400).json({ error: 'Expected { doc: { meta, nodes, edges } }' });
    }

    const userId = req.user.id;

    const result = await prisma.timeline.create({
      data: {
        userId,
        title: doc.meta.title || 'Untitled',
        author: doc.meta.author || null,
        schemaVersion: doc.meta.schemaVersion || 1,
        version: doc.meta.version || 1,
        defaultChronology: doc.meta.defaultChronology || 'thiele',
          yearStart: doc.meta.yearRange?.[0] ?? -5000,
          yearEnd: doc.meta.yearRange?.[1] ?? 100,
          blackAndWhite: doc.display?.blackAndWhite || false,
          nodes: {
            create: doc.nodes.map((n) => ({
              id: n.id,
              kind: n.kind,
              label: n.label,
              subtype: n.subtype || null,
              time: n.time || null,
              displayOrder: n.displayOrder ?? null,
              roles: n.roles || null,
              group: n.group || null,
              tags: n.tags || null,
              terms: n.terms || null,
              status: n.status || null,
              author: n.author || null,
              genre: n.genre || null,
              eventsDescribed: n.eventsDescribed || null,
              trajectory: n.trajectory || null,
              modernName: n.modernName || null,
              coords: n.coords || null,
              siteCandidates: n.siteCandidates || null,
              image: n.image || null,
              ref: n.ref || null,
              source: n.source || null,
              confidence: n.confidence || null,
              locked: n.locked || false,
              note: n.note || null,
            })),
          },
          edges: {
            create: doc.edges.map((e) => ({
              id: e.id,
              fromId: e.from,
              toId: e.to,
              kind: e.kind,
              subtype: e.subtype || null,
              confidence: e.confidence,
              source: e.source || null,
              note: e.note || null,
              claim: e.claim || null,
              color: e.color || null,
              locked: e.locked || false,
            })),
          },
          tracks: {
            create: (doc.display?.tracks || []).map((t) => ({
              id: t.id,
              label: t.label,
              color: t.color,
              filter: t.filter,
            })),
          },
      },
      select: { id: true },
    });

    res.json({ id: result.id });
  } catch (err) {
    next(err);
  }
});


