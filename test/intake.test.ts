import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import app from '../worker/index';
import { CONDITIONS, SYMPTOMS } from '../worker/intake/lists';
import { CONDITION_GROUPS } from '../web/src/screens/intake/answers';
import { request } from './helpers/request';
import { signInAsDentist } from './helpers/dentist';

type Session = Awaited<ReturnType<typeof signInAsDentist>>;

const NOW = '2026-11-05T16:30:00Z'; // 6 Nov 00:30 in Manila: the clinic date is already the 6th

const send = (session: Session, method: string, body?: unknown) => ({
    method,
    headers: { ...session.headers, 'content-type': 'application/json', 'X-Test-Now': NOW },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

async function quickAdd(session: Session, fullName = 'Maria Santos', mobilePhone = '09171234567') {
    const res = await request('/api/patients', send(session, 'POST', { fullName, mobilePhone }));
    return ((await res.json()) as any).patient.id as string;
}

const adult = (overrides: Record<string, unknown> = {}) => ({
    fullName: 'Maria Santos',
    birthdate: '1990-03-14',
    sex: 'male',
    occupation: 'Teacher',
    mobilePhone: '09171234567',
    address: '12 Rizal St, Iligan City',
    emergencyContactName: 'Ben Santos',
    emergencyContactPhone: '09181112222',
    ...overrides,
});

const intake = (over: { personal?: Record<string, unknown>; medical?: Record<string, unknown>; guardian?: unknown; consent?: unknown } = {}) => ({
    personal: adult(over.personal),
    ...(over.guardian !== undefined && { guardian: over.guardian }),
    medical: { seriousIllness: false, bloodTransfusion: false, ...over.medical },
    dental: { visitReason: 'Toothache', brushFrequency: 'Twice a day', flossFrequency: 'Rarely' },
    consent: over.consent === undefined ? true : over.consent,
});

const submit = async (session: Session, id: string, body: unknown) => {
    const res = await request(`/api/patients/${id}/intake`, send(session, 'POST', body));
    return { res, body: (await res.json()) as any };
};
const record = async (session: Session, id: string) =>
    (await (await request(`/api/patients/${id}`, send(session, 'GET'))).json()) as any;

describe('submitting an Intake', () => {
    it('saves the whole Intake and clears Pending Intake', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);

        const { res, body } = await submit(session, id, intake({ personal: { previousSurname: 'Reyes', landline: '221-3914' } }));

        expect(res.status).toBe(200);
        expect(body.consentGivenOn).toBe('2026-11-06');
        const rec = await record(session, id);
        expect(rec.patient.flags.pendingIntake).toBe(false);
        expect(rec.patient).toMatchObject({ birthdate: '1990-03-14', age: 36 });
        expect(rec.details).toMatchObject({
            previousSurname: 'Reyes',
            occupation: 'Teacher',
            landline: '221-3914',
            address: '12 Rizal St, Iligan City',
            emergencyContactName: 'Ben Santos',
        });
        expect(rec.consentGivenOn).toBe('2026-11-06');
        expect(rec.guardian).toBeNull();
    });

    it('takes the consent date from the clinic calendar, not UTC', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const res = await request(`/api/patients/${id}/intake`, {
            ...send(session, 'POST', intake()),
            headers: { ...send(session, 'POST').headers, 'X-Test-Now': '2026-11-05T15:59:00Z' },
        });
        expect(((await res.json()) as any).consentGivenOn).toBe('2026-11-05');
    });

    it('rejects an unknown Patient', async () => {
        const session = await signInAsDentist(app);
        expect((await submit(session, 'nope', intake())).res.status).toBe(404);
    });
});

