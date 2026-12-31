import { useLayoutEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { medicalLine, MedicalLine } from '@/components/MedicalLine';
import { OUTSIDE_HOURS_FILL, STATUS } from '@/components/ScheduleLegend';
import { freeTimes, type FreeTime } from '@/lib/free-time';
import { cn } from '@/lib/utils';
import { clinicMinutesNow, clinicToday, dayName, dayNumber, formatMinutes, minutesOf, placeInLanes } from '@/lib/schedule';

export type ScheduleAppointment = {
    id: string;
    patientName: string;
    date: string;
    time: string;
    durationMinutes: number;
    reason: string | null;
    status: 'scheduled' | 'completed' | 'cancelled' | 'no_show';
    medical: { alerts: string[]; pendingIntake: boolean };
};
export type Period = { open: number; close: number };

const HOUR_PX = 88;
const LINE_PX = 16;
const SLOT_MINUTES = 30;

// The visible hours are the clinic day (8:00 to 17:00) stretched to fit any Appointment outside it.
export function visibleRange(appointments: Pick<ScheduleAppointment, 'time' | 'durationMinutes'>[], periods: Period[]): { from: number; to: number } {
    const starts = [...periods.map((p) => p.open), ...appointments.map((a) => minutesOf(a.time))];
    const ends = [...periods.map((p) => p.close), ...appointments.map((a) => minutesOf(a.time) + a.durationMinutes)];
    return { from: Math.floor(Math.min(...starts) / 60) * 60, to: Math.ceil(Math.max(...ends) / 60) * 60 };
}

const px = (minutes: number, from: number) => ((minutes - from) / 60) * HOUR_PX;

function StatusMark({ status, labelClass }: { status: ScheduleAppointment['status']; labelClass: string }) {
    const { label, icon: Icon, color } = STATUS[status];
    const marked = status !== 'scheduled';
    return (
        <span className={cn('inline-flex shrink-0 items-center gap-1 text-xs font-bold', marked ? color : 'text-muted-foreground')}>
            {marked && <Icon className="size-3.5" aria-hidden />}
            <span className={labelClass}>{label}</span>
        </span>
    );
}

// The status icon and the name. The last word of the name goes on its own line when the whole name does
// not fit on one, so a long name always shows how it starts and how it ends.
// `lastLine` limits the width of the bottom line, where a Medical History icon may sit.
function WeekName({ appointment, lines, lastLine }: { appointment: ScheduleAppointment; lines: number; lastLine: string }) {
    const { icon: Icon, color } = STATUS[appointment.status];
    const icon = <Icon className={cn('mr-1 inline size-3 align-[-1px]', color)} aria-hidden />;
    const className = cn('font-semibold text-foreground', appointment.status === 'cancelled' && 'line-through');
    const words = appointment.patientName.split(' ');
    const startLines = Math.max(1, lines - 2);
    if (lines === 1 || words.length === 1) {
        return (
            <strong className={cn('truncate', lastLine, className)}>
                {icon}
                {appointment.patientName}
            </strong>
        );
    }
    return (
        <strong className={cn('flex flex-wrap gap-x-1', className)}>
            <span className={cn('max-w-full', startLines === 1 ? 'truncate' : 'line-clamp-1 [overflow-wrap:anywhere]')} style={{ WebkitLineClamp: startLines }}>
                {icon}
                {words.slice(0, -1).join(' ')}
            </span>
            <span className={cn('truncate', lastLine)}>{words.at(-1)}</span>
        </strong>
    );
}

function Block({ appointment, lane, lanes, from, week }: { appointment: ScheduleAppointment; lane: number; lanes: number; from: number; week: boolean }) {
    const { status } = appointment;
    const start = minutesOf(appointment.time);
    const end = start + appointment.durationMinutes;
    const height = Math.max((appointment.durationMinutes / 60) * HOUR_PX, 28);
    // How many lines of text fit. The name always gets one; the status comes before the reason.
    const lines = Math.floor((height - 4) / LINE_PX);
    const tall = lines >= 4;
    const marked = status !== 'scheduled';
    const medical = medicalLine(appointment.medical);
    const label = [
        `${formatMinutes(start)} to ${formatMinutes(end)}`,
        appointment.patientName,
        appointment.reason,
        STATUS[status].label,
        medical?.text,
    ]
        .filter(Boolean)
        .join(', ');
    // An alert takes the last line. Where that leaves no line for the reason or the status,
    // they move up beside the name.
    const crowded = medical !== null && lines <= 3;
    return (
        <Link
            to={`/appointments/${appointment.id}`}
            aria-label={label}
            title={label}
            style={{ top: px(start, from), height: height - 2, left: `calc(${(lane / lanes) * 100}% + 2px)`, width: `calc(${100 / lanes}% - 4px)` }}
            className={cn(
                '@container absolute z-10 flex flex-col justify-center overflow-hidden text-xs leading-4 shadow-sm',
                week && cn('rounded-md px-1 text-muted-foreground', STATUS[status].weekFill),
                !week && 'rounded-xl px-2 md:px-3',
                !week && status === 'scheduled' && 'bg-secondary text-foreground',
                !week && status === 'completed' && 'border border-border bg-card text-muted-foreground',
                !week && (status === 'no_show' || status === 'cancelled') && 'border border-dashed border-input bg-card text-muted-foreground',
            )}
        >
            {week ? (
                <>
                    <WeekName appointment={appointment} lines={lines} lastLine={medical ? 'max-w-[calc(100%-1rem)]' : 'max-w-full'} />
                    {lines >= 3 && appointment.reason && (
                        <span className={cn('hidden truncate md:block', medical && 'max-w-[calc(100%-1rem)]')}>{appointment.reason}</span>
                    )}
                    {medical && (
                        <span className="absolute bottom-1 right-1">
                            <MedicalLine {...medical} iconOnly />
                        </span>
                    )}
                </>
            ) : (
                <>
                    <span className="flex min-w-0 items-center justify-between gap-1">
                        <span className="min-w-0 truncate">
                            <strong className={cn('text-[13px] font-semibold leading-4 text-foreground', status === 'cancelled' && 'line-through')}>
                                {appointment.patientName}
                            </strong>
                            {crowded && lines === 2 && appointment.reason && ` · ${appointment.reason}`}
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                            {medical && lines === 1 && <MedicalLine {...medical} iconOnly />}
                            {marked && (lines === 1 || crowded) && <StatusMark status={status} labelClass="hidden @[200px]:inline" />}
                        </span>
                    </span>
                    {lines >= 3 && (
                        <span className="truncate">
                            {tall && `${formatMinutes(start)} · `}
                            {appointment.reason ?? ''}
                        </span>
                    )}
                    {lines >= 2 && !crowded && (
                        <span className="flex min-w-0 items-center gap-1.5">
                            {(marked || tall) && <StatusMark status={status} labelClass="hidden @[76px]:inline" />}
                            {lines === 2 && <span className="truncate">{appointment.reason ?? ''}</span>}
                        </span>
                    )}
                    {medical && lines >= 2 && <MedicalLine {...medical} maxLines={Math.max(1, lines - 3)} />}
                </>
            )}
        </Link>
    );
}

// Only the first half hour is a button, so tapping the label books the start of the free time. Below
// it, the grid's own half-hour buttons book the time under the finger.
function FreeBox({ free, from, onBook }: { free: FreeTime; from: number; onBook: () => void }) {
    return (
        <>
            <div
                aria-hidden
                className="pointer-events-none absolute inset-x-0.5 rounded-lg border-[1.5px] border-dashed border-input"
                style={{ top: px(free.start, from) + 2, height: px(free.end, from) - px(free.start, from) - 4 }}
            />
            <button
                type="button"
                aria-label={`Free from ${formatMinutes(free.start)} until ${formatMinutes(free.until)}, create appointment`}
                onClick={onBook}
                className="absolute inset-x-0.5 flex items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-muted-foreground hover:bg-accent/70 focus-visible:z-20"
                style={{ top: px(free.start, from), height: (SLOT_MINUTES / 60) * HOUR_PX }}
            >
                <Plus className="size-4" aria-hidden />
                <span className="bg-card">Free until {formatMinutes(free.until)}</span>
            </button>
        </>
    );
}

// One column per date, one row per hour. The column is dimmed, the open periods are painted white on
// top, and a button per half hour sits underneath the blocks so an empty slot can be tapped. The day view
// labels its free time. The week view scrolls sideways to focusDate when the days do not all fit.
export function ScheduleGrid({
    dates,
    focusDate,
    appointments,
    hours,
}: {
    dates: string[];
    focusDate: string;
    appointments: ScheduleAppointment[];
    hours: Record<number, Period[]>;
}) {
    const navigate = useNavigate();
    const today = clinicToday();
    const week = dates.length > 1;
    const periodsOf = (date: string) => hours[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? [];

    const { from, to } = useMemo(
        () => visibleRange(appointments, dates.flatMap(periodsOf)),
        [appointments, dates, hours],
    );
    const hourMarks = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60);
    const slots = Array.from({ length: (to - from) / SLOT_MINUTES }, (_, i) => from + i * SLOT_MINUTES);
    const total = ((to - from) / 60) * HOUR_PX;
    const nowMinutes = clinicMinutesNow();

    const days = dates.map((date) => {
        const dayAppointments = appointments.filter((a) => a.date === date);
        const placed = placeInLanes(dayAppointments, (a) => ({ start: minutesOf(a.time), end: minutesOf(a.time) + a.durationMinutes }));
        const notBefore = date < today ? Infinity : date === today ? Math.ceil(nowMinutes / SLOT_MINUTES) * SLOT_MINUTES : 0;
        return {
            date,
            periods: periodsOf(date),
            placed,
            free: week ? [] : freeTimes(periodsOf(date), dayAppointments, notBefore),
            lanes: Math.max(1, ...placed.map((p) => p.lanes)),
        };
    });
    const book = (date: string, m: number) =>
        navigate(`/appointments/new?date=${date}&time=${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

    const scroller = useRef<HTMLDivElement>(null);
    const hoursColumn = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const column = scroller.current?.querySelector(`[data-date="${focusDate}"]`);
        if (!week || !column || !hoursColumn.current) return;
        scroller.current!.scrollLeft += column.getBoundingClientRect().left - hoursColumn.current.getBoundingClientRect().right;
    }, [focusDate, week]);

    // --block is the narrowest a block gets in the week view, so names stay readable.
    return (
        <div ref={scroller} className={week ? 'isolate overflow-x-auto [--block:92px] md:[--block:84px]' : 'pt-2 [--block:0px]'}>
            <div className="flex w-fit min-w-full">
                <div ref={hoursColumn} className={cn('w-12 shrink-0 md:w-16', week && 'sticky left-0 z-30 bg-card pt-14')} aria-hidden>
                    <div className="relative" style={{ height: total }}>
                        {hourMarks.map((m) => (
                            <span key={m} className="absolute right-1.5 -translate-y-2 whitespace-nowrap text-xs text-muted-foreground md:right-2" style={{ top: px(m, from) }}>
                                {formatMinutes(m).replace(':00', '').replace(' ', ' ')}
                            </span>
                        ))}
                    </div>
                </div>
                <div className="grid flex-1" style={{ gridTemplateColumns: days.map((d) => `minmax(calc(${d.lanes} * var(--block)), 1fr)`).join(' ') }}>
                    {days.map(({ date, periods, placed, free }) => {
                        const closed = periods.length === 0;
                        return (
                            <section key={date} data-date={date} aria-label={`${dayName(date)} ${dayNumber(date)}`} className="min-w-0 border-l border-border first:border-l-0">
                                {week && (
                                    <div className={cn('sticky left-12 right-0 mx-auto flex h-14 w-11 flex-col items-center justify-center md:left-16', date === today && 'text-signal')}>
                                        <span className="text-xs text-muted-foreground">{dayName(date)}</span>
                                        <span
                                            className={cn(
                                                'flex size-8 items-center justify-center rounded-full text-base font-semibold',
                                                date === today && 'bg-primary text-primary-foreground',
                                            )}
                                        >
                                            {dayNumber(date)}
                                        </span>
                                    </div>
                                )}
                                <div
                                    className={cn('relative overflow-hidden', OUTSIDE_HOURS_FILL)}
                                    style={{ height: total }}
                                    data-closed={closed || undefined}
                                >
                                    {periods.map((p) => (
                                        <div
                                            key={p.open}
                                            data-open-hours
                                            className="absolute inset-x-0 bg-card"
                                            style={{ top: px(p.open, from), height: px(p.close, from) - px(p.open, from) }}
                                        />
                                    ))}
                                    {hourMarks.map((m) => (
                                        <div key={m} className="absolute inset-x-0 h-px bg-border" style={{ top: px(m, from) }} />
                                    ))}
                                    {closed && week && (
                                        <span className="absolute inset-x-0 top-3 text-center text-xs font-bold uppercase tracking-wider text-muted-foreground">Closed</span>
                                    )}
                                    {slots.filter((m) => !free.some((f) => f.start === m)).map((m) => (
                                        <button
                                            key={m}
                                            type="button"
                                            aria-label={`New appointment ${dayName(date)} ${dayNumber(date)}, ${formatMinutes(m)}`}
                                            onClick={() => book(date, m)}
                                            className="absolute inset-x-0 hover:bg-accent/70 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-ring"
                                            style={{ top: px(m, from), height: (SLOT_MINUTES / 60) * HOUR_PX }}
                                        />
                                    ))}
                                    {free.map((f) => (
                                        <FreeBox key={f.start} free={f} from={from} onBook={() => book(date, f.start)} />
                                    ))}
                                    {placed.map(({ item, lane, lanes }) => (
                                        <Block key={item.id} appointment={item} lane={lane} lanes={lanes} from={from} week={week} />
                                    ))}
                                    {date === today && nowMinutes >= from && nowMinutes <= to && (
                                        <div aria-label="Now" className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: px(nowMinutes, from) - 6 }}>
                                            <span className="size-3 rounded-full border-[3px] border-signal bg-background" />
                                            <span className="h-0.5 flex-1 bg-signal" />
                                        </div>
                                    )}
                                </div>
                            </section>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
