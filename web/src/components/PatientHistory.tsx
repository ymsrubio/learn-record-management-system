import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { clinicDateOf } from '@/lib/format';

const RECENT = 3;
const yearOf = (instant: string) => clinicDateOf(instant).slice(0, 4);

type Dated = { id: string; startAt: string };

// The History list, newest first (canvas record-phone). Older Appointments start folded. Everything still
// to come stays in view and is not counted, so upcoming Appointments never push the last few out of sight.
export function PatientHistory<A extends Dated>({ timeline, children }: { timeline: A[]; children: (appointment: A) => ReactNode }) {
    const [open, setOpen] = useState(false);
    const panelId = useId();

    const now = Date.now();
    const upcoming = timeline.filter((a) => Date.parse(a.startAt) > now).length;
    const shown = timeline.slice(0, upcoming + RECENT);
    const older = timeline.slice(upcoming + RECENT);

    return (
        <>
            {shown.map(children)}
            {older.length > 0 && (
                <>
                    <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={panelId}
                        onClick={() => setOpen(!open)}
                        className="flex min-h-11 items-center justify-center gap-1.5 rounded-full font-bold text-signal hover:bg-accent"
                    >
                        {open ? 'Hide' : 'Show'} {older.length} older ({yearSpan(older)})
                        <ChevronDown className={`size-[18px] shrink-0 ${open ? 'rotate-180' : ''}`} aria-hidden />
                    </button>
                    <div id={panelId} className={open ? 'flex flex-col gap-2' : 'hidden'}>
                        {older.map(children)}
                    </div>
                </>
            )}
        </>
    );
}

// Newest first in, so the last one is the earliest: '2016 – 2018', or '2018' for a single year.
function yearSpan(appointments: Dated[]) {
    const from = yearOf(appointments[appointments.length - 1].startAt);
    const to = yearOf(appointments[0].startAt);
    return from === to ? from : `${from} – ${to}`;
}

export function historySummary(timeline: Dated[]) {
    if (timeline.length === 0) return 'None yet';
    const count = timeline.length === 1 ? '1 Appointment' : `${timeline.length} Appointments`;
    const since = yearOf(timeline[timeline.length - 1].startAt);
    return since < yearOf(new Date().toISOString()) ? `${count} since ${since}` : count;
}

// The year, when it is not this year. A day and month alone are only clear for this year's Appointments.
export function otherYear(instant: string) {
    const year = yearOf(instant);
    return year === yearOf(new Date().toISOString()) ? null : year;
}
