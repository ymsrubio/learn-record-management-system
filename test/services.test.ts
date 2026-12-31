import { describe, expect, it } from 'vitest';
import app from '../worker/index';
import { formatPesos, parsePesos } from '../worker/services/money';
import { request } from './helpers/request';
import { signInAsDentist } from './helpers/dentist';

type Session = Awaited<ReturnType<typeof signInAsDentist>>;

const MORNING = '2026-11-03T01:00:00Z'; // 09:00 on the 3rd in Manila
const NEXT_DAY = '2026-11-04T01:00:00Z';

const NOTE = { findings: 'Cavity on UR 6', treatmentDone: 'Filled UR 6' };

async function call(session: Session, method: string, path: string, body?: unknown, now = MORNING) {
    const res = await request(path, {
        method,
        headers: { ...session.headers, 'content-type': 'application/json', 'X-Test-Now': now },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, body: (await res.json()) as any };
}

async function setUp(status = 'completed') {
    const session = await signInAsDentist(app);
    const patient = await call(session, 'POST', '/api/patients', { fullName: 'Juan Dela Cruz', mobilePhone: '09171234567' });
    const patientId = patient.body.patient.id as string;
    const appt = await call(session, 'POST', '/api/appointments', { patientId, date: '2026-11-03', time: '09:00' });
    const id = appt.body.appointment.id as string;
    if (status !== 'scheduled') await call(session, 'POST', `/api/appointments/${id}/status`, { status });
    return { session, patientId, id };
}

const service = (description: string, amountCentavos: unknown) => ({ id: crypto.randomUUID(), description, amountCentavos });
const read = async (session: Session, id: string) => (await call(session, 'GET', `/api/appointments/${id}/note`)).body;

describe('recording Services with a Treatment Note', () => {
    it('saves several Services in order with their total', async () => {
        const { session, id } = await setUp();
        const saved = await call(session, 'POST', `/api/appointments/${id}/note`, {
            ...NOTE,
            services: [service('  Filling UR 6 ', 150_000), service('X-ray', 50_050), service('Follow-up check', 0)],
        });
        expect(saved.status).toBe(201);

        const { services } = await read(session, id);
        expect(services.lines.map((l: any) => [l.description, l.amountCentavos])).toEqual([
            ['Filling UR 6', 150_000],
            ['X-ray', 50_050],
            ['Follow-up check', 0],
        ]);
        expect(services.lines[0]).toMatchObject({ crossedOut: null, addedOn: null });
        expect(services.totalCentavos).toBe(200_050);
    });

    it('treats a note without Services as no charge', async () => {
        const { session, id } = await setUp();
        expect((await call(session, 'POST', `/api/appointments/${id}/note`, NOTE)).status).toBe(201);
        expect((await read(session, id)).services).toEqual({ lines: [], totalCentavos: 0 });
    });

    it('saves neither the note nor any Service when one line is wrong', async () => {
        const { session, id } = await setUp();
        const res = await call(session, 'POST', `/api/appointments/${id}/note`, {
            ...NOTE,
            services: [service('Filling', 150_000), service('', null)],
        });
        expect(res.status).toBe(400);
        expect(Object.keys(res.body.errors).sort()).toEqual(['services.1.amountCentavos', 'services.1.description']);
        expect(await read(session, id)).toMatchObject({ note: null, services: { lines: [], totalCentavos: 0 } });
    });

    it.each([-1, 0.5, 100_000_001, '150000', null])('refuses the price %s', async (amount) => {
        const { session, id } = await setUp();
        const res = await call(session, 'POST', `/api/appointments/${id}/note`, { ...NOTE, services: [service('Filling', amount)] });
        expect(res.status).toBe(400);
        expect(Object.keys(res.body.errors)).toEqual(['services.0.amountCentavos']);
    });

    it('takes up to 20 Services at once', async () => {
        const { session, id } = await setUp();
        const many = (n: number) => Array.from({ length: n }, (_, i) => service(`Service ${i}`, 100));
        expect((await call(session, 'POST', `/api/appointments/${id}/note`, { ...NOTE, services: many(21) })).status).toBe(400);
        expect((await call(session, 'POST', `/api/appointments/${id}/note`, { ...NOTE, services: many(20) })).status).toBe(201);
        expect((await read(session, id)).services.totalCentavos).toBe(2_000);
    });

    it('does not charge twice when the same save is sent again', async () => {
        const { session, id } = await setUp();
        const body = { ...NOTE, services: [service('Filling', 150_000)] };
        await call(session, 'POST', `/api/appointments/${id}/note`, body);
        const again = await call(session, 'POST', `/api/appointments/${id}/note`, body);
        expect([again.status, again.body.code]).toEqual([409, 'note_exists']);
        // A second form, with its own ids, is refused as well.
        const other = await call(session, 'POST', `/api/appointments/${id}/note`, { ...NOTE, services: [service('Filling', 150_000)] });
        expect([other.status, other.body.code]).toEqual([409, 'note_exists']);
        expect((await read(session, id)).services.totalCentavos).toBe(150_000);
    });

    it('is refused on an Appointment that is not Completed', async () => {
        const { session, id } = await setUp('scheduled');
        const res = await call(session, 'POST', `/api/appointments/${id}/note`, { ...NOTE, services: [service('Filling', 1)] });
        expect([res.status, res.body.code]).toEqual([409, 'appointment_not_completed']);
    });
});

async function withNote(services: unknown[] = []) {
    const context = await setUp();
    await call(context.session, 'POST', `/api/appointments/${context.id}/note`, { ...NOTE, services });
    return context;
}

describe('adding a Service later', () => {
    it('works after the note is Locked and says which day it was added', async () => {
        const { session, id } = await withNote([service('Filling', 150_000)]);
        const res = await call(session, 'POST', `/api/appointments/${id}/services`, service('X-ray', 50_000), NEXT_DAY);
        expect(res.status).toBe(201);
        expect(res.body.services.lines.map((l: any) => [l.description, l.addedOn])).toEqual([
            ['Filling', null],
            ['X-ray', '2026-11-04'],
        ]);
        expect(res.body.services.totalCentavos).toBe(200_000);
    });

    it('charges once when the same Service is sent again, and refuses a changed one', async () => {
        const { session, id } = await withNote();
        const line = service('X-ray', 50_000);
        await call(session, 'POST', `/api/appointments/${id}/services`, line);
        const again = await call(session, 'POST', `/api/appointments/${id}/services`, line);
        expect(again.status).toBe(201);
        expect(again.body.services.totalCentavos).toBe(50_000);

        const changed = await call(session, 'POST', `/api/appointments/${id}/services`, { ...line, amountCentavos: 60_000 });
        expect([changed.status, changed.body.code]).toEqual([409, 'service_exists']);
        expect((await read(session, id)).services.totalCentavos).toBe(50_000);
    });

    it('needs a Treatment Note, an existing Appointment and a session', async () => {
        const { session, id } = await setUp();
        const noNote = await call(session, 'POST', `/api/appointments/${id}/services`, service('X-ray', 50_000));
        expect([noNote.status, noNote.body.code]).toEqual([409, 'note_not_found']);
        expect((await call(session, 'POST', '/api/appointments/nope/services', service('X-ray', 1))).status).toBe(404);
        const anonymous = await request(`/api/appointments/${id}/services`, { method: 'POST' });
        expect(anonymous.status).toBe(401);
    });
});

describe('crossing out a Service', () => {
    it('keeps the line with its reason and stops counting it, on any day', async () => {
        const wrong = service('X-ray', 55_000);
        const { session, id } = await withNote([service('Filling', 150_000), wrong]);
        const res = await call(session, 'POST', `/api/appointments/${id}/services/${wrong.id}/cross-out`, { reason: ' Wrong price ' }, NEXT_DAY);
        expect(res.status).toBe(200);

        const { services } = await read(session, id);
        expect(services.totalCentavos).toBe(150_000);
        expect(services.lines).toHaveLength(2);
        expect(services.lines[1]).toMatchObject({
            description: 'X-ray',
            amountCentavos: 55_000,
            crossedOut: { reason: 'Wrong price', at: '2026-11-04T01:00:00.000Z', by: expect.any(String) },
        });
    });

    it('needs a reason, and keeps the first reason when done twice', async () => {
        const wrong = service('X-ray', 55_000);
        const { session, id } = await withNote([wrong]);
        const path = `/api/appointments/${id}/services/${wrong.id}/cross-out`;
        const empty = await call(session, 'POST', path, { reason: '  ' });
        expect([empty.status, Object.keys(empty.body.errors)]).toEqual([400, ['reason']]);

        await call(session, 'POST', path, { reason: 'First' });
        const twice = await call(session, 'POST', path, { reason: 'Second' });
        expect([twice.status, twice.body.code]).toEqual([409, 'already_crossed_out']);
        expect((await read(session, id)).services.lines[0].crossedOut.reason).toBe('First');
    });

    it("answers 404 for another Appointment's Service", async () => {
        const line = service('X-ray', 55_000);
        const { session, id, patientId } = await withNote([line]);
        const other = await call(session, 'POST', '/api/appointments', { patientId, date: '2026-11-03', time: '10:00' });
        const res = await call(session, 'POST', `/api/appointments/${other.body.appointment.id}/services/${line.id}/cross-out`, { reason: 'x' });
        expect(res.status).toBe(404);
        expect((await read(session, id)).services.totalCentavos).toBe(55_000);
    });

    it('is the only way to change a Service: there is no edit or delete route', async () => {
        const line = service('X-ray', 55_000);
        const { session, id } = await withNote([line]);
        for (const method of ['PATCH', 'PUT', 'DELETE']) {
            const res = await request(`/api/appointments/${id}/services/${line.id}`, { method, headers: session.headers });
            expect(res.status).toBe(404);
        }
    });
});

describe('Services on the Patient Record', () => {
    it("shows each Appointment's own Services and total, and an empty list for the others", async () => {
        const { session, id, patientId } = await withNote([service('Filling', 150_000), service('X-ray', 50_000)]);
        const other = await call(session, 'POST', '/api/appointments', { patientId, date: '2026-11-05', time: '10:00' });
        const { timeline } = (await call(session, 'GET', `/api/patients/${patientId}`)).body;
        const totals = Object.fromEntries(timeline.map((a: any) => [a.id, [a.services.lines.length, a.services.totalCentavos]]));
        expect(totals).toEqual({ [id]: [2, 200_000], [other.body.appointment.id]: [0, 0] });
    });
});

describe("an Archived Patient's Services", () => {
    it('can be read but not added or crossed out', async () => {
        const line = service('Filling', 150_000);
        const { session, id, patientId } = await withNote([line]);
        await call(session, 'POST', `/api/patients/${patientId}/archive`);

        const add = await call(session, 'POST', `/api/appointments/${id}/services`, service('X-ray', 1));
        const cross = await call(session, 'POST', `/api/appointments/${id}/services/${line.id}/cross-out`, { reason: 'x' });
        expect([add.status, add.body.code]).toEqual([409, 'patient_archived']);
        expect([cross.status, cross.body.code]).toEqual([409, 'patient_archived']);
        expect((await read(session, id)).services).toMatchObject({ totalCentavos: 150_000, lines: [{ crossedOut: null }] });
    });

    it('cannot be recorded with a new note', async () => {
        const { session, id, patientId } = await setUp();
        await call(session, 'POST', `/api/patients/${patientId}/archive`);
        const res = await call(session, 'POST', `/api/appointments/${id}/note`, { ...NOTE, services: [service('Filling', 1)] });
        expect([res.status, res.body.code]).toEqual([409, 'patient_archived']);
        expect((await read(session, id)).services.lines).toEqual([]);
    });
});

describe('typing and showing prices', () => {
    it.each([
        ['2500', 250_000],
        ['2,500.50', 250_050],
        ['₱1,234,567.8', 123_456_780],
        ['0', 0],
        ['0.07', 7],
        [' 19.99 ', 1_999],
    ])('reads %s', (text, centavos) => expect(parsePesos(text)).toBe(centavos));

    it.each(['', 'abc', '-5', '2500,50', '2,5', '1.234', '1e3', '.'])('refuses "%s"', (text) => expect(parsePesos(text)).toBeNaN());

    it.each([
        [0, '₱0'],
        [250_000, '₱2,500'],
        [250_050, '₱2,500.50'],
        [7, '₱0.07'],
    ])('shows %s centavos as %s', (centavos, text) => expect(formatPesos(centavos)).toBe(text));
});
