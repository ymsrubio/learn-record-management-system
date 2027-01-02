import { Link } from 'react-router';
import { dateLine, type DateShown } from '@/lib/patient-list';
import { CallButton } from './CallButton';
import { ageAndBirthdate, matchReason, PatientBadges, type PatientHit } from './PatientRow';

// The phone's list: one card with a line between Patients, so more fit on screen than one card each.
export function PatientCardList({ patients, date = 'appointment' }: { patients: PatientHit[]; date?: DateShown }) {
    return (
        <ul className="divide-y overflow-hidden rounded-lg bg-card shadow-sm">
            {patients.map((p) => {
                const detail = [ageAndBirthdate(p), p.matchedOn === 'phone' ? p.mobilePhone : null].filter(Boolean);
                const matched = matchReason(p);
                return (
                    <li key={p.id} className="flex items-center">
                        <Link to={`/patients/${p.id}`} className="block min-w-0 flex-1 py-3 pl-4 pr-2 -outline-offset-2">
                            <span className="flex flex-wrap items-center gap-x-2">
                                <span className="min-w-0 break-words font-bold">{p.fullName}</span>
                                <PatientBadges flags={p.flags} />
                            </span>
                            {detail.length > 0 && <span className="block text-sm text-muted-foreground">{detail.join(' · ')}</span>}
                            <span className="block text-sm text-muted-foreground">{dateLine(p, date)}</span>
                            {matched && <span className="block text-sm font-semibold text-signal">{matched}</span>}
                        </Link>
                        <CallButton patient={p} className="mr-3" />
                    </li>
                );
            })}
        </ul>
    );
}
