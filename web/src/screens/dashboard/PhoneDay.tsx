import { useId, useState } from 'react';
import { Link } from 'react-router';
import { ChevronDown } from 'lucide-react';
import { AppointmentSheet } from '@/components/AppointmentSheet';
import { NextPatientCard } from '@/components/NextPatientCard';
import { dayName, dayNumber, formatMinutes, minutesOf } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { earlierLabel, plural, readDay, type Item, type Summary } from './day';
import { DoneRing, NextDays, OpenDay, PendingIntakeRow, StatusBadge } from './parts';

// Canvas `Main`. One column: who is next, the rest of the day, then what needs attention.
export function PhoneDay({ data }: { data: Summary }) {
    const { next, later, earlier, overdue, done, total } = readDay(data);
    const [openId, setOpenId] = useState<string | null>(null);
    const [showEarlier, setShowEarlier] = useState(false);
    const earlierId = useId();
    const needsStatus = [...data.needsStatusUpdate, ...overdue];
    const opened = [...data.todaysAppointments, ...data.needsStatusUpdate].find((a) => a.id === openId);

    return (
        <>
            {next && <NextPatientCard key={next.id} appointment={next} done={done} total={total} onActions={() => setOpenId(next.id)} />}
            {!next && total === 0 && <OpenDay workingHours={data.workingHours} />}
            {!next && total > 0 && (
                <section aria-label="Today" className="flex items-center gap-4 rounded-xl bg-primary p-5 text-primary-foreground shadow-sm">
                    <DoneRing done={done} total={total} />
                    <p className="font-semibold">
                        {done === total ? 'Every appointment has a status.' : `${plural(total - done, 'appointment still needs', 'appointments still need')} a status.`}
                    </p>
                </section>
            )}

            {(later.length > 0 || earlier.length > 0) && (
                <section aria-labelledby="later-h" className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                        <h2 id="later-h" className="text-xl font-bold">
                            {later.length > 0 ? 'Later today' : 'Today'}
                        </h2>
                        <Link to="/schedule" className="flex min-h-11 items-center text-sm font-bold text-signal">
                            See schedule
                        </Link>
                    </div>
                    {later.length > 0 && <Rows items={later} onOpen={setOpenId} />}
                    {earlier.length > 0 && (
                        <>
                            <button
                                type="button"
                                aria-expanded={showEarlier}
                                aria-controls={earlierId}
                                onClick={() => setShowEarlier(!showEarlier)}
                                className="flex min-h-11 items-center justify-center gap-1.5 text-sm text-muted-foreground"
                            >
                                {earlierLabel(earlier)}
                                <ChevronDown className={cn('size-4 shrink-0', showEarlier && 'rotate-180')} aria-hidden />
                            </button>
                            <div id={earlierId} hidden={!showEarlier}>
                                <Rows items={earlier} onOpen={setOpenId} />
                            </div>
                        </>
                    )}
                </section>
            )}

            <Attention needsStatus={needsStatus} pendingIntake={data.pendingIntake} today={data.today} onOpen={setOpenId} />

            <section aria-labelledby="week-h" className="flex flex-col gap-3">
                <h2 id="week-h" className="text-xl font-bold">
                    Next 7 days
                </h2>
                <NextDays days={data.nextDays} />
            </section>

            {opened && <AppointmentSheet key={opened.id} appointment={opened} today={data.today} onClose={() => setOpenId(null)} />}
        </>
    );
}

function Rows({ items, onOpen, withDate = false }: { items: Item[]; onOpen: (id: string) => void; withDate?: boolean }) {
    return (
        <ul className="flex flex-col gap-3">
            {items.map((a) => (
                <li key={a.id}>
                    <button type="button" aria-haspopup="dialog" onClick={() => onOpen(a.id)} className="flex w-full items-center gap-4 text-left">
                        <span className="w-16 shrink-0 whitespace-nowrap text-sm font-semibold text-muted-foreground">
                            {withDate && <span className="block">{`${dayName(a.date)} ${dayNumber(a.date)}`}</span>}
                            {formatMinutes(minutesOf(a.time))}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col items-start rounded-lg bg-card px-[18px] py-3.5 shadow-sm">
                            <span className={cn('font-bold wrap-anywhere', a.status === 'cancelled' && 'line-through')}>{a.patientName}</span>
                            {(a.reason || a.patient.pendingIntake) && (
                                <span className="text-sm text-muted-foreground wrap-anywhere">
                                    {a.reason}
                                    {a.reason && a.patient.pendingIntake && ' · '}
                                    {a.patient.pendingIntake && <span className="font-bold text-warning">Intake needed</span>}
                                </span>
                            )}
                            {a.status !== 'scheduled' && <StatusBadge status={a.status} className="mt-1" />}
                        </span>
                    </button>
                </li>
            ))}
        </ul>
    );
}

type AttentionProps = { needsStatus: Item[]; pendingIntake: Summary['pendingIntake']; today: string; onOpen: (id: string) => void };

// The two counts. Tapping one opens its list right under them.
function Attention({ needsStatus, pendingIntake, today, onOpen }: AttentionProps) {
    const [shown, setShown] = useState<'status' | 'intake' | null>(null);
    const listId = useId();
    const tiles = [
        { key: 'status', count: needsStatus.length, label: needsStatus.length === 1 ? 'Needs a status' : 'Need a status', className: 'bg-card' },
        { key: 'intake', count: pendingIntake.length, label: pendingIntake.length === 1 ? 'Needs Intake' : 'Need Intake', className: 'bg-primary text-primary-foreground' },
    ] as const;
    const visible = tiles.filter((t) => t.count > 0);
    const open = visible.find((t) => t.key === shown)?.key;
    if (visible.length === 0) return null;

    return (
        <section aria-label="Needs attention" className="flex flex-col gap-3">
            <div className={cn('grid gap-3', visible.length === 2 && 'grid-cols-2')}>
                {visible.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        aria-expanded={open === t.key}
                        aria-controls={listId}
                        onClick={() => setShown(open === t.key ? null : t.key)}
                        className={cn('flex items-end justify-between gap-2 rounded-xl p-[18px] text-left shadow-sm', t.className)}
                    >
                        <span>
                            <span className="block text-[32px] font-bold leading-[38px]">{t.count}</span>
                            <span className="block text-sm opacity-80">{t.label}</span>
                        </span>
                        <ChevronDown className={cn('size-5 shrink-0', open === t.key && 'rotate-180')} aria-hidden />
                    </button>
                ))}
            </div>
            <div id={listId}>
                {open === 'status' && <Rows items={needsStatus} onOpen={onOpen} withDate />}
                {open === 'intake' && (
                    <ul className="divide-y rounded-lg bg-card shadow-sm">
                        {pendingIntake.map((p) => (
                            <PendingIntakeRow key={p.id} patient={p} today={today} />
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}
