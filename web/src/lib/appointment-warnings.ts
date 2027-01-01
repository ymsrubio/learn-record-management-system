import { queryOptions, useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useDebounced } from './useDebounced';

type Times = { date: string; time: string; durationMinutes: number; excludeId?: string };

const warningsQuery = ({ date, time, durationMinutes, excludeId }: Times) =>
    queryOptions({
        queryKey: ['appointments', 'warnings', date, time, durationMinutes, excludeId ?? null],
        queryFn: async () => {
            const res = await api.api.appointments.warnings.$get({
                query: { date, time, durationMinutes: String(durationMinutes), excludeId },
            });
            if (!res.ok) throw new Error(`GET /api/appointments/warnings failed with ${res.status}`);
            return (await res.json()).warnings;
        },
        // The Dentist is on the phone: report a failure after about a second, and when the device is
        // offline too (by default the query would wait silently, which looks like "no overlap").
        retry: 1,
        networkMode: 'always',
        refetchOnReconnect: true,
    });

// The warnings for the values in the form right now. The values are the query's key, so each answer
// is stored under the time it was asked for: a slow answer for an old time cannot show for a newer
// one. No request goes out until typing pauses.
export function useAppointmentWarnings(times: Times, enabled: boolean) {
    const typed = `${times.date} ${times.time} ${times.durationMinutes}`;
    const settled = useDebounced(typed) === typed;
    const { data, isError } = useQuery({
        ...warningsQuery(times),
        enabled: enabled && settled && times.date !== '' && times.time !== '',
    });
    return { warnings: data, failed: isError };
}
