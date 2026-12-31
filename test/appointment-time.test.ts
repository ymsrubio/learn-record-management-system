import { describe, expect, it } from 'vitest';
import { appointmentDate, spokenTime, timeRange } from '../web/src/lib/appointment-time';

describe('Reading an Appointment time back', () => {
    it('gives the weekday with the date', () => {
        expect(appointmentDate('2026-09-29')).toMatch(/^Tue, 29 Sept? 2026$/);
    });

    it.each([
        ['16:30', 30, '4:30 – 5:00 PM'],
        ['08:00', 60, '8:00 – 9:00 AM'],
        ['11:45', 30, '11:45 AM – 12:15 PM'],
        ['23:45', 30, '11:45 PM – 12:15 AM'],
    ])('says AM or PM once when both ends share it (%s, %i minutes)', (time, minutes, text) => {
        expect(timeRange(time, minutes)).toBe(text);
    });

    it('names the day when it is not today', () => {
        expect(spokenTime('2026-10-02', '16:30', 30)).toMatch(/^Friday,? 2 Oct, 4:30 – 5:00 PM$/);
    });
});
