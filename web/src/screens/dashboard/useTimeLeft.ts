import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { dashboardQuery } from '@/lib/queries';
import type { Item } from './day';

const MINUTE_MS = 60_000;
const TICK_MS = 15_000;

// 'in 20 min', or null once the Appointment has started.
function timeLeft(startAt: number, now: number): string | null {
    if (now >= startAt) return null;
    const minutes = Math.ceil((startAt - now) / MINUTE_MS);
    const hours = Math.floor(minutes / 60);
    if (hours === 0) return `in ${minutes} min`;
    return minutes % 60 === 0 ? `in ${hours} hr` : `in ${hours} hr ${minutes % 60} min`;
}

export function useTimeLeft(a: Item): string | null {
    const [now, setNow] = useState(Date.now);
    const client = useQueryClient();

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), TICK_MS);
        return () => clearInterval(timer);
    }, []);

    // The Worker decides who is next, and that changes when this Appointment ends. Ask again then, or
    // a screen left open would keep showing this Patient's alerts for the one after.
    const startAt = Date.parse(a.startAt);
    const ended = now >= startAt + a.durationMinutes * MINUTE_MS;
    useEffect(() => {
        if (ended) void client.invalidateQueries({ queryKey: dashboardQuery.queryKey }, { cancelRefetch: false });
    }, [ended, now, client]);

    return timeLeft(startAt, now);
}
