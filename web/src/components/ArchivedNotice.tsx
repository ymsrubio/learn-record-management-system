import { Link } from 'react-router';

// Shown where an Archived Patient's Appointment or Treatment Note is read. Restore lives on the Patient Record.
export function ArchivedNotice({ patientId }: { patientId: string }) {
    return (
        <section aria-label="Archived" className="rounded-lg bg-muted p-4 ring-1 ring-border">
            <p>
                <b>This Patient is Archived.</b> This is read-only. Restore them to make changes.
            </p>
            <Link to={`/patients/${patientId}`} className="flex h-11 w-fit items-center font-bold text-signal">
                Open the Patient Record
            </Link>
        </section>
    );
}
