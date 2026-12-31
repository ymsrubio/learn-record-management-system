import { Link } from 'react-router';
import { Plus } from 'lucide-react';
import { CallButton } from './CallButton';
import { ageAndBirthdate, appointmentLine, matchReason, PatientBadges, type PatientHit } from './PatientRow';

// The Patient whose phone number was typed in full, so a caller can be confirmed at a glance.
export function ExactMatchCard({ patient: p }: { patient: PatientHit }) {
    const detail = [ageAndBirthdate(p), matchReason(p)].filter(Boolean);
    return (
        <section aria-label="Exact match" className="flex flex-col gap-4 rounded-xl bg-primary p-5 text-primary-foreground">
            <div className="flex items-center gap-3">
                <Link to={`/patients/${p.id}`} className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-secondary">Exact match</p>
                    <p className="break-words text-[22px] font-bold leading-7">{p.fullName}</p>
                    {detail.length > 0 && <p className="text-sm text-secondary">{detail.join(' · ')}</p>}
                    <p className="text-sm text-secondary">{appointmentLine(p)}</p>
                    <div className="mt-1 flex flex-wrap gap-2 empty:hidden">
                        <PatientBadges flags={p.flags} />
                    </div>
                </Link>
                <CallButton patient={p} className="bg-white/15 text-primary-foreground hover:bg-white/25" />
            </div>
            {!p.flags.archived && (
                <Link
                    to={`/appointments/new?patientId=${p.id}`}
                    className="flex h-12 items-center justify-center gap-2 rounded-full bg-card font-bold text-primary"
                >
                    <Plus className="size-[18px]" aria-hidden />
                    Create appointment
                </Link>
            )}
        </section>
    );
}
