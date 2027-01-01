import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { InferResponseType } from 'hono/client';
import { Link } from 'react-router';
import { MedicalAlerts } from '@/components/MedicalAlerts';
import { StatusActions } from '@/components/StatusActions';
import { Button } from '@/components/ui/button';
import type { api } from '@/lib/api';
import { dashboardQuery } from '@/lib/queries';
import { formatMinutes, minutesOf } from '@/lib/schedule';

type Summary = InferResponseType<typeof api.api.dashboard.$get>;
type Props = { appointment: Summary['todaysAppointments'][number]; patient: NonNullable<Summary['nextPatient']> };

const MINUTE_MS = 60_000;
const TICK_MS = 15_000;

function timeLeft(startAt: number, now: number): string {
    if (now >= startAt) return 'Now';
    const minutes = Math.ceil((startAt - now) / MINUTE_MS);
    const hours = Math.floor(minutes / 60);
    if (hours === 0) return `Next · in ${minutes} min`;
    return minutes % 60 === 0 ? `Next · in ${hours} hr` : `Next · in ${hours} hr ${minutes % 60} min`;
}

// Canvas `Main`: who is next and what to be careful about. Nothing here is cut short, because a
// hidden allergy is worse than a tall card.
export function NextPatientCard({ appointment: a, patient }: Props) {
    const [now, setNow] = useState(Date.now);
    const [open, setOpen] = useState(false);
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

    return (
        <section aria-labelledby="next-h" className="flex flex-col gap-4 rounded-xl bg-primary p-5 text-primary-foreground shadow-sm">
            <div className="flex flex-col gap-1">
                <p className="text-xs font-bold uppercase tracking-[0.08em] text-secondary">{timeLeft(startAt, now)}</p>
                <h2 id="next-h" className="text-2xl font-bold leading-[30px] wrap-anywhere">
                    {a.patientName}
                </h2>
                <p className="text-[15px] leading-[22px] text-secondary wrap-anywhere">
                    {formatMinutes(minutesOf(a.time))}
                    {a.reason && ` · ${a.reason}`}
                </p>
            </div>

            {/* The alerts take their text colour from the page, and this card's is white. */}
            <div className="text-foreground">
                <MedicalAlerts alerts={patient.alerts} pendingIntake={patient.pendingIntake} consentGivenOn={patient.consentGivenOn} />
            </div>

            <div className="flex flex-wrap gap-2">
                <Button asChild variant="secondary" className="h-12 flex-1 border-0 text-base font-bold text-primary md:flex-none">
                    <Link to={`/patients/${a.patientId}`}>Open Patient Record</Link>
                </Button>
                <Button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="h-12 bg-white/12 text-base hover:bg-white/20">
                    Actions
                </Button>
            </div>

            {open && (
                <div className="rounded-lg bg-card p-3 text-foreground">
                    <StatusActions appointment={a} onChanged={() => setOpen(false)} />
                </div>
            )}
        </section>
    );
}
