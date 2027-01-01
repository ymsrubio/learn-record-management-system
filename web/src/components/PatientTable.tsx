import { Link } from 'react-router';
import { clinicDateOf, formatDate } from '@/lib/format';
import { groupByPhoneMatch } from '@/lib/phone-match';
import { cn } from '@/lib/utils';
import { CallButton } from './CallButton';
import { ageAndBirthdate, matchReason, PatientBadges, type PatientHit } from './PatientRow';

const columns = 'grid grid-cols-[minmax(0,1.7fr)_minmax(0,1.2fr)_minmax(0,0.9fr)_minmax(0,1fr)_44px] items-center gap-3 px-6';

// The clinic computer's list: one line per Patient. The name's link is stretched over its row
// (after:inset-0) and the call button sits above it, so a click anywhere else opens the Patient Record.
export function PatientTable({ patients, label }: { patients: PatientHit[]; label: string }) {
    const { highlighted, sameNumber, others } = groupByPhoneMatch(patients);
    return (
        <div className="overflow-hidden rounded-lg bg-card shadow-sm">
            <p className="px-6 py-3 text-sm text-muted-foreground">{label}</p>
            <div role="table" aria-label="Patients">
                <div role="row" className={cn(columns, 'border-y bg-muted py-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground')}>
                    <span role="columnheader">Patient</span>
                    <span role="columnheader">Age · Birthdate</span>
                    <span role="columnheader">Phone</span>
                    <span role="columnheader">Last appointment</span>
                    <span role="columnheader" className="sr-only">Call</span>
                </div>
                {[...highlighted, ...sameNumber, ...others].map((p) => (
                    <PatientTableRow key={p.id} patient={p} highlighted={highlighted.includes(p)} />
                ))}
            </div>
        </div>
    );
}

function PatientTableRow({ patient: p, highlighted }: { patient: PatientHit; highlighted: boolean }) {
    const notes = [highlighted ? 'Exact match' : null, matchReason(p)].filter(Boolean);
    return (
        <div
            role="row"
            className={cn(
                columns,
                'relative min-h-[60px] border-b py-2 text-sm last:border-b-0 hover:bg-muted',
                highlighted && 'bg-secondary hover:bg-secondary',
            )}
        >
            <div role="cell" className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2">
                    <Link
                        to={`/patients/${p.id}`}
                        className="min-w-0 break-words text-base font-bold after:absolute after:inset-0"
                    >
                        {p.fullName}
                    </Link>
                    <PatientBadges flags={p.flags} />
                </div>
                {notes.length > 0 && <p className="text-xs font-semibold text-signal">{notes.join(' · ')}</p>}
            </div>
            <span role="cell">{ageAndBirthdate(p) ?? '—'}</span>
            <span role="cell">{p.mobilePhone ?? '—'}</span>
            <span role="cell">
                {p.lastAppointmentAt ? formatDate(clinicDateOf(p.lastAppointmentAt)) : '—'}
                {!p.lastAppointmentAt && p.nextAppointmentAt && (
                    <span className="block text-xs text-muted-foreground">Next {formatDate(clinicDateOf(p.nextAppointmentAt))}</span>
                )}
            </span>
            <div role="cell" className="relative">
                <CallButton patient={p} />
            </div>
        </div>
    );
}
