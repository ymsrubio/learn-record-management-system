import { Link } from 'react-router';
import { Hourglass } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { dateLine } from '@/lib/patient-list';

export type PatientHit = {
    id: string;
    fullName: string;
    mobilePhone: string | null;
    birthdate: string | null;
    age: number | null;
    lastAppointmentAt: string | null;
    nextAppointmentAt: string | null;
    flags: { pendingIntake: boolean; archived: boolean };
    matchedOn?: 'name' | 'previousSurname' | 'phone' | 'guardianPhone';
    exactPhone?: 'own' | 'guardian' | null;
    // Only GET /api/patients sends these two.
    addedAt?: string;
    lastSeenAt?: string | null;
};

// Only the reasons that are not obvious from the typed text get a line.
const reason = { previousSurname: 'Matched previous surname', guardianPhone: "Matched Guardian's phone" } as const;

export const matchReason = (p: PatientHit) =>
    p.matchedOn === 'previousSurname' || p.matchedOn === 'guardianPhone' ? reason[p.matchedOn] : null;

export const ageAndBirthdate = (p: PatientHit) =>
    p.age !== null && p.birthdate ? `${p.age} yrs · ${formatDate(p.birthdate)}` : null;

export const appointmentLine = (p: PatientHit) => dateLine(p, 'appointment');

export function PatientBadges({ flags }: { flags: PatientHit['flags'] }) {
    return (
        <>
            {flags.pendingIntake && (
                <span className="inline-flex h-6 items-center gap-1 rounded-full bg-warning-soft px-2 text-xs font-semibold text-warning">
                    <Hourglass className="size-3.5" aria-hidden />
                    Pending Intake
                </span>
            )}
            {flags.archived && (
                <span className="inline-flex h-6 items-center rounded-full bg-muted px-2 text-xs font-semibold text-muted-foreground">
                    Archived
                </span>
            )}
        </>
    );
}

// One Patient in a list (docs/design-brief.md section 3): enough to tell namesakes apart.
export function PatientRow({ patient: p, action }: { patient: PatientHit; action?: React.ReactNode }) {
    const detail = [ageAndBirthdate(p), p.mobilePhone].filter(Boolean);
    const matched = matchReason(p);

    return (
        <div className="rounded-lg bg-card shadow-sm">
            <div className="flex items-center">
                <Link to={`/patients/${p.id}`} className="block min-w-0 flex-1 rounded-lg p-4">
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="min-w-0 break-words font-bold">{p.fullName}</p>
                        <PatientBadges flags={p.flags} />
                    </div>
                    {detail.length > 0 && <p className="text-sm text-muted-foreground">{detail.join(' · ')}</p>}
                    <p className="text-sm text-muted-foreground">{appointmentLine(p)}</p>
                    {matched && <p className="mt-1 text-sm font-semibold text-signal">{matched}</p>}
                </Link>
            </div>
            {action && <div className="px-4 pb-4">{action}</div>}
        </div>
    );
}
