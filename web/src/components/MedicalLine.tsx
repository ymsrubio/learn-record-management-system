import { Hourglass, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

type Medical = { alerts: string[]; pendingIntake: boolean };
type Line = { text: string; pending: boolean };

// The Medical History strip of the Patient Record cut down to one line, for places as small as a Schedule
// block: the same words in the same order. Null when the Intake is done and there is nothing to alert on.
export function medicalLine({ alerts, pendingIntake }: Medical): Line | null {
    if (alerts.length > 0) return { text: alerts.join(' · '), pending: false };
    return pendingIntake ? { text: 'No Medical History yet', pending: true } : null;
}

export function MedicalLine({ text, pending, iconOnly = false, maxLines = 1 }: Line & { iconOnly?: boolean; maxLines?: number }) {
    const Icon = pending ? Hourglass : TriangleAlert;
    return (
        <span className="flex min-w-0 shrink-0 items-start gap-1 font-bold text-warning">
            <Icon className="mt-px size-3.5 shrink-0" aria-hidden />
            {!iconOnly && (
                <span className={cn('min-w-0', maxLines === 1 ? 'truncate' : 'line-clamp-1 wrap-anywhere')} style={{ WebkitLineClamp: maxLines }}>
                    {text}
                </span>
            )}
        </span>
    );
}
