import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import { describe, expect, it } from 'vitest';
import app from '../worker/index';
import * as schema from '../worker/db/schema';
import { normalizeName } from '../worker/patients/normalize';
import { at, request } from './helpers/request';
import { signInAsDentist } from './helpers/dentist';

type Session = Awaited<ReturnType<typeof signInAsDentist>>;
type Visit = { at: string; status?: 'scheduled' | 'completed' | 'cancelled' | 'no_show' };

const db = () => drizzle(env.DB, { schema });
// 12 noon on 10 November 2026 at the clinic, so "6 months ago" is 10 May 2026.
const NOW = '2026-11-10T04:00:00.000Z';

async function seed(
    name: string,
    p: { birthdate?: string; added?: string; archived?: boolean; intakeDone?: boolean; visits?: Visit[] } = {},
) {
    const id = crypto.randomUUID();
    const created = new Date(p.added ?? NOW);
    await db().insert(schema.patients).values({
        id,
        fullName: name,
        nameSearch: normalizeName(name),
        birthdate: p.birthdate ?? null,
        intakeCompletedAt: p.intakeDone ? created : null,
        archivedAt: p.archived ? created : null,
        createdAt: created,
        updatedAt: created,
    });
    for (const visit of p.visits ?? []) {
        await db().insert(schema.appointments).values({
            patientId: id,
            startAt: new Date(visit.at),
            status: visit.status ?? 'completed',
            createdAt: created,
            updatedAt: created,
        });
    }
    return id;
}

async function list(s: Session, query = '') {
    const res = await request(`/api/patients${query}`, at(NOW, s.headers));
    expect(res.status).toBe(200);
    return (await res.json()) as { results: any[]; matching: number; total: number; nextOffset: number | null };
}

const names = async (s: Session, query = '') => (await list(s, query)).results.map((p) => p.fullName);

describe('patient list order', () => {
    it('goes A to Z by default, ignoring case and accents, and can be reversed', async () => {
        const s = await signInAsDentist(app);
        for (const name of ['carla Reyes', 'Ángel Cruz', 'Ben Lim', 'Andrea Cruz']) await seed(name);

        expect(await names(s)).toEqual(['Andrea Cruz', 'Ángel Cruz', 'Ben Lim', 'carla Reyes']);
        expect(await names(s, '?sort=name-desc')).toEqual(['carla Reyes', 'Ben Lim', 'Ángel Cruz', 'Andrea Cruz']);
    });

    it('goes by date added, and says when each Patient was added', async () => {
        const s = await signInAsDentist(app);
        await seed('Middle', { added: '2026-02-01T00:00:00.000Z' });
        await seed('Newest', { added: '2026-03-01T00:00:00.000Z' });
        await seed('Oldest', { added: '2026-01-01T00:00:00.000Z' });

        expect(await names(s, '?sort=added-desc')).toEqual(['Newest', 'Middle', 'Oldest']);
        expect(await names(s, '?sort=added-asc')).toEqual(['Oldest', 'Middle', 'Newest']);
        expect((await list(s, '?sort=added-desc')).results[0].addedAt).toBe('2026-03-01T00:00:00.000Z');
    });

    it('goes by age, with unknown birthdates last both ways', async () => {
        const s = await signInAsDentist(app);
        await seed('Unknown');
        await seed('Adult', { birthdate: '1980-01-01' });
        await seed('Child', { birthdate: '2018-01-01' });

        expect(await names(s, '?sort=youngest')).toEqual(['Child', 'Adult', 'Unknown']);
        expect(await names(s, '?sort=oldest')).toEqual(['Adult', 'Child', 'Unknown']);
    });

    it('goes by last seen, not counting Cancelled, No-show or future Appointments, with never seen last both ways', async () => {
        const s = await signInAsDentist(app);
        await seed('Never', { visits: [{ at: '2026-11-01T01:00:00.000Z', status: 'cancelled' }] });
        await seed('Long ago', {
            visits: [
                { at: '2024-01-01T01:00:00.000Z' },
                { at: '2026-11-09T01:00:00.000Z', status: 'no_show' },
                { at: '2026-12-01T01:00:00.000Z', status: 'scheduled' },
            ],
        });
        await seed('Recent', { visits: [{ at: '2026-10-01T01:00:00.000Z', status: 'scheduled' }] });

        expect(await names(s, '?sort=seen-desc')).toEqual(['Recent', 'Long ago', 'Never']);
        expect(await names(s, '?sort=seen-asc')).toEqual(['Long ago', 'Recent', 'Never']);
        const { results } = await list(s, '?sort=seen-asc');
        expect(results.map((p) => p.lastSeenAt)).toEqual(['2024-01-01T01:00:00.000Z', '2026-10-01T01:00:00.000Z', null]);
    });
});

