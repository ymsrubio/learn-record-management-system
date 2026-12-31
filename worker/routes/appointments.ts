import { and, asc, eq, gt, inArray, lt, ne, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import { clinicInstant, type AppEnv } from '../clock';
import { canChangeStatus, DEFAULT_DURATION_MINUTES, endOf, isWithinWorkingHours, walkInStart } from '../appointments/rules';
import { parseCreate, parseEdit, parseStatus, parseWalkIn, parseWarningsQuery, startOf } from '../appointments/validate';
import { auditOnCreate, auditOnUpdate } from '../db/audit';
import { getDb } from '../db/client';
import { appointments, medicalHistories, patients, treatmentNotes } from '../db/schema';
import { medicalAlerts } from '../intake/alerts';
import { isCalendarDate } from '../patients/validate';

type Db = ReturnType<typeof getDb>;
type AppointmentRow = typeof appointments.$inferSelect;

// What an Appointment shows about its Patient. Queries left join medical_histories for `history`, which
// is null until the Intake is done.
const patientColumns = {
    patientName: patients.fullName,
    archivedAt: patients.archivedAt,
    intakeCompletedAt: patients.intakeCompletedAt,
    consentGivenOn: patients.consentGivenOn,
    history: medicalHistories,
};
type PatientFacts = {
    patientName: string;
    archivedAt: Date | null;
    intakeCompletedAt: Date | null;
    consentGivenOn: string | null;
    history: typeof medicalHistories.$inferSelect | null;
};

const MINUTE_MS = 60_000;

// The clinic's date and time of an instant, so the browser does no time zone maths.
function wallClock(instant: Date) {
    const wall = new Date(instant.getTime() + 8 * 60 * MINUTE_MS).toISOString();
    return { date: wall.slice(0, 10), time: wall.slice(11, 16) };
}

// What the API returns for an Appointment.
function present(a: AppointmentRow, patient: PatientFacts, hasTreatmentNote: boolean) {
    return {
        id: a.id,
        patientId: a.patientId,
        patientName: patient.patientName,
        startAt: a.startAt.toISOString(),
        ...wallClock(a.startAt),
        durationMinutes: a.durationMinutes,
        reason: a.reason,
        status: a.status,
        walkIn: a.walkIn,
        // A Completed Appointment with a Treatment Note stays Completed.
        statusLocked: a.status === 'completed' && hasTreatmentNote,
        // An Archived Patient's Appointments stay on the Schedule but cannot be changed.
        patientArchived: patient.archivedAt !== null,
        // The Patient Record's alerts, in its order. `pendingIntake` tells "nothing known yet" apart from
        // "nothing to alert on", since both have no alerts.
        medical: {
            alerts: patient.history ? medicalAlerts(patient.history) : [],
            pendingIntake: patient.intakeCompletedAt === null,
            consentGivenOn: patient.consentGivenOn,
        },
    };
}

// Warnings never block saving. An overlap names the other non-cancelled Appointments whose time
// range intersects this one (two ranges overlap when each starts before the other ends).
// `id` is the Appointment itself, so it is not its own overlap. One not saved yet has none.
async function warningsFor(db: Db, a: { id?: string; startAt: Date; durationMinutes: number }) {
    const end = endOf(a.startAt, a.durationMinutes);
    const others = await db
        .select({ a: appointments, patientName: patients.fullName })
        .from(appointments)
        .innerJoin(patients, eq(patients.id, appointments.patientId))
        .where(
            and(
                a.id ? ne(appointments.id, a.id) : undefined,
                ne(appointments.status, 'cancelled'),
                lt(appointments.startAt, end),
                gt(sql`${appointments.startAt} + ${appointments.durationMinutes} * ${MINUTE_MS}`, a.startAt.getTime()),
            ),
        )
        .orderBy(asc(appointments.startAt));
    return {
        overlaps: others.map(({ a: other, patientName }) => ({
            appointmentId: other.id,
            patientName,
            startAt: other.startAt.toISOString(),
            durationMinutes: other.durationMinutes,
        })),
        outsideWorkingHours: !isWithinWorkingHours(a.startAt, a.durationMinutes),
    };
}

async function hasNote(db: Db, appointmentId: string) {
    return (await notedIds(db, [appointmentId])).has(appointmentId);
}

// Which of these Appointments have a Treatment Note.
async function notedIds(db: Db, ids: string[]) {
    if (ids.length === 0) return new Set<string>();
    const rows = await db.select({ id: treatmentNotes.appointmentId }).from(treatmentNotes).where(inArray(treatmentNotes.appointmentId, ids));
    return new Set(rows.map((r) => r.id));
}

async function findPatient(db: Db, id: string) {
    const [patient] = await db
        .select({ id: patients.id, ...patientColumns })
        .from(patients)
        .leftJoin(medicalHistories, eq(medicalHistories.patientId, patients.id))
        .where(eq(patients.id, id));
    return patient;
}

async function findAppointment(db: Db, id: string) {
    const [row] = await db
        .select({ a: appointments, ...patientColumns })
        .from(appointments)
        .innerJoin(patients, eq(patients.id, appointments.patientId))
        .leftJoin(medicalHistories, eq(medicalHistories.patientId, patients.id))
        .where(eq(appointments.id, id));
    return row;
}

const NOT_FOUND = { error: 'Appointment not found' } as const;
const ARCHIVED = { error: 'This Patient is Archived. Restore them to change their Appointments.', code: 'patient_archived' } as const;

// Sub-app for /api/appointments. Create, edit and Walk-in answer `{ appointment, warnings }`.
export const appointmentsRoutes = new Hono<AppEnv>()
    // The Schedule's range query: Appointments whose clinic date is in [from, to], oldest first.
    .get('/', async (c) => {
        const from = c.req.query('from') ?? '';
        const to = c.req.query('to') ?? '';
        if (!isCalendarDate(from) || !isCalendarDate(to) || to < from) {
            return c.json({ error: 'from and to must be dates (YYYY-MM-DD), with to on or after from' }, 400);
        }
        const dayAfterTo = new Date(clinicInstant(to, '00:00').getTime() + 24 * 60 * MINUTE_MS);
        const db = getDb(c.env);
        const rows = await db
            .select({ a: appointments, ...patientColumns })
            .from(appointments)
            .innerJoin(patients, eq(patients.id, appointments.patientId))
            .leftJoin(medicalHistories, eq(medicalHistories.patientId, patients.id))
            .where(and(gt(appointments.startAt, new Date(clinicInstant(from, '00:00').getTime() - 1)), lt(appointments.startAt, dayAfterTo)))
            .orderBy(asc(appointments.startAt));
        const noted = await notedIds(db, rows.map((r) => r.a.id));
        return c.json(rows.map((r) => present(r.a, r, noted.has(r.a.id))));
    })
    .post(
        '/',
        validator('json', (body, c) => {
            const parsed = parseCreate(body);
            return parsed.ok ? parsed.value : c.json({ errors: parsed.errors }, 400);
        }),
        async (c) => {
            const input = c.req.valid('json');
            const db = getDb(c.env);
            const patient = await findPatient(db, input.patientId);
            if (!patient) return c.json({ errors: { patientId: 'Choose a patient.' } }, 400);
            if (patient.archivedAt) return c.json(ARCHIVED, 409);

            const [row] = await db
                .insert(appointments)
                .values({ patientId: patient.id, startAt: startOf(input), durationMinutes: input.durationMinutes, reason: input.reason, ...auditOnCreate(c) })
                .returning();
            return c.json({ appointment: present(row, patient, false), warnings: await warningsFor(db, row) }, 201);
        },
    )
    // A Walk-in is an Appointment for right now (rounded down to 5 minutes) at the default duration.
    // Declared before '/:id' so "walk-in" is not read as an id.
    .post(
        '/walk-in',
        validator('json', (body, c) => {
            const parsed = parseWalkIn(body);
            return parsed.ok ? parsed.value : c.json({ errors: parsed.errors }, 400);
        }),
        async (c) => {
            const { patientId, reason } = c.req.valid('json');
            const db = getDb(c.env);
            const patient = await findPatient(db, patientId);
            if (!patient) return c.json({ errors: { patientId: 'Choose a patient.' } }, 400);
            if (patient.archivedAt) return c.json(ARCHIVED, 409);

            const [row] = await db
                .insert(appointments)
                .values({ patientId: patient.id, startAt: walkInStart(c.var.clock.now()), walkIn: true, reason, ...auditOnCreate(c) })
                .returning();
            return c.json({ appointment: present(row, patient, false), warnings: await warningsFor(db, row) }, 201);
        },
    )
    // What a Walk-in started right now would be, for the form to show first. Reads only. The start comes
    // from the server's clock, because that is the clock the Walk-in is created with.
    .get('/walk-in', async (c) => {
        const startAt = walkInStart(c.var.clock.now());
        const slot = { startAt, durationMinutes: DEFAULT_DURATION_MINUTES };
        return c.json({ ...wallClock(startAt), durationMinutes: slot.durationMinutes, warnings: await warningsFor(getDb(c.env), slot) });
    })
    // What saving these values would warn about, for the form to show first. Reads only.
    // Declared before '/:id' so "warnings" is not read as an id.
    .get(
        '/warnings',
        validator('query', (query, c) => {
            const parsed = parseWarningsQuery(query);
            if (!parsed.ok) return c.json({ errors: parsed.errors }, 400);
            const { date, time, durationMinutes, excludeId } = parsed.value;
            return { date, time, durationMinutes: String(durationMinutes), excludeId };
        }),
        async (c) => {
            const { date, time, durationMinutes, excludeId } = c.req.valid('query');
            const startAt = clinicInstant(date, time);
            return c.json({ warnings: await warningsFor(getDb(c.env), { id: excludeId, startAt, durationMinutes: Number(durationMinutes) }) });
        },
    )
    .get('/:id', async (c) => {
        const db = getDb(c.env);
        const found = await findAppointment(db, c.req.param('id'));
        if (!found) return c.json(NOT_FOUND, 404);
        const appointment = present(found.a, found, await hasNote(db, found.a.id));
        return c.json({ appointment, warnings: await warningsFor(db, found.a) });
    })
    // Edit date, time, duration and reason. The Patient cannot change.
    .patch(
        '/:id',
        validator('json', (body, c) => {
            const parsed = parseEdit(body);
            return parsed.ok ? parsed.value : c.json({ errors: parsed.errors }, 400);
        }),
        async (c) => {
            const input = c.req.valid('json');
            const db = getDb(c.env);
            const found = await findAppointment(db, c.req.param('id'));
            if (!found) return c.json(NOT_FOUND, 404);
            if (found.archivedAt) return c.json(ARCHIVED, 409);

            const [row] = await db
                .update(appointments)
                .set({ startAt: startOf(input), durationMinutes: input.durationMinutes, reason: input.reason, ...auditOnUpdate(c) })
                .where(eq(appointments.id, found.a.id))
                .returning();
            return c.json({ appointment: present(row, found, await hasNote(db, row.id)), warnings: await warningsFor(db, row) });
        },
    )
    .post(
        '/:id/status',
        validator('json', (body, c) => {
            const parsed = parseStatus(body);
            return parsed.ok ? parsed.value : c.json({ errors: parsed.errors }, 400);
        }),
        async (c) => {
            const { status } = c.req.valid('json');
            const db = getDb(c.env);
            const found = await findAppointment(db, c.req.param('id'));
            if (!found) return c.json(NOT_FOUND, 404);
            if (found.archivedAt) return c.json(ARCHIVED, 409);

            if (!canChangeStatus(found.a.status, status, await hasNote(db, found.a.id))) {
                return c.json({ error: 'A Completed Appointment with a Treatment Note stays Completed.', code: 'completed_has_note' }, 409);
            }

            const [row] = await db
                .update(appointments)
                .set({ status, ...auditOnUpdate(c) })
                .where(eq(appointments.id, found.a.id))
                .returning();
            return c.json({ appointment: present(row, found, await hasNote(db, row.id)), warnings: await warningsFor(db, row) });
        },
    );
