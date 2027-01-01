import { and, eq, isNull } from 'drizzle-orm';
import { Hono } from 'hono';
import { validator } from 'hono/validator';
import type { AppEnv } from '../clock';
import { getDb } from '../db/client';
import { appointments, patients, services, treatmentNotes } from '../db/schema';
import { PATIENT_ARCHIVED } from '../patients/archived';
import { loadServices, NO_SERVICES } from '../services/load';
import { parseCrossOut, parseService } from '../services/validate';

type Db = ReturnType<typeof getDb>;

async function findAppointment(db: Db, id: string) {
    const [row] = await db
        .select({ id: appointments.id, archivedAt: patients.archivedAt, noteId: treatmentNotes.id })
        .from(appointments)
        .innerJoin(patients, eq(patients.id, appointments.patientId))
        .leftJoin(treatmentNotes, eq(treatmentNotes.appointmentId, appointments.id))
        .where(eq(appointments.id, id));
    return row;
}

const servicesOf = async (db: Db, id: string) => (await loadServices(db, eq(appointments.id, id))).get(id) ?? NO_SERVICES;

// Mounted at /api/appointments. The first Services are saved with the Treatment Note
// (routes/treatment-notes.ts). These two work on any day, also once the note is Locked: add a line, or
// cross one out. No route edits or removes a Service.
export const servicesRoutes = new Hono<AppEnv>()
    .post(
        '/:id/services',
        validator('json', (body, c) => {
            const parsed = parseService(body);
            return parsed.ok ? parsed.value : c.json({ errors: parsed.errors }, 400);
        }),
        async (c) => {
            const input = c.req.valid('json');
            const db = getDb(c.env);
            const appointment = await findAppointment(db, c.req.param('id'));
            if (!appointment) return c.json({ error: 'Appointment not found' }, 404);
            if (appointment.archivedAt) return c.json(PATIENT_ARCHIVED, 409);
            // A note exists only on a Completed Appointment, and keeps it Completed.
            if (!appointment.noteId) {
                return c.json({ error: 'Write the Treatment Note first. Services are recorded with it.', code: 'note_not_found' }, 409);
            }

            const inserted = await db
                .insert(services)
                .values({ ...input, appointmentId: appointment.id, recordedBy: c.var.user.id, recordedAt: c.var.clock.now() })
                .onConflictDoNothing()
                .returning({ id: services.id });
            if (inserted.length === 0) {
                // The id is already used: the same save sent twice is fine, anything else is refused.
                const [saved] = await db.select().from(services).where(eq(services.id, input.id));
                const same =
                    saved.appointmentId === appointment.id &&
                    saved.description === input.description &&
                    saved.amountCentavos === input.amountCentavos;
                if (!same) {
                    return c.json({ error: 'This Service was already saved. If it is wrong, cross it out and add the right one.', code: 'service_exists' }, 409);
                }
            }
            return c.json({ services: await servicesOf(db, appointment.id) }, 201);
        },
    )
    .post(
        '/:id/services/:serviceId/cross-out',
        validator('json', (body, c) => {
            const parsed = parseCrossOut(body);
            return parsed.ok ? parsed.value : c.json({ errors: parsed.errors }, 400);
        }),
        async (c) => {
            const { reason } = c.req.valid('json');
            const db = getDb(c.env);
            const appointment = await findAppointment(db, c.req.param('id'));
            if (!appointment) return c.json({ error: 'Appointment not found' }, 404);
            if (appointment.archivedAt) return c.json(PATIENT_ARCHIVED, 409);

            const line = and(eq(services.id, c.req.param('serviceId')), eq(services.appointmentId, appointment.id));
            const crossedOut = await db
                .update(services)
                .set({ crossedOutBy: c.var.user.id, crossedOutAt: c.var.clock.now(), crossedOutReason: reason })
                .where(and(line, isNull(services.crossedOutAt)))
                .returning({ id: services.id });
            if (crossedOut.length === 0) {
                const [exists] = await db.select({ id: services.id }).from(services).where(line);
                if (!exists) return c.json({ error: 'Service not found' }, 404);
                return c.json({ error: 'This Service is already crossed out.', code: 'already_crossed_out' }, 409);
            }
            return c.json({ services: await servicesOf(db, appointment.id) });
        },
    );
