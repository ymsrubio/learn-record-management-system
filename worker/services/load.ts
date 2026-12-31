import { asc, eq, type SQL } from 'drizzle-orm';
import { clinicDate } from '../clock';
import type { getDb } from '../db/client';
import { appointments, services, user } from '../db/schema';

export type ServiceLine = {
    id: string;
    description: string;
    amountCentavos: number;
    recordedAt: string;
    // Set when it was recorded on a later clinic day than its Appointment.
    addedOn: string | null;
    crossedOut: { reason: string; by: string | null; at: string } | null;
};
export type AppointmentServices = { lines: ServiceLine[]; totalCentavos: number };

export const NO_SERVICES: AppointmentServices = { lines: [], totalCentavos: 0 };

// Services of the Appointments matching `where`, keyed by appointment id, oldest first. The total
// leaves out crossed out lines.
export async function loadServices(db: ReturnType<typeof getDb>, where: SQL) {
    const rows = await db
        .select({ s: services, startAt: appointments.startAt, crossedOutBy: user.name })
        .from(services)
        .innerJoin(appointments, eq(appointments.id, services.appointmentId))
        .leftJoin(user, eq(user.id, services.crossedOutBy))
        .where(where)
        .orderBy(asc(services.recordedAt), asc(services.position));

    const byAppointment = new Map<string, AppointmentServices>();
    for (const { s, startAt, crossedOutBy } of rows) {
        const found = byAppointment.get(s.appointmentId) ?? { lines: [], totalCentavos: 0 };
        const recordedOn = clinicDate(s.recordedAt);
        found.lines.push({
            id: s.id,
            description: s.description,
            amountCentavos: s.amountCentavos,
            recordedAt: s.recordedAt.toISOString(),
            addedOn: recordedOn > clinicDate(startAt) ? recordedOn : null,
            crossedOut: s.crossedOutAt && { reason: s.crossedOutReason ?? '', by: crossedOutBy, at: s.crossedOutAt.toISOString() },
        });
        if (!s.crossedOutAt) found.totalCentavos += s.amountCentavos;
        byAppointment.set(s.appointmentId, found);
    }
    return byAppointment;
}
