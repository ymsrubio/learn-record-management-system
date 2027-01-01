import { Clock, TriangleAlert, WifiOff } from 'lucide-react';
import { clinicParts } from '@/lib/format';

export type Warnings = {
    overlaps: { appointmentId: string; patientName: string; startAt: string }[];
    outsideWorkingHours: boolean;
};

type Props = {
    warnings?: Warnings;
    // The check before saving did not get an answer.
    failed?: boolean;
    // The values warned about are not saved yet, so say that saving is still allowed.
    unsaved?: boolean;
    // What is still allowed, when it is not saving a form.
    stillAllowed?: string;
};

// Warnings never block saving (docs/design-brief.md section 7). Each overlap names the other Appointment.
// The box stays on the page while empty, because a screen reader only announces text added to a
// status that is already there. The negative margin cancels the parent's gap-4 meanwhile.
export function AppointmentWarnings({ warnings, failed = false, unsaved = false, stillAllowed = 'You can still save.' }: Props) {
    const overlaps = warnings?.overlaps ?? [];
    const canStillSave = unsaved && <span className="block text-sm font-normal text-foreground">{stillAllowed}</span>;
    return (
        <div className="flex flex-col gap-2 empty:-mt-4" role="status">
            {overlaps.length > 0 && (
                <div className="flex items-start gap-2 rounded-lg bg-warning-soft px-4 py-3 font-bold text-warning">
                    <TriangleAlert className="mt-1 size-[18px] shrink-0" aria-hidden />
                    <div className="min-w-0 break-words">
                        {overlaps.map((o) => (
                            <p key={o.appointmentId}>
                                Overlaps {clinicParts(o.startAt).time} · {o.patientName}
                            </p>
                        ))}
                        {canStillSave}
                    </div>
                </div>
            )}
            {warnings?.outsideWorkingHours && (
                <div className="flex items-start gap-2 rounded-lg bg-accent px-4 py-3 font-bold text-foreground">
                    <Clock className="mt-1 size-[18px] shrink-0" aria-hidden />
                    <div>
                        <p>Outside Working Hours</p>
                        {canStillSave}
                    </div>
                </div>
            )}
            {failed && (
                <p className="flex items-start gap-2 text-sm text-muted-foreground">
                    <WifiOff className="mt-px size-[18px] shrink-0" aria-hidden />
                    Couldn't check for overlaps.
                </p>
            )}
        </div>
    );
}
