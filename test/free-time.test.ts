import { describe, expect, it } from 'vitest';
import { freeTimes } from '../web/src/lib/free-time';

const OPEN = [
    { open: 480, close: 720 },
    { open: 780, close: 1020 },
];
const at = (time: string, durationMinutes = 30, status = 'scheduled') => ({ time, durationMinutes, status });

describe('Free time on the Schedule', () => {
    it('offers the morning and the afternoon of an empty day, stopping for lunch', () => {
        expect(freeTimes(OPEN, [])).toEqual([
            { start: 480, end: 720, until: 720 },
            { start: 780, end: 1020, until: 1020 },
        ]);
    });

    it('offers nothing on a closed day, even with an Appointment on it', () => {
        expect(freeTimes([], [at('10:00')])).toEqual([]);
    });

    it('ends at the next Appointment and starts again when it is over', () => {
        expect(freeTimes(OPEN, [at('09:00', 45)])).toEqual([
            { start: 480, end: 540, until: 540 },
            { start: 585, end: 720, until: 720 },
            { start: 780, end: 1020, until: 1020 },
        ]);
    });

    it('waits for the last of several overlapping Appointments, in any order', () => {
        const day = [at('10:00', 30), at('09:00', 120), at('10:30', 60), at('13:00', 240)];
        expect(freeTimes(OPEN, day)).toEqual([
            { start: 480, end: 540, until: 540 },
            { start: 690, end: 720, until: 720 },
        ]);
    });

    it('is cut by an Appointment that runs through lunch or outside Working Hours', () => {
        expect(freeTimes(OPEN, [at('07:30', 60), at('11:30', 120), at('16:30', 60)])).toEqual([
            { start: 510, end: 690, until: 690 },
            { start: 810, end: 990, until: 990 },
        ]);
    });

    it('counts a cancelled Appointment as free, around its block, and a no-show or completed one as taken', () => {
        const day = [at('09:00', 30, 'cancelled'), at('11:00', 60, 'no_show'), at('13:00', 240, 'completed')];
        expect(freeTimes(OPEN, day)).toEqual([
            { start: 480, end: 540, until: 660 },
            { start: 570, end: 660, until: 660 },
        ]);
    });

    it('leaves out gaps shorter than half an hour', () => {
        expect(freeTimes(OPEN.slice(0, 1), [at('08:15', 220)])).toEqual([]);
        expect(freeTimes(OPEN.slice(0, 1), [at('08:30', 210)])).toEqual([{ start: 480, end: 510, until: 510 }]);
    });

    it('offers nothing before notBefore', () => {
        expect(freeTimes(OPEN, [at('11:00', 60)], 660)).toEqual([{ start: 780, end: 1020, until: 1020 }]);
        expect(freeTimes(OPEN, [], 840)).toEqual([{ start: 840, end: 1020, until: 1020 }]);
        expect(freeTimes(OPEN, [], Infinity)).toEqual([]);
    });
});
