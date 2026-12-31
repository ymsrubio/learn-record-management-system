import { useQuery } from '@tanstack/react-query';
import { visibleRange } from '@/components/ScheduleGrid';
import { OUTSIDE_HOURS_FILL } from '@/components/ScheduleLegend';
import { appointmentDate, timeRange } from '@/lib/appointment-time';
import { dayTitle, formatMinutes, minutesOf, placeInLanes, weekdayOf } from '@/lib/schedule';
import { appointmentsRangeQuery, workingHoursQuery } from '@/lib/schedule-queries';
import { cn } from '@/lib/utils';

const HOUR_PX = 64;

type Draft = { date: string; time: string; durationMinutes: number; patientName: string | null };

// Canvas appointment-desktop: the day being booked, with the new Appointment drawn in it. It is a picture
// of the day and not the Schedule: nothing in it is a link, so a click can't lose what was typed.
// Cancelled Appointments are left out because they give their time back.
export function DayPreview({ date, time, durationMinutes, patientName }: Draft) {
    const day = useQuery(appointmentsRangeQuery(date, date));
    const workingHours = useQuery(workingHoursQuery);

    if (day.isError || workingHours.isError) {
        return <p className="rounded-lg bg-card p-5 text-sm text-muted-foreground shadow-sm">Couldn't load this day's Appointments.</p>;
    }
    if (!day.data || !workingHours.data) return <div aria-busy className="h-[480px] animate-pulse rounded-lg bg-card" />;

    const periods = workingHours.data.find((d) => d.weekday === weekdayOf(date))?.periods ?? [];
    const booked = day.data.filter((a) => a.status !== 'cancelled');
    const blocks = [
        ...booked.map((a) => ({ ...a, isNew: false })),
        ...(time ? [{ id: 'new', time, durationMinutes, patientName: patientName ?? 'this appointment', reason: null, isNew: true }] : []),
    ];
    // A closed day has no hours of its own, so it is drawn with the length of an ordinary one.
    const { from, to } = visibleRange(blocks, periods.length > 0 ? periods : [{ open: 8 * 60, close: 17 * 60 }]);
    const top = (minutes: number) => ((minutes - from) / 60) * HOUR_PX;
    const hourMarks = Array.from({ length: (to - from) / 60 }, (_, i) => from + i * 60);
    const placed = placeInLanes(blocks, (a) => ({ start: minutesOf(a.time), end: minutesOf(a.time) + a.durationMinutes }));

    return (
        <section aria-label={`Appointments on ${appointmentDate(date)}`} className="overflow-hidden rounded-lg bg-card shadow-sm">
            <div className="flex items-baseline justify-between px-5 py-4">
                <h2 className="font-bold">{dayTitle(date)}</h2>
                <span className="text-xs text-muted-foreground">
                    {periods.length === 0 && 'Closed · '}
                    {booked.length} {booked.length === 1 ? 'appointment' : 'appointments'}
                </span>
            </div>
            <div className="flex border-t border-border pt-2">
                <div aria-hidden className="relative w-14 shrink-0">
                    {hourMarks.map((m) => (
                        <span key={m} className="absolute right-2 -translate-y-2 whitespace-nowrap text-xs text-muted-foreground" style={{ top: top(m) }}>
                            {formatMinutes(m).replace(':00', '')}
                        </span>
                    ))}
                </div>
                <div className={cn('relative min-w-0 flex-1 overflow-hidden', OUTSIDE_HOURS_FILL)} style={{ height: top(to) }}>
                    {periods.map((p) => (
                        <div key={p.open} className="absolute inset-x-0 bg-card" style={{ top: top(p.open), height: top(p.close) - top(p.open) }} />
                    ))}
                    {hourMarks.map((m) => (
                        <div key={m} className="absolute inset-x-0 h-px bg-border" style={{ top: top(m) }} />
                    ))}
                    {placed.map(({ item, start, lane, lanes }) => {
                        const height = Math.max((item.durationMinutes / 60) * HOUR_PX, 20) - 2;
                        const text = [item.isNew ? `New: ${item.patientName}` : item.patientName, item.reason].filter(Boolean).join(' · ');
                        const range = timeRange(item.time, item.durationMinutes);
                        return (
                            <div
                                key={item.id}
                                title={`${range} · ${text}`}
                                style={{ top: top(start) + 1, height, left: `calc(${(lane / lanes) * 100}% + 4px)`, width: `calc(${100 / lanes}% - 8px)` }}
                                className={cn(
                                    'absolute flex flex-col justify-center overflow-hidden rounded-md px-2 text-xs leading-4',
                                    item.isNew ? 'z-10 border-2 border-dashed border-signal bg-card font-semibold text-signal' : 'bg-secondary',
                                )}
                            >
                                {height >= 44 ? (
                                    <>
                                        <strong className="truncate font-semibold">{range}</strong>
                                        <span className="truncate">{text}</span>
                                    </>
                                ) : (
                                    <span className="truncate">
                                        <strong className="font-semibold">{formatMinutes(start).slice(0, -3)}</strong> {text}
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
