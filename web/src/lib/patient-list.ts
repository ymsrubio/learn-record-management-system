import type { PatientHit } from '@/components/PatientRow';
import { clinicDateOf, formatDate } from './format';

// Which date a list shows per Patient. It follows the order, so the reason for a Patient's place is on screen.
export type DateShown = 'appointment' | 'added' | 'seen';

// The orders GET /api/patients accepts, as the "Order by" sheet lists them.
export const SORTS = [
    { id: 'name-asc', label: 'Name, A to Z', date: 'appointment' },
    { id: 'name-desc', label: 'Name, Z to A', date: 'appointment' },
    { id: 'added-desc', label: 'Newest added', date: 'added' },
    { id: 'added-asc', label: 'Oldest added', date: 'added' },
    { id: 'youngest', label: 'Youngest first', date: 'appointment' },
    { id: 'oldest', label: 'Oldest first', date: 'appointment' },
    { id: 'seen-desc', label: 'Seen most recently', date: 'seen' },
    { id: 'seen-asc', label: 'Not seen for longest', date: 'seen' },
] as const satisfies { id: string; label: string; date: DateShown }[];

export type Sort = (typeof SORTS)[number];
export type SortId = Sort['id'];

export type ListFilters = { sort: SortId; pendingIntake: boolean; notSeen: boolean; includeArchived: boolean };

export const sortById = (id: string | null): Sort => SORTS.find((s) => s.id === id) ?? SORTS[0];

const dateOf = (instant: string) => formatDate(clinicDateOf(instant));

const nextLine = (p: PatientHit) => (p.nextAppointmentAt ? `Next appointment ${dateOf(p.nextAppointmentAt)}` : null);

export function dateLine(p: PatientHit, shown: DateShown): string {
    if (shown === 'added' && p.addedAt) return `Added ${dateOf(p.addedAt)}`;
    if (shown === 'seen') return p.lastSeenAt ? `Last seen ${dateOf(p.lastSeenAt)}` : (nextLine(p) ?? 'Not seen yet');
    if (p.lastAppointmentAt) return `Last appointment ${dateOf(p.lastAppointmentAt)}`;
    return nextLine(p) ?? 'No appointments yet';
}

// 'Ángel' files under A, as the server orders it. Anything that is not a letter goes under #.
function letterOf(name: string) {
    const first = name.trim().normalize('NFD').charAt(0).toUpperCase();
    return /\p{L}/u.test(first) ? first : '#';
}

export function groupByLetter<T extends { fullName: string }>(patients: T[]) {
    const groups: { letter: string; patients: T[] }[] = [];
    for (const p of patients) {
        const letter = letterOf(p.fullName);
        const last = groups.at(-1);
        if (last?.letter === letter) last.patients.push(p);
        else groups.push({ letter, patients: [p] });
    }
    return groups;
}
