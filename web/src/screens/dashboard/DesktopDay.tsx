import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronRight, Phone } from 'lucide-react';
import { MedicalAlerts } from '@/components/MedicalAlerts';
import { StatusActions } from '@/components/StatusActions';
import { telHref } from '@/lib/format';
import { formatMinutes, minutesOf } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { readDay, shortDay, type Item, type Summary } from './day';
import { NextDays, OpenDay, PendingIntakeBadge, PendingIntakeRow, StatusBadge } from './parts';
import { useTimeLeft } from './useTimeLeft';

const columns = 'grid grid-cols-[80px_minmax(0,1fr)_108px_18px] gap-3';

// Canvas `dashboard-desktop`. The whole day on the left, what needs attention on the right.
export function DesktopDay({ data }: { data: Summary }) {
    const { next, overdue, total } = readDay(data);
    const needsStatus = [...data.needsStatusUpdate, ...overdue];
    return (
        <div className="grid grid-cols-[minmax(0,1fr)_352px] items-start gap-6">
            <div className="flex flex-col gap-6">
                {total === 0 && <OpenDay workingHours={data.workingHours} />}
                {data.todaysAppointments.length > 0 && (
                    <Card
                        title="Today's appointments"
                        count={total}
                        aside={
                            <Link to="/schedule" className="flex min-h-11 items-center text-sm font-semibold text-signal">
                                Open Schedule
                            </Link>
                        }
                    >
                        <ul className="divide-y border-t">
                            {data.todaysAppointments.map((a) => (a === next ? <NextRow key={a.id} appointment={a} /> : <Row key={a.id} appointment={a} />))}
                        </ul>
                    </Card>
                )}
            </div>

            <div className="flex flex-col gap-6">
                {needsStatus.length > 0 && (
                    <Card title="Needs a status update" count={needsStatus.length} note="Earlier appointments still marked Scheduled.">
                        <ul className="divide-y border-t">
                            {needsStatus.map((a) => (
                                <li key={a.id}>
                                    <Link to={`/appointments/${a.id}`} className="flex min-h-14 items-center gap-3 px-5 py-2.5 hover:bg-muted">
                                        <span className="min-w-0 flex-1">
                                            <span className="block text-sm font-semibold wrap-anywhere">{a.patientName}</span>
                                            <span className="block text-xs text-muted-foreground wrap-anywhere">
                                                {a.date === data.today ? 'Today' : shortDay(a.date)} · {formatMinutes(minutesOf(a.time))}
                                                {a.reason && ` · ${a.reason}`}
                                            </span>
                                        </span>
                                        <span className="text-sm font-semibold text-signal">Update</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}
                {data.pendingIntake.length > 0 && (
                    <Card title="Pending Intake" count={data.pendingIntake.length}>
                        <ul className="divide-y border-t">
                            {data.pendingIntake.map((p) => (
                                <PendingIntakeRow key={p.id} patient={p} today={data.today} />
                            ))}
                        </ul>
                    </Card>
                )}
                <Card title="Next 7 days">
                    <div className="px-5 pb-4">
                        <NextDays days={data.nextDays} boxed />
                    </div>
                </Card>
            </div>
        </div>
    );
}

function Card({ title, count, note, aside, children }: { title: string; count?: number; note?: string; aside?: ReactNode; children: ReactNode }) {
    return (
        <section aria-label={title} className="overflow-hidden rounded-lg bg-card shadow-sm">
            <div className="flex min-h-14 items-center justify-between px-5 py-3">
                <div>
                    <h2 className="font-bold">
                        {title}
                        {count !== undefined && <span className="font-medium text-muted-foreground"> · {count}</span>}
                    </h2>
                    {note && <p className="text-xs text-muted-foreground">{note}</p>}
                </div>
                {aside}
            </div>
            {children}
        </section>
    );
}

function Row({ appointment: a }: { appointment: Item }) {
    return (
        <li>
            <Link to={`/appointments/${a.id}`} className={cn(columns, 'min-h-14 items-center px-5 py-2 text-sm hover:bg-muted')}>
                <span className="font-semibold text-muted-foreground">{formatMinutes(minutesOf(a.time))}</span>
                <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0">
                        <span className={cn('block font-semibold wrap-anywhere', a.status === 'cancelled' && 'line-through')}>{a.patientName}</span>
                        {a.reason && <span className="block text-muted-foreground wrap-anywhere">{a.reason}</span>}
                    </span>
                    {a.patient.pendingIntake && <PendingIntakeBadge />}
                </span>
                <span>
                    <StatusBadge status={a.status} />
                </span>
                <ChevronRight className="size-[18px] text-muted-foreground" aria-hidden />
            </Link>
        </li>
    );
}

function NextRow({ appointment: a }: { appointment: Item }) {
    const left = useTimeLeft(a);
    const phone = a.patient.mobilePhone;
    const start = minutesOf(a.time);
    const about = [a.reason, left, `until ${formatMinutes((start + a.durationMinutes) % 1440)}`].filter(Boolean).join(' · ');
    return (
        <li className={cn(columns, 'bg-secondary px-5 py-4')}>
            <span className="text-sm font-semibold text-signal">
                <span className="block text-[11px] uppercase leading-4 tracking-[0.06em]">{left ? 'Next' : 'Now'}</span>
                {formatMinutes(start)}
            </span>
            <span className="min-w-0">
                <Link to={`/patients/${a.patientId}`} className="block font-bold wrap-anywhere hover:underline">
                    {a.patientName}
                </Link>
                <span className="block text-sm text-muted-foreground wrap-anywhere">{about}</span>
            </span>
            <span>
                <StatusBadge status={a.status} className="bg-card" />
            </span>
            <div className="col-span-3 col-start-2 flex flex-col gap-3">
                <MedicalAlerts alerts={a.patient.alerts} pendingIntake={a.patient.pendingIntake} consentGivenOn={a.patient.consentGivenOn} />
                <div className="flex items-start justify-between gap-3">
                    <div className="w-full max-w-[320px]">
                        <StatusActions appointment={a} onChanged={() => {}} />
                    </div>
                    {phone && (
                        <a
                            href={telHref(phone)}
                            title={phone}
                            aria-label={`Call ${a.patientName}, ${phone}`}
                            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-input bg-card text-primary"
                        >
                            <Phone className="size-[18px]" aria-hidden />
                        </a>
                    )}
                </div>
            </div>
        </li>
    );
}
