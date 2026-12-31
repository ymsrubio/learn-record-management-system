import type { PatientHit } from '@/components/PatientRow';

// A number typed in full highlights whoever owns it, or, when nobody does, the Patients whose
// Guardian owns it. Everyone else on that number stays listed, before the partial matches.
export function groupByPhoneMatch(patients: PatientHit[]) {
    const owners = patients.filter((p) => p.exactPhone === 'own');
    const highlighted = owners.length > 0 ? owners : patients.filter((p) => p.exactPhone);
    return {
        highlighted,
        sameNumber: patients.filter((p) => p.exactPhone && !highlighted.includes(p)),
        others: patients.filter((p) => !p.exactPhone),
    };
}
