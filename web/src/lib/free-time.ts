import { minutesOf } from './schedule';

type Range = { start: number; end: number };
type Busy = { time: string; durationMinutes: number; status: string };

// A stretch the Schedule can offer for booking. `until` is when the clinic next stops being free. It
// is later than `end` when a cancelled Appointment, which is still drawn, sits in the free time.
export type FreeTime = Range & { until: number };

const MIN_FREE_MINUTES = 30;

function without(range: Range, cuts: Range[]): Range[] {
    const left: Range[] = [];
    let start = range.start;
    for (const cut of [...cuts].sort((a, b) => a.start - b.start)) {
        if (cut.end <= start || cut.start >= range.end) continue;
        if (cut.start > start) left.push({ start, end: cut.start });
        start = Math.max(start, cut.end);
    }
    if (start < range.end) left.push({ start, end: range.end });
    return left;
}

// Free time in one day: the open periods minus the Appointments, from `notBefore` on. Only a cancelled
// Appointment gives its time back, the same rule the API uses for overlap warnings.
export function freeTimes(periods: { open: number; close: number }[], appointments: Busy[], notBefore = 0): FreeTime[] {
    const range = (a: Busy) => ({ start: minutesOf(a.time), end: minutesOf(a.time) + a.durationMinutes });
    const taken = appointments.filter((a) => a.status !== 'cancelled').map(range);
    const cancelled = appointments.filter((a) => a.status === 'cancelled').map(range);
    return periods
        .map((p) => ({ start: Math.max(p.open, notBefore), end: p.close }))
        .flatMap((open) => without(open, taken))
        .flatMap((free) => without(free, cancelled).map((gap) => ({ ...gap, until: free.end })))
        .filter((gap) => gap.end - gap.start >= MIN_FREE_MINUTES);
}