describe('Guardian', () => {
    const child = { birthdate: '2015-08-01' };
    const guardian = { name: 'Rosa Santos', relationship: 'Mother', phone: '0917 555 0100' };

    it('is required when the Patient is under 18, and the error is on the Guardian', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { res, body } = await submit(session, id, intake({ personal: child }));
        expect(res.status).toBe(400);
        expect(body.errors).toEqual({ guardian: 'A Guardian is required for a Patient under 18.' });
        expect((await record(session, id)).patient.flags.pendingIntake).toBe(true);
    });

    it('needs its name, relationship and phone', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { body } = await submit(session, id, intake({ personal: child, guardian: { name: ' ' } }));
        expect(Object.keys(body.errors).sort()).toEqual(['guardian.name', 'guardian.phone', 'guardian.relationship']);
    });

    it('is not required for an adult, and turning 18 today counts as an adult', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { res } = await submit(session, id, intake({ personal: { birthdate: '2008-11-06' } }));
        expect(res.status).toBe(200);
        expect((await record(session, id)).guardian).toBeNull();
    });

    it('shows on the Patient Record', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session, 'Ana Santos');
        await submit(session, id, intake({ personal: child, guardian }));
        expect((await record(session, id)).guardian).toMatchObject(guardian);
    });

    it('is shared by siblings, and an edit shows on both', async () => {
        const session = await signInAsDentist(app);
        const first = await quickAdd(session, 'Ana Santos', '09171234567');
        const second = await quickAdd(session, 'Leo Santos', '09171234567');
        await submit(session, first, intake({ personal: { ...child, fullName: 'Ana Santos' }, guardian }));

        const found = (await (await request('/api/guardians?phone=%2B63%20917%20555%200100', send(session, 'GET'))).json()) as any;
        expect(found.guardians).toHaveLength(1);

        await submit(session, second, intake({ personal: { ...child, fullName: 'Leo Santos' }, guardian: { ...guardian, id: found.guardians[0].id } }));
        const edited = { ...guardian, id: found.guardians[0].id, phone: '0917 555 0199' };
        await submit(session, first, intake({ personal: { ...child, fullName: 'Ana Santos' }, guardian: edited }));

        const a = await record(session, first);
        const b = await record(session, second);
        expect(a.guardian.id).toBe(b.guardian.id);
        expect(b.guardian.phone).toBe('0917 555 0199');
    });

    it('keeps a relationship that is not one of the choices, and gives it back for a sibling', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session, 'Ana Santos');
        const { res } = await submit(session, id, intake({ personal: child, guardian: { ...guardian, relationship: 'Tita' } }));
        expect(res.status).toBe(200);
        expect((await record(session, id)).guardian.relationship).toBe('Tita');
        const found = (await (await request('/api/guardians?phone=09175550100', send(session, 'GET'))).json()) as any;
        expect(found.guardians[0].relationship).toBe('Tita');
    });

    it('rejects a Guardian id that does not exist', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { res } = await submit(session, id, intake({ personal: child, guardian: { ...guardian, id: 'ghost' } }));
        expect(res.status).toBe(400);
    });
});

describe('Medical History rules', () => {
    it('needs a description when serious illness is yes', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { res, body } = await submit(session, id, intake({ medical: { seriousIllness: true } }));
        expect(res.status).toBe(400);
        expect(body.errors).toEqual({ 'medical.seriousIllnessDetails': 'Describe the illness or operation.' });
    });

    it('needs the female-only answers when sex is female', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { body } = await submit(session, id, intake({ personal: { sex: 'female' } }));
        expect(Object.keys(body.errors).sort()).toEqual(['medical.birthControl', 'medical.nursing', 'medical.pregnant']);
        const ok = await submit(session, id, intake({ personal: { sex: 'female' }, medical: { pregnant: false, nursing: false, birthControl: true } }));
        expect(ok.res.status).toBe(200);
    });

    it('rejects the female-only answers when sex is not female', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { res, body } = await submit(session, id, intake({ medical: { pregnant: false } }));
        expect(res.status).toBe(400);
        expect(Object.keys(body.errors)).toEqual(['medical.pregnant']);
    });

    it('rejects a condition or symptom that is not on the list', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { body } = await submit(session, id, { ...intake({ medical: { conditions: ['made-up'] } }), dental: { visitReason: 'x', brushFrequency: 'x', flossFrequency: 'x', symptoms: ['made-up'] } });
        expect(Object.keys(body.errors).sort()).toEqual(['dental.symptoms', 'medical.conditions']);
    });

    it('has the 46 conditions and 12 symptoms from the paper form', () => {
        expect(CONDITIONS).toHaveLength(46);
        expect(SYMPTOMS).toHaveLength(12);
    });

    it('shows every condition in exactly one group', () => {
        const grouped = CONDITION_GROUPS.flatMap((g) => g.items.map((i) => i.key));
        expect(grouped.sort()).toEqual(CONDITIONS.map((c) => c.key).sort());
    });
});

