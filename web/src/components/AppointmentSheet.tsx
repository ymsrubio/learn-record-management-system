import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { ChevronRight, FileText, Phone, X } from 'lucide-react';
import { MedicalAlerts } from '@/components/MedicalAlerts';
import { StatusActions } from '@/components/StatusActions';
import { telHref } from '@/lib/format';
import { dayTitle, formatMinutes, minutesOf } from '@/lib/schedule';
import type { Item } from '@/screens/dashboard/day';
import { StatusBadge } from '@/screens/dashboard/parts';

// Canvas `dashboard-phone-appointment`: everything about one Appointment, from the bottom of the phone.
// A native <dialog> keeps the page behind it out of reach and closes on Escape by itself.
export function AppointmentSheet({ appointment: a, today, onClose }: { appointment: Item; today: string; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const el = dialog.current!;
        el.showModal();
        return () => el.close();
    }, []);

    const start = minutesOf(a.time);
    const row = 'flex min-h-12 items-center gap-3 px-3';
    return (
        <dialog
            ref={dialog}
            aria-labelledby="sheet-h"
            onCancel={onClose}
            // The backdrop belongs to the dialog itself; anything inside it has another target.
            onClick={(event) => event.target === event.currentTarget && onClose()}
            className="fixed inset-x-0 bottom-0 top-auto mx-auto max-h-[92dvh] w-full max-w-[480px] overflow-y-auto rounded-t-xl bg-card text-foreground shadow-md backdrop:bg-[rgba(16,24,40,0.45)]"
        >
            <div className="flex flex-col gap-4 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-4">
                <div className="flex items-start gap-3">
                    <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                            {a.date === today ? 'Today' : dayTitle(a.date)} · {formatMinutes(start)} – {formatMinutes((start + a.durationMinutes) % 1440)}
                        </p>
                        <h2 id="sheet-h" className="text-xl font-bold leading-7 wrap-anywhere">
                            {a.patientName}
                        </h2>
                        {a.reason && <p className="wrap-anywhere">{a.reason}</p>}
                        <StatusBadge status={a.status} />
                    </div>
                    <button type="button" aria-label="Close" onClick={onClose} className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent">
                        <X className="size-[22px]" aria-hidden />
                    </button>
                </div>

                <MedicalAlerts alerts={a.patient.alerts} pendingIntake={a.patient.pendingIntake} consentGivenOn={a.patient.consentGivenOn} />

                <div className="divide-y rounded-md border">
                    {a.patient.mobilePhone && (
                        <a href={telHref(a.patient.mobilePhone)} aria-label={`Call ${a.patientName}, ${a.patient.mobilePhone}`} className={`${row} font-bold text-signal`}>
                            <Phone className="size-[18px]" aria-hidden />
                            {a.patient.mobilePhone}
                        </a>
                    )}
                    <Link to={`/patients/${a.patientId}`} className={row}>
                        <FileText className="size-[18px] text-muted-foreground" aria-hidden />
                        <span className="flex-1">Open Patient Record</span>
                        <ChevronRight className="size-[18px] text-muted-foreground" aria-hidden />
                    </Link>
                </div>

                <StatusActions appointment={a} onChanged={onClose} />
            </div>
        </dialog>
    );
}
