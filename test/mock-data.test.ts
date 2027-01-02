import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { RESET_STATEMENTS, insertStatements, mockData } from '../scripts/mock-data';
import app from '../worker/index';
import { parseIntake } from '../worker/intake/validate';
import { signInAsDentist } from './helpers/dentist';
import { at, request } from './helpers/request';

const run = (statements: string[]) => env.DB.batch(statements.map((s) => env.DB.prepare(s)));

// Loads the mock data as if the script ran at `now`, and returns a GET helper fixed to that time.
async function load(now: string) {
    const session = await signInAsDentist(app);
    const get = async (path: string) => {
        const res = await request(path, { headers: { ...session.headers, ...at(now).headers } });
        expect(res.status).toBe(200);
        return (await res.json()) as any;
    };
    const { rows, intakes } = mockData(new Date(now), (await get('/api/me')).id);
    await run(insertStatements(rows));
    return { get, rows, intakes, session };
}

// 11:00 in Manila on Monday 2 to Sunday 8 November 2026, plus just after midnight on a Monday and
// New Year's Day, when "this week" starts in the old year.
const DAYS = [2, 3, 4, 5, 6, 7, 8].map((d) => `2026-11-0${d}T03:00:00Z`);

describe('the mock data', () => {
    it.each([...DAYS, '2026-11-01T16:05:00Z', '2027-01-01T03:00:00Z'])('follows the domain rules when loaded at %s', async (now) => {
        const { get, rows, intakes } = await load(now);

        for (const { submittedOn, input } of intakes) {
            expect(parseIntake(input, submittedOn)).toEqual({ ok: true, value: input });
        }

        const nowMs = Date.parse(now);
        for (const a of rows.appointments) {
            const patient = rows.patients.find((p) => p.id === a.patientId)!;
            const start = a.startAt.getTime();
            expect(a.createdAt.getTime()).toBeGreaterThanOrEqual(patient.createdAt!.getTime());
            for (const at of [a.createdAt, a.updatedAt]) expect(at.getTime()).toBeLessThanOrEqual(nowMs);
            if (a.status === 'completed' || a.status === 'no_show') expect(start).toBeLessThan(nowMs);
            if (patient.archivedAt) expect(start).toBeLessThan(patient.archivedAt.getTime());
            if (a.status === 'completed') expect(patient.intakeCompletedAt).not.toBeNull();
        }

        const dashboard = await get('/api/dashboard');
        expect(dashboard.needsStatusUpdate.map((a: any) => a.patientName)).toEqual(['Grace Likha']);
        expect(dashboard.pendingIntake).toHaveLength(3);
        expect(dashboard.nextDays.some((d: any) => d.count > 0)).toBe(true);

        const locked = (await get('/api/patients/mock-patient-andres')).timeline.filter((a: any) => a.note?.locked);
        expect(locked.flatMap((a: any) => a.note.amendments)).toHaveLength(1);
        const notes = (await get('/api/patients/mock-patient-corazon')).timeline.map((a: any) => a.note).filter(Boolean);
        expect(notes.filter((n: any) => !n.locked)).toHaveLength(1);
    });

    it('can be found by accent-free name, previous surname and Guardian phone, with Archived Patients hidden', async () => {
        const { get } = await load(DAYS[1]);
        const search = async (q: string) =>
            (await get(`/api/patients/search?q=${q}`)).results.map((r: any) => [r.fullName, r.matchedOn]);

        expect((await search('pena')).sort()).toEqual([['Corazon Kunwari', 'previousSurname'], ['Liza Peña', 'name']]);
        expect(await search('09000000206')).toEqual([['Paolo Kunwari', 'guardianPhone']]);
        expect((await search('09000000104')).map(([name]: string[]) => name).sort()).toEqual(['Miguel Halimbawa', 'Sofia Halimbawa']);
        expect(await search('nakaraan')).toEqual([]);
        expect((await get('/api/patients/search?q=nakaraan&includeArchived=true')).results).toHaveLength(1);
    });

    it('refuses a second load, and a reset replaces only the mock Patients', async () => {
        const { get, rows, session } = await load(DAYS[1]);
        const post = (path: string, body: unknown) =>
            request(path, { method: 'POST', headers: { ...session.headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
        await post('/api/patients', { fullName: 'Real Person', mobilePhone: '09171234567', appointment: { date: '2026-11-03', time: '16:00' } });
        await post('/api/appointments', { patientId: 'mock-patient-liza', date: '2026-11-03', time: '16:30' });
        const before = await get('/api/appointments?from=2020-01-01&to=2030-01-01');

        await expect(run(insertStatements(rows))).rejects.toThrow(/UNIQUE/);
        expect(await get('/api/appointments?from=2020-01-01&to=2030-01-01')).toEqual(before);

        await run([...RESET_STATEMENTS, ...insertStatements(rows)]);
        expect(await get('/api/patients')).toHaveLength(rows.patients.length + 1);
        const after = await get('/api/appointments?from=2020-01-01&to=2030-01-01');
        expect(after).toHaveLength(rows.appointments.length + 1);
        expect(after.filter((a: any) => a.patientName === 'Real Person')).toHaveLength(1);
    });
});
