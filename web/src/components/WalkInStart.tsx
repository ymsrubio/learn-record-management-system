import { useQuery } from '@tanstack/react-query';
import { Clock } from 'lucide-react';
import { AppointmentWarnings } from '@/components/AppointmentWarnings';
import { api } from '@/lib/api';
import { appointmentDate } from '@/lib/appointment-time';
import { formatMinutes, minutesOf } from '@/lib/schedule';

const REFRESH_MS = 30_000;

// Canvas appointment-phone-walkin: when a Walk-in would start and who else is booked then. It asks again
// while the form is open, because "now" moves on. It only informs, so the form never waits for it.
export function WalkInStart() {
    const { data, isError } = useQuery({
        queryKey: ['appointments', 'walk-in'],
        queryFn: async () => {
            const res = await api.api.appointments['walk-in'].$get();
            if (!res.ok) throw new Error(`GET /api/appointments/walk-in failed with ${res.status}`);
            return res.json();
        },
        refetchInterval: REFRESH_MS,
        // The answer from an earlier Walk-in names a time that has passed.
        gcTime: 0,
        retry: 1,
        networkMode: 'always',
    });
    // An answer that could not be refreshed may be out of date, so it is not shown.
    const now = isError ? undefined : data;
    return (
        <>
            <div className="flex items-center gap-3 rounded-lg bg-secondary px-4 py-3">
                <Clock className="size-[22px] shrink-0 text-signal" aria-hidden />
                <p className="flex flex-col">
                    <span className="font-bold">Starts now{now && ` · ${formatMinutes(minutesOf(now.time))}`}</span>
                    <span className="text-sm text-muted-foreground">{now ? `${appointmentDate(now.date)} · ${now.durationMinutes} min` : '30 min'}</span>
                </p>
            </div>
            <AppointmentWarnings warnings={now?.warnings} failed={isError} unsaved stillAllowed="You can still start the walk-in." />
        </>
    );
}
