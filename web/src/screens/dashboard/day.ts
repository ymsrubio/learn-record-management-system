import type { InferResponseType } from 'hono/client';
import type { api } from '../../lib/api';
import { dayName, dayTitle } from '../../lib/schedule';

export type Summary = InferResponseType<typeof api.api.dashboard.$get>;
export type Item = Summary['todaysAppointments'][number];

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// 'Fri 8 Jan'
export const shortDay = (date: string) => dayTitle(date).replace(/^\S+/, dayName(date));

// Splits today's Appointments the way the Dentist reads the day. Each one lands in exactly one group,
// so none can go missing from the phone's shorter Dashboard.
export function readDay(data: Pick<Summary, 'todaysAppointments' | 'nextAppointmentId' | 'workingHours'>) {
    const today = data.todaysAppointments;
    const next = today.find((a) => a.id === data.nextAppointmentId);
    const later: Item[] = [];
    const earlier: Item[] = [];
    // Over, but nobody said how it went. Never folded away.
    const overdue: Item[] = [];
    for (const a of today) {
        if (a === next) continue;
        if (a.status === 'completed' || a.status === 'no_show') earlier.push(a);
        else if (!a.ended) later.push(a);
        else if (a.status === 'scheduled') overdue.push(a);
        else earlier.push(a);
    }

    const booked = today.filter((a) => a.status !== 'cancelled');
    const done = booked.filter((a) => a.status !== 'scheduled').length;
    const patientsLeft = new Set([next, ...later].filter((a) => a?.status === 'scheduled').map((a) => a?.patientId)).size;

    let headline: string;
    if (patientsLeft > 0) headline = `${plural(patientsLeft, 'patient', 'patients')} left today`;
    else if (booked.length === 0) headline = data.workingHours.length > 0 ? 'Today is open' : 'Closed today';
    else headline = done === booked.length ? 'All done for today' : 'No more patients today';

    return { next, later, earlier, overdue, done, total: booked.length, headline };
}

const COUNTED = [
    ['completed', 'Completed'],
    ['no_show', 'No-show'],
    ['cancelled', 'Cancelled'],
] as const;

// "3 earlier today · 2 Completed, 1 No-show"
export function earlierLabel(earlier: Item[]): string {
    const parts = COUNTED.flatMap(([status, label]) => {
        const n = earlier.filter((a) => a.status === status).length;
        return n > 0 ? [`${n} ${label}`] : [];
    });
    return `${earlier.length} earlier today · ${parts.join(', ')}`;
}

export function greeting(minutes: number): string {
    if (minutes < 12 * 60) return 'Good morning';
    return minutes < 18 * 60 ? 'Good afternoon' : 'Good evening';
}