describe('consent and validation at the API', () => {
    it('refuses an Intake without consent', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        for (const consent of [false, 'yes', null]) {
            const { res, body } = await submit(session, id, intake({ consent }));
            expect(res.status).toBe(400);
            expect(body.errors).toEqual({ consent: 'Tick the box to give consent.' });
        }
        expect((await record(session, id)).patient.flags.pendingIntake).toBe(true);
    });

    it('rejects an empty body with a message per field and saves nothing', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { res, body } = await submit(session, id, {});
        expect(res.status).toBe(400);
        expect(Object.keys(body.errors).sort()).toEqual([
            'consent',
            'dental.brushFrequency',
            'dental.flossFrequency',
            'dental.visitReason',
            'medical.bloodTransfusion',
            'medical.seriousIllness',
            'personal.address',
            'personal.birthdate',
            'personal.emergencyContactName',
            'personal.emergencyContactPhone',
            'personal.fullName',
            'personal.mobilePhone',
            'personal.occupation',
            'personal.sex',
        ]);
        expect((await record(session, id)).details.address).toBeNull();
    });

    it('rejects a future birthdate, a bad phone and a bad email', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { body } = await submit(session, id, intake({ personal: { birthdate: '2027-01-01', mobilePhone: 'call me', email: 'nope' } }));
        expect(Object.keys(body.errors).sort()).toEqual(['personal.birthdate', 'personal.email', 'personal.mobilePhone']);
    });

    it('asks for a choice when brushing, flossing or the Guardian relationship is empty', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const body = {
            ...intake({ personal: { birthdate: '2015-08-01' }, guardian: { name: 'Rosa Santos', relationship: '', phone: '09175550100' } }),
            dental: { visitReason: 'Toothache', brushFrequency: '', flossFrequency: ' ' },
        };
        expect((await submit(session, id, body)).body.errors).toEqual({
            'guardian.relationship': 'Say how the Guardian is related.',
            'dental.brushFrequency': 'Choose how often you brush.',
            'dental.flossFrequency': 'Choose how often you floss.',
        });
    });

    it('takes a year or an exact date for last dental care, and saves it as given', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const withCare = (lastDentalCare: string) => ({ ...intake(), dental: { ...intake().dental, lastDentalCare } });
        for (const value of ['2024', '2026', '2024-03-10', '2026-11-06']) {
            expect((await submit(session, id, withCare(value))).res.status).toBe(200);
            const row = await env.DB.prepare('SELECT last_dental_care FROM dental_histories WHERE patient_id = ?').bind(id).first();
            expect(row).toEqual({ last_dental_care: value });
        }
        for (const value of ['2027', '1899', '202', '2024-03', '2024-02-30', '2026-11-07', 'last year']) {
            const { res, body } = await submit(session, id, withCare(value));
            expect(res.status).toBe(400);
            expect(body.errors).toEqual({ 'dental.lastDentalCare': 'Enter a year like 2024, or a date that is not in the future.' });
        }
    });

    it('does not take a bare year as a birthdate', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        const { body } = await submit(session, id, intake({ personal: { birthdate: '1990' } }));
        expect(Object.keys(body.errors)).toEqual(['personal.birthdate']);
    });

    it('requires a signed-in User', async () => {
        const id = 'any';
        expect((await request(`/api/patients/${id}/intake`, { method: 'POST' })).status).toBe(401);
        expect((await request('/api/guardians?phone=09171234567')).status).toBe(401);
    });
});

