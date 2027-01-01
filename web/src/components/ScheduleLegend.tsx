import { Calendar, Check, UserX, X, type LucideIcon } from 'lucide-react';

type Status = 'scheduled' | 'completed' | 'cancelled' | 'no_show';

// How each status looks on the Schedule. The blocks and the legend both read this table.
export const STATUS: Record<Status, { label: string; icon: LucideIcon; color: string; weekFill: string }> = {
    scheduled: { label: 'Scheduled', icon: Calendar, color: 'text-signal', weekFill: 'bg-secondary' },
    completed: { label: 'Completed', icon: Check, color: 'text-success', weekFill: 'bg-success-soft' },
    no_show: { label: 'No-show', icon: UserX, color: 'text-warning', weekFill: 'bg-warning-soft' },
    cancelled: { label: 'Cancelled', icon: X, color: 'text-destructive', weekFill: 'border border-dashed border-input bg-card' },
};

export const OUTSIDE_HOURS_FILL = 'bg-[#e9ebef]';

export function ScheduleLegend() {
    return (
        <ul aria-label="Legend" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs leading-4 text-muted-foreground">
            {Object.values(STATUS).map(({ label, icon: Icon, color }) => (
                <li key={label} className="inline-flex items-center gap-1">
                    <Icon className={`size-3 ${color}`} aria-hidden />
                    {label}
                </li>
            ))}
            <li className="inline-flex items-center gap-1.5">
                <span aria-hidden className={`size-3.5 rounded-[3px] border ${OUTSIDE_HOURS_FILL}`} />
                Outside Working Hours
            </li>
        </ul>
    );
}
