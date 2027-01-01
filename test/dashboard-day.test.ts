import { describe, expect, it } from 'vitest';
import { earlierLabel, readDay, type Item } from '../web/src/screens/dashboard/day';

const item = (id: string, status: Item['status'], ended: boolean, patientId = id) => ({ id, status, ended, patientId }) as Item;
const OPEN = [{ open: 480, close: 720 }];
const read = (todaysAppointments: Item[], nextAppointmentId: string | null = null, workingHours = OPEN) => readDay({ todaysAppointments, nextAppointmentId, workingHours });
const ids = (items: Item[]) => items.map((a) => a.id);

describe('reading the day on the Dashboard', () => {
    it('puts every Appointment in exactly one group', () => {
        const day = read(
            [
                item('done', 'completed', true),
                item('missed', 'no_show', true),
                item('forgotten', 'scheduled', true),
                item('cancelled-early', 'cancelled', true),
                item('next', 'scheduled', false),
                item('done-ahead', 'completed', false),
                item('cancelled-later', 'cancelled', false),
                item('later', 'scheduled', false),
            ],
            'next',
        );
        expect(day.next?.id).toBe('next');
        expect(ids(day.earlier)).toEqual(['done', 'missed', 'cancelled-early', 'done-ahead']);
        expect(ids(day.overdue)).toEqual(['forgotten']);
        expect(ids(day.later)).toEqual(['cancelled-later', 'later']);
        expect([day.done, day.total]).toEqual([3, 6]);
        expect(day.headline).toBe('2 patients left today');
        expect(earlierLabel(day.earlier)).toBe('4 earlier today · 2 Completed, 1 No-show, 1 Cancelled');
    });

    it('counts a Patient with two Appointments once', () => {
        expect(read([item('a', 'scheduled', false, 'ana'), item('b', 'scheduled', false, 'ana')], 'a').headline).toBe('1 patient left today');
    });

    it('says the day is over, and does not call it done while a status is missing', () => {
        expect(read([item('a', 'completed', true), item('b', 'no_show', true)]).headline).toBe('All done for today');
        expect(read([item('a', 'completed', true), item('b', 'scheduled', true)]).headline).toBe('No more patients today');
    });

    it('says whether an empty day is open or closed', () => {
        expect(read([]).headline).toBe('Today is open');
        expect(read([item('a', 'cancelled', false)]).headline).toBe('Today is open');
        expect(read([], null, []).headline).toBe('Closed today');
    });
});
