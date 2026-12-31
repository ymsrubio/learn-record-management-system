import { and, asc, eq, gte, isNull, lt, min, ne } from 'drizzle-orm';
import { Hono } from 'hono';
import { clinicInstant, type AppEnv } from '../clock';
import { WORKING_HOURS, endOf } from '../appointments/rules';
import { getDb } from '../db/client';
import { appointments, medicalHistories, patients } from '../db/schema';
import { medicalAlerts } from '../intake/alerts';

const DAY_MS = 24 * 60 * 60_000;
const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

// Clinic wall-clock parts of an instant. Asia/Manila is UTC+8 all year, so a fixed shift is exact.
const wall = (instant: Date) => new Date(instant.getTime() + 8 * 60 * 60_000).toISOString();

// One Appointment as the Dashboard shows it, with what the Dentist must know about that Patient before
// treating or calling them. `history` is null until the Intake is done.
function present({ a, patient, history }: Row, now: Date) {
    const w = wall(a.startAt);
    return {
        id: a.id,
        patientId: a.patientId,
        patientName: patient.fullName,
        startAt: a.startAt.toISOString(),
        date: w.slice(0, 10),
        time: w.slice(11, 16),
        durationMinutes: a.durationMinutes,
        reason: a.reason,
        status: a.status,
        ended: endOf(a.startAt, a.durationMinutes) <= now,
        patient: {
            mobilePhone: patient.mobilePhone,
            alerts: history ? medicalAlerts(history) : [],
            pendingIntake: patient.intakeCompletedAt === null,
            consentGivenOn: patient.consentGivenOn,
        },
    };
}

type Row = {
    a: typeof appointments.$inferSelect;
    patient: Pick<typeof patients.$inferSelect, 'fullName' | 'mobilePhone' | 'intakeCompletedAt' | 'consentGivenOn'>;
    history: typeof medicalHistories.$inferSelect | null;
};

const selectAppointments = (db: ReturnType<typeof getDb>) =>
    db
        .select({
            a: appointments,
            patient: {
                fullName: patients.fullName,
                mobilePhone: patients.mobilePhone,
                intakeCompletedAt: patients.intakeCompletedAt,
                consentGivenOn: patients.consentGivenOn,
            },
            history: medicalHistories,
        })
        .from(appointments)
        .innerJoin(patients, eq(patients.id, appointments.patientId))
        .leftJoin(medicalHistories, eq(medicalHistories.patientId, patients.id));

const periodsOn = (date: string) => (WORKING_HOURS[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? []).map(([open, close]) => ({ open, close }));

// Sub-app for /api/dashboard: everything the home screen shows, in one round trip. "Today" comes
// from the Clock, so it is the clinic's date, not the server's or the browser's.
export const dashboardRoutes = new Hono<AppEnv>().get('/', async (c) => {
    const db = getDb(c.env);
    const now = c.var.clock.now();
    const today = c.var.clock.today();
    const todayStart = clinicInstant(today, '00:00');
    const tomorrowStart = new Date(todayStart.getTime() + DAY_MS);
    const weekEnd = clinicInstant(addDays(today, 8), '00:00');

    const todayList = await selectAppointments(db)
        .where(and(gte(appointments.startAt, todayStart), lt(appointments.startAt, tomorrowStart)))
        .orderBy(asc(appointments.startAt));

    // The next upcoming Appointment is the first Scheduled one that has not finished yet, so one in
    // progress still counts.
    const next = todayList.find((r) => r.a.status === 'scheduled' && endOf(r.a.startAt, r.a.durationMinutes) > now);

    const needsStatusUpdate = await selectAppointments(db)
        // An Archived Patient's Appointment cannot be updated, so it is not asked about.
        .where(and(eq(appointments.status, 'scheduled'), lt(appointments.startAt, todayStart), isNull(patients.archivedAt)))
        .orderBy(asc(appointments.startAt));

    // The left join keeps Patients with nothing booked; min() picks the soonest Appointment of the rest.
    const pendingIntake = await db
        .select({ id: patients.id, fullName: patients.fullName, mobilePhone: patients.mobilePhone, nextAt: min(appointments.startAt) })
        .from(patients)
        .leftJoin(appointments, and(eq(appointments.patientId, patients.id), eq(appointments.status, 'scheduled'), gte(appointments.startAt, todayStart)))
        .where(and(isNull(patients.intakeCompletedAt), isNull(patients.archivedAt)))
        .groupBy(patients.id)
        .orderBy(asc(patients.createdAt));

    const upcoming = await db
        .select({ startAt: appointments.startAt })
        .from(appointments)
        .where(and(gte(appointments.startAt, tomorrowStart), lt(appointments.startAt, weekEnd), ne(appointments.status, 'cancelled')));
    const nextDays = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(today, i + 1);
        return { date, count: upcoming.filter((a) => wall(a.startAt).slice(0, 10) === date).length, closed: periodsOn(date).length === 0 };
    });

    const [anyPatient] = await db.select({ id: patients.id }).from(patients).limit(1);

    return c.json({
        today,
        workingHours: periodsOn(today),
        todaysAppointments: todayList.map((r) => present(r, now)),
        nextAppointmentId: next?.a.id ?? null,
        needsStatusUpdate: needsStatusUpdate.map((r) => present(r, now)),
        pendingIntake: pendingIntake.map(({ nextAt, ...p }) => {
            const w = nextAt && wall(nextAt);
            return { ...p, nextAppointment: w ? { date: w.slice(0, 10), time: w.slice(11, 16) } : null };
        }),
        nextDays,
        clinicIsEmpty: !anyPatient,
    });
});
