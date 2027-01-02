import { and, desc, eq, isNull, isNotNull } from 'drizzle-orm';
import { Hono, type Context } from 'hono';
import { validator } from 'hono/validator';
import { ageOn, type AppEnv } from '../clock';
import { auditOnCreate, auditOnUpdate } from '../db/audit';
import { getDb } from '../db/client';
import { appointments, patients, patientViews } from '../db/schema';
import { intakeSummary } from '../intake/record';
import { loadNotes } from '../notes/load';
import { listPatients, parseListQuery } from '../patients/list';
import { normalizeName, normalizePhone } from '../patients/normalize';
import { PATIENT_ARCHIVED } from '../patients/archived';
import { appointmentStart, parseDetails, parseQuickAdd } from '../patients/validate';

// A sub-app for everything under /api/patients. worker/index.ts mounts it with
// app.route('/api/patients', patientsRoutes), so '/' here means /api/patients.
// Handlers are chained onto the constructor (`.get(...)`, not `patientsRoutes.get(...)`) so the
// exported type carries each route's shape for the front-end's RPC client.
export const patientsRoutes = new Hono<AppEnv>()
    // The Patients tab: everyone, one page at a time, in the chosen order.
    .get('/', async (c) => {
        const query = parseListQuery(c.req.query());
        if (!query.ok) return c.json({ errors: query.errors }, 400);
        return c.json(await listPatients(getDb(c.env), query.value, c.var.clock.now(), c.var.clock.today()), 200);
    })
    // Quick add: a phone call gives a name and a number. The Patient is Pending Intake because
    // intake_completed_at stays null. An Appointment may ride along in the same request.
    // validator() runs parseQuickAdd before the handler: bad input gets a 400 with a message per
    // field and the handler never runs. Its return value is what c.req.valid('json') gives back,
    // and the front-end's RPC client reads the same type, so the request body is type-checked there too.
    .post(
        '/',
        validator('json', (body, c) => {
            const parsed = parseQuickAdd(body);
            return parsed.ok ? parsed.value : c.json({ errors: parsed.errors }, 400);
        }),
        async (c) => {
            const { fullName, mobilePhone, appointment } = c.req.valid('json');

            const db = getDb(c.env);
            const patientId = crypto.randomUUID();
            const patientRow = {
                id: patientId,
                fullName,
                mobilePhone,
                nameSearch: normalizeName(fullName),
                phoneSearch: normalizePhone(mobilePhone),
                ...auditOnCreate(c),
            };
            // db.batch sends both inserts to D1 as one transaction: both rows exist or neither does.
            const appointmentRow = appointment && {
                id: crypto.randomUUID(),
                patientId,
                startAt: appointmentStart(appointment),
                reason: appointment.reason,
                ...auditOnCreate(c),
            };
            if (appointmentRow) {
                await db.batch([db.insert(patients).values(patientRow), db.insert(appointments).values(appointmentRow)]);
            } else {
                await db.insert(patients).values(patientRow);
            }

            const [patient] = await db.select().from(patients).where(eq(patients.id, patientId));
            return c.json({ patient: present(patient, c.var.clock.today()), appointmentId: appointmentRow?.id ?? null }, 201);
        },
    )
    // The Patient Record. Opening it also writes the recently seen entry (an upsert on user + patient).
    .get('/:id', async (c) => {
        const db = getDb(c.env);
        const [patient] = await db.select().from(patients).where(eq(patients.id, c.req.param('id')));
        if (!patient) return c.json({ error: 'Patient not found' }, 404);

        const viewedAt = c.var.clock.now();
        await db
            .insert(patientViews)
            .values({ userId: c.var.user.id, patientId: patient.id, lastViewedAt: viewedAt })
            .onConflictDoUpdate({ target: [patientViews.userId, patientViews.patientId], set: { lastViewedAt: viewedAt } });

        const rows = await db
            .select()
            .from(appointments)
            .where(eq(appointments.patientId, patient.id))
            .orderBy(desc(appointments.startAt));

        const notes = await loadNotes(db, rows.map((a) => a.id), c.var.clock.today());

        return c.json({
            patient: present(patient, c.var.clock.today()),
            ...(await intakeSummary(db, patient)),
            timeline: rows.map((a) => ({
                id: a.id,
                startAt: a.startAt.toISOString(),
                durationMinutes: a.durationMinutes,
                reason: a.reason,
                status: a.status,
                note: notes.get(a.id) ?? null,
            })),
        });
    })
    .patch(
        '/:id',
        validator('json', (body, c) => {
            const parsed = parseDetails(body, c.var.clock.today());
            return parsed.ok ? parsed.value : c.json({ errors: parsed.errors }, 400);
        }),
        async (c) => {
            const { fullName, mobilePhone, birthdate } = c.req.valid('json');

            const db = getDb(c.env);
            const [current] = await db.select({ archivedAt: patients.archivedAt }).from(patients).where(eq(patients.id, c.req.param('id')));
            if (!current) return c.json({ error: 'Patient not found' }, 404);
            if (current.archivedAt) return c.json(PATIENT_ARCHIVED, 409);
            const [updated] = await db
                .update(patients)
                .set({
                    fullName,
                    mobilePhone,
                    birthdate,
                    nameSearch: normalizeName(fullName),
                    phoneSearch: normalizePhone(mobilePhone),
                    ...auditOnUpdate(c),
                })
                .where(eq(patients.id, c.req.param('id')))
                .returning();
            if (!updated) return c.json({ error: 'Patient not found' }, 404);
            return c.json({ patient: present(updated, c.var.clock.today()) });
        },
    )
    // Archive and Restore set and clear archived_at. They are the only writes an Archived Patient
    // accepts (Restore) or that touch it at all, and neither is a delete. Repeating one is a no-op,
    // so a retried tap converges on the same state.
    .post('/:id/archive', async (c) => {
        const db = getDb(c.env);
        const id = c.req.param('id');
        const [updated] = await db
            .update(patients)
            .set({ archivedAt: c.var.clock.now(), ...auditOnUpdate(c) })
            .where(and(eq(patients.id, id), isNull(patients.archivedAt)))
            .returning();
        return respondWithPatient(c, db, id, updated);
    })
    .post('/:id/restore', async (c) => {
        const db = getDb(c.env);
        const id = c.req.param('id');
        const [updated] = await db
            .update(patients)
            .set({ archivedAt: null, ...auditOnUpdate(c) })
            .where(and(eq(patients.id, id), isNotNull(patients.archivedAt)))
            .returning();
        return respondWithPatient(c, db, id, updated);
    });

// The update returns a row only when it changed something. Otherwise the Patient is already in the
// requested state (return it as is) or does not exist.
async function respondWithPatient(c: Context<AppEnv>, db: ReturnType<typeof getDb>, id: string, changed: PatientRow | undefined) {
    const patient = changed ?? (await db.select().from(patients).where(eq(patients.id, id)))[0];
    if (!patient) return c.json({ error: 'Patient not found' }, 404);
    return c.json({ patient: present(patient, c.var.clock.today()) });
}

type PatientRow = typeof patients.$inferSelect;

// What the API returns for a Patient: the display columns plus derived values and flags.
// The search columns stay server-side.
function present(p: PatientRow, today: string) {
    return {
        id: p.id,
        fullName: p.fullName,
        mobilePhone: p.mobilePhone,
        birthdate: p.birthdate,
        age: p.birthdate ? ageOn(p.birthdate, today) : null,
        flags: { pendingIntake: p.intakeCompletedAt === null, archived: p.archivedAt !== null },
    };
}
