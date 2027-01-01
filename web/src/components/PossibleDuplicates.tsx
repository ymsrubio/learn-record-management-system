import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { PatientRow, type PatientHit } from '@/components/PatientRow';
import { Button } from '@/components/ui/button';
import { duplicatesQuery } from '@/lib/queries';
import { useDebounced } from '@/lib/useDebounced';

// Duplicate check: asks the server while the name or phone of a new Patient is typed, so a returning
// Patient is offered instead of being entered twice. `action` is what each match offers to do. An
// Archived Patient can't be booked, so that match leads to their record, where Restore is.
export function PossibleDuplicates({ name, phone, action }: { name: string; phone: string; action: (patient: PatientHit) => ReactNode }) {
    const dupName = useDebounced(name.trim());
    const dupPhone = useDebounced(phone.trim());
    const ask = dupName.length >= 2 || dupPhone.replace(/\D/g, '').length >= 4;
    const { data } = useQuery({ ...duplicatesQuery(dupName, dupPhone), enabled: ask });

    if (!ask || !data || data.length === 0) return null;
    return (
        <section aria-label="Possible existing patient" className="flex flex-col gap-3 rounded-lg bg-warning-soft p-3">
            <h2 className="text-sm font-bold text-warning">Possible existing patient</h2>
            {data.map((p) => (
                <PatientRow key={p.id} patient={p} action={p.flags.archived ? <ArchivedMatch patientId={p.id} /> : action(p)} />
            ))}
        </section>
    );
}

function ArchivedMatch({ patientId }: { patientId: string }) {
    return (
        <div className="flex flex-col gap-3">
            <p className="text-sm">
                <b>This Patient is Archived.</b> To book them, open their record and tap Restore. Then tap Create appointment there.
            </p>
            <Button asChild variant="secondary" className="h-11 w-full font-bold">
                <Link to={`/patients/${patientId}`}>Open Patient Record</Link>
            </Button>
        </div>
    );
}