describe('patient list paging', () => {
    it('gives every Patient exactly once across pages, even when names are the same', async () => {
        const s = await signInAsDentist(app);
        const ids = new Set<string>();
        for (let i = 0; i < 60; i++) ids.add(await seed('Maria Santos'));

        const first = await list(s);
        expect(first).toMatchObject({ matching: 60, total: 60, nextOffset: 50 });
        expect(first.results).toHaveLength(50);
        const second = await list(s, '?offset=50');
        expect(second.nextOffset).toBeNull();
        expect(second.results).toHaveLength(10);
        expect(new Set([...first.results, ...second.results].map((p) => p.id))).toEqual(ids);
    });

    it('has no next page when the last one is exactly full', async () => {
        const s = await signInAsDentist(app);
        for (let i = 0; i < 50; i++) await seed(`Patient ${i}`);
        expect((await list(s)).nextOffset).toBeNull();
    });
});

describe('patient list filters', () => {
    it('narrows to Pending Intake', async () => {
        const s = await signInAsDentist(app);
        await seed('Pending');
        await seed('Done', { intakeDone: true });

        const body = await list(s, '?pendingIntake=true');
        expect(body.results.map((p) => p.fullName)).toEqual(['Pending']);
        expect(body).toMatchObject({ matching: 1, total: 2 });
    });

    it('narrows to Patients last seen over 6 months ago with nothing booked', async () => {
        const s = await signInAsDentist(app);
        await seed('Day before cutoff', { visits: [{ at: '2026-05-09T15:59:00.000Z' }] });
        await seed('On the cutoff day', { visits: [{ at: '2026-05-09T16:00:00.000Z' }] });
        await seed('Came back but cancelled', {
            visits: [
                { at: '2025-01-01T01:00:00.000Z' },
                { at: '2026-10-01T01:00:00.000Z', status: 'cancelled' },
                { at: '2026-12-01T01:00:00.000Z', status: 'cancelled' },
            ],
        });
        await seed('Booked', { visits: [{ at: '2025-01-01T01:00:00.000Z' }, { at: '2026-12-01T01:00:00.000Z', status: 'scheduled' }] });
        await seed('Never seen');

        const body = await list(s, '?notSeen=true');
        expect(body.results.map((p) => p.fullName)).toEqual(['Came back but cancelled', 'Day before cutoff']);
        expect(body).toMatchObject({ matching: 2, total: 5 });
    });

    it('treats 6 months before the 31st as the last day of a shorter month', async () => {
        const s = await signInAsDentist(app);
        await seed('27 February', { visits: [{ at: '2026-02-27T01:00:00.000Z' }] });
        await seed('28 February', { visits: [{ at: '2026-02-28T01:00:00.000Z' }] });
        const res = await request('/api/patients?notSeen=true', at('2026-08-31T04:00:00.000Z', s.headers));
        expect(((await res.json()) as any).results.map((p: any) => p.fullName)).toEqual(['27 February']);
    });

    it('combines filters, and leaves Archived Patients out of both counts unless asked for', async () => {
        const s = await signInAsDentist(app);
        const visits = [{ at: '2025-01-01T01:00:00.000Z' }];
        await seed('Both', { visits });
        await seed('Both, archived', { visits, archived: true });
        await seed('Only pending');
        await seed('Only not seen', { visits, intakeDone: true });

        expect(await names(s)).toEqual(['Both', 'Only not seen', 'Only pending']);
        expect(await list(s, '?pendingIntake=true&notSeen=true')).toMatchObject({
            results: [{ fullName: 'Both' }],
            matching: 1,
            total: 3,
        });
        const withArchived = await list(s, '?pendingIntake=true&notSeen=true&includeArchived=true');
        expect(withArchived).toMatchObject({ matching: 2, total: 4 });
        expect(withArchived.results.map((p) => p.flags.archived)).toEqual([false, true]);
    });
});

describe('patient list requests', () => {
    it('refuses an unknown order and a bad offset', async () => {
        const s = await signInAsDentist(app);
        for (const query of ['?sort=phone', '?sort=toString', '?offset=-1', '?offset=abc', '?offset=1.5']) {
            expect((await request(`/api/patients${query}`, s)).status).toBe(400);
        }
    });

    it('requires sign in', async () => {
        expect((await request('/api/patients')).status).toBe(401);
    });
});
