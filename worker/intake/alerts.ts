import { ALLERGIES, CONDITIONS, labelOf } from './lists';

type HistoryForAlerts = {
    allergies: string[];
    allergiesOther: string | null;
    conditions: string[];
    seriousIllness: boolean;
    seriousIllnessDetails: string | null;
    bloodTransfusion: boolean;
    transfusionDates: string | null;
    pregnant: boolean | null;
    nursing: boolean | null;
    medications: string | null;
};

// The risk-first strip under the Patient Record header. Allergies come first, then ticked
// conditions, serious illness, blood transfusion, pregnant/nursing and the medications text.
export function medicalAlerts(h: HistoryForAlerts): string[] {
    return [
        ...h.allergies.map((k) => `Allergy: ${labelOf(ALLERGIES, k)}`),
        ...(h.allergiesOther ? [`Allergy: ${h.allergiesOther}`] : []),
        ...h.conditions.map((k) => labelOf(CONDITIONS, k)),
        ...(h.seriousIllness ? [h.seriousIllnessDetails ? `Serious illness: ${h.seriousIllnessDetails}` : 'Serious illness (no details given)'] : []),
        ...(h.bloodTransfusion ? [h.transfusionDates ? `Blood transfusion: ${h.transfusionDates}` : 'Blood transfusion (no date given)'] : []),
        ...(h.pregnant ? ['Pregnant'] : []),
        ...(h.nursing ? ['Nursing'] : []),
        ...(h.medications ? [`Medications: ${h.medications}`] : []),
    ];
}
