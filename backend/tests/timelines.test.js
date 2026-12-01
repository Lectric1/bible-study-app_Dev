import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { getApp, createAuthAgent, bootstrapTestAdmin, createTestUser, loginAs } from './helpers.js';
import { prisma } from '../src/db/prisma.js';

let agent;
let adminAgent;
let app;
let userId;
let timelineId;
let testUsername;

beforeEach(async () => {
    app = await getApp();
    adminAgent = createAuthAgent(app);
    await bootstrapTestAdmin(adminAgent);

    testUsername = `tl-user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const user = await createTestUser(adminAgent, { username: testUsername });
    userId = user.id;

    agent = createAuthAgent(app);
    await loginAs(agent, testUsername, 'userpass123');
});

afterAll(async () => {
    // No cleanup needed — cleanDb handles it
});

describe('POST /timelines', () => {
    it('creates a timeline and returns id', async () => {
        const res = await agent.post('/api/timelines').send({
            title: 'Test Timeline',
            yearRange: [-1000, 100],
            defaultChronology: 'early',
        });
        expect(res.status).toBe(200);
        expect(res.body.id).toBeTruthy();
        timelineId = res.body.id;

        const stored = await prisma.timeline.findUnique({ where: { id: timelineId } });
        expect(stored.title).toBe('Test Timeline');
        expect(stored.yearStart).toBe(-1000);
        expect(stored.yearEnd).toBe(100);
        expect(stored.defaultChronology).toBe('early');
    });

    it('rejects empty title', async () => {
        const res = await agent.post('/api/timelines').send({ title: '' });
        expect(res.status).toBe(400);
    });
});

describe('GET /timelines', () => {
    it('includes _count', async () => {
        // Create a timeline first (fresh user per test)
        const createRes = await agent.post('/api/timelines').send({ title: 'Count Test' });
        const id = createRes.body.id;

        const res = await agent.get('/api/timelines');
        expect(res.status).toBe(200);
        const t = res.body.find((x) => x.id === id);
        expect(t).toBeTruthy();
        expect(t._count).toEqual({ nodes: 0, edges: 0 });
    });
});

describe('DELETE /timelines/:id', () => {
    it('deletes owned timeline', async () => {
        const createRes = await agent.post('/api/timelines').send({ title: 'To Delete' });
        const id = createRes.body.id;

        const res = await agent.delete(`/api/timelines/${id}`);
        expect(res.status).toBe(200);
        expect(res.body.ok).toBe(true);
        const stored = await prisma.timeline.findUnique({ where: { id } });
        expect(stored).toBeNull();
    });

    it('403 for non-owner', async () => {
        const createRes = await agent.post('/api/timelines').send({ title: 'Protected' });
        const id = createRes.body.id;

        // Create a second user
        const otherUsername = `tl-other-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const other = await createTestUser(adminAgent, { username: otherUsername });
        const otherAgent = createAuthAgent(app);
        await loginAs(otherAgent, otherUsername, 'userpass123');

        const res = await otherAgent.delete(`/api/timelines/${id}`);
        expect(res.status).toBe(403);
    });
});

describe('GET /timelines/preferences', () => {
    it('returns object for user', async () => {
        const res = await agent.get('/api/timelines/preferences');
        expect(res.status).toBe(200);
        expect(res.body).toBeDefined();
    });
});

describe('PUT /timelines/preferences/:key', () => {
    it('upserts a preference', async () => {
        const res = await agent.put('/api/timelines/preferences/recentTimelines').send({
            value: ['abc', 'def'],
        });
        expect(res.status).toBe(200);
        expect(res.body.ok).toBe(true);

        const stored = await prisma.timelineUserPreference.findUnique({
            where: { userId_key: { userId, key: 'recentTimelines' } },
        });
        expect(stored.valueJson).toEqual(['abc', 'def']);
    });

    it('rejects missing value', async () => {
        const res = await agent.put('/api/timelines/preferences/foo').send({});
        expect(res.status).toBe(400);
    });
});