describe('Medical History alerts', () => {
    it('are empty before the Intake', async () => {
        const session = await signInAsDentist(app);
        expect((await record(session, await quickAdd(session))).alerts).toEqual([]);
    });

    it('list allergies first, then conditions, serious illness, transfusion, pregnancy, nursing and medications', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        await submit(
            session,
            id,
            intake({
                personal: { sex: 'female' },
                medical: {
                    conditions: ['diabetes', 'high-blood-pressure'],
                    pregnant: true,
                    nursing: false,
                    birthControl: false,
                    medications: 'Warfarin 5mg',
                    allergies: ['penicillin', 'aspirin'],
                    allergiesOther: 'Latex',
                    seriousIllness: true,
                    seriousIllnessDetails: 'Heart bypass, 2019',
                    bloodTransfusion: true,
                    transfusionDates: '2015 and March 2019',
                },
            }),
        );
        expect((await record(session, id)).alerts).toEqual([
            'Allergy: Aspirin',
            'Allergy: Penicillin',
            'Allergy: Latex',
            'Diabetes',
            'High blood pressure',
            'Serious illness: Heart bypass, 2019',
            'Blood transfusion: 2015 and March 2019',
            'Pregnant',
            'Medications: Warfarin 5mg',
        ]);
    });

    it('say when a blood transfusion has no date', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        await submit(session, id, intake({ medical: { bloodTransfusion: true } }));
        expect((await record(session, id)).alerts).toEqual(['Blood transfusion (no date given)']);
    });

    it('follow a corrected Intake', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        await submit(session, id, intake({ medical: { allergies: ['codeine'] } }));
        await submit(session, id, intake({ medical: { allergies: [] } }));
        expect((await record(session, id)).alerts).toEqual([]);
    });
});

describe('Medical History and Dental History on the Patient Record', () => {
    const medical = {
        seriousIllness: true,
        seriousIllnessDetails: 'Heart bypass, 2019',
        bloodTransfusion: true,
        transfusionDates: 'March 2019',
        pregnant: false,
        nursing: true,
        birthControl: false,
        conditions: ['diabetes', 'high-blood-pressure'],
        medications: 'Warfarin 5mg',
        allergies: ['aspirin', 'penicillin'],
        allergiesOther: 'Latex',
    };
    const dental = {
        visitReason: 'Toothache',
        formerDentistName: 'Dr. Lim',
        formerDentistContact: '221-3914',
        formerDentistAddress: '5 Quezon Ave, Iligan City',
        lastDentalCare: '2026-03-14',
        symptoms: ['bleeding-gums', 'sensitivity-cold'],
        brushFrequency: 'Twice a day',
        flossFrequency: 'Rarely',
    };
    const full = { ...intake({ personal: { sex: 'female' }, medical }), dental };

    it('are both null before the Intake', async () => {
        const session = await signInAsDentist(app);
        const rec = await record(session, await quickAdd(session));
        expect(rec.medicalHistory).toBeNull();
        expect(rec.dentalHistory).toBeNull();
    });

    it('return every answer after the Intake, with ticked items as keys', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        await submit(session, id, full);
        const rec = await record(session, id);
        expect(rec.medicalHistory).toEqual(medical);
        expect(rec.dentalHistory).toEqual(dental);
    });

    it('return null for answers left blank or not asked', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        await submit(session, id, intake());
        const rec = await record(session, id);
        expect(rec.medicalHistory).toEqual({
            seriousIllness: false,
            seriousIllnessDetails: null,
            bloodTransfusion: false,
            transfusionDates: null,
            pregnant: null,
            nursing: null,
            birthControl: null,
            conditions: [],
            medications: null,
            allergies: [],
            allergiesOther: null,
        });
        expect(rec.dentalHistory).toEqual({
            visitReason: 'Toothache',
            formerDentistName: null,
            formerDentistContact: null,
            formerDentistAddress: null,
            lastDentalCare: null,
            symptoms: [],
            brushFrequency: 'Twice a day',
            flossFrequency: 'Rarely',
        });
    });

    it('follow a corrected Intake', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        await submit(session, id, full);
        const corrected = {
            medical: { ...medical, medications: 'Losartan', conditions: ['asthma'] },
            dental: { ...dental, lastDentalCare: '2026-05-02', symptoms: [] },
        };
        await submit(session, id, { ...full, ...corrected });
        const rec = await record(session, id);
        expect(rec.medicalHistory).toEqual(corrected.medical);
        expect(rec.dentalHistory).toEqual(corrected.dental);
    });

    it('are still returned for an Archived Patient', async () => {
        const session = await signInAsDentist(app);
        const id = await quickAdd(session);
        await submit(session, id, full);
        expect((await request(`/api/patients/${id}/archive`, send(session, 'POST'))).status).toBe(200);
        const rec = await record(session, id);
        expect(rec.patient.flags.archived).toBe(true);
        expect(rec.medicalHistory).toEqual(medical);
        expect(rec.dentalHistory).toEqual(dental);
    });
});
