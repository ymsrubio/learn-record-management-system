import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatDate } from '@/lib/format';
import { ALLERGIES, CONDITIONS, SYMPTOMS, labelOf, type Choice } from '../../../worker/intake/lists';
import type { IntakeInput } from '../../../worker/intake/validate';

type Medical = IntakeInput['medical'];
type Dental = IntakeInput['dental'];
type Row = [label: string, value: string | null];

// The Dental History and Medical History rows at the foot of the Details card (canvas record-phone).
// Both are null before the Intake, and then nothing is shown.
export function IntakeHistory({ dental, medical }: { dental: Dental | null; medical: Medical | null }) {
    return (
        <>
            {dental && <Section title="Dental History" summary={dentalSummary(dental)} rows={dentalRows(dental)} />}
            {medical && <Section title="Medical History" summary={medicalSummary(medical)} rows={medicalRows(medical)} />}
        </>
    );
}

function Section({ title, summary, rows }: { title: string; summary: string; rows: Row[] }) {
    const [open, setOpen] = useState(false);
    const panelId = useId();
    return (
        <div className="border-t">
            <h3>
                <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => setOpen(!open)}
                    className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left focus-visible:-outline-offset-2"
                >
                    <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-bold">{title}</span>
                        <span className="truncate text-sm text-muted-foreground">{summary}</span>
                    </span>
                    <ChevronDown className={`size-5 shrink-0 text-muted-foreground ${open ? 'rotate-180' : ''}`} aria-hidden />
                </button>
            </h3>
            <dl id={panelId} hidden={!open} className="border-t pb-1">
                {rows.map(([label, value]) => (
                    <div key={label} className="flex flex-col border-b px-4 py-2 last:border-b-0">
                        <dt className="text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-muted-foreground">{label}</dt>
                        <dd className={value ? 'whitespace-pre-wrap wrap-anywhere' : 'text-muted-foreground'}>{value || 'Not recorded'}</dd>
                    </div>
                ))}
            </dl>
        </div>
    );
}

const yesNo = (value: boolean) => (value ? 'Yes' : 'No');
const labels = (list: Choice[], keys: string[]) => keys.map((key) => labelOf(list, key)).join(', ');
const count = (n: number, one: string, many: string) => (n === 0 ? null : `${n} ${n === 1 ? one : many}`);
const joined = (parts: (string | null | false)[]) => parts.filter(Boolean).join(' · ');

function dentalSummary(d: Dental) {
    return (
        joined([d.lastDentalCare && `Last dental care ${formatDate(d.lastDentalCare)}`, count(d.symptoms.length, 'symptom', 'symptoms')]) ||
        'No symptoms recorded'
    );
}

function dentalRows(d: Dental): Row[] {
    return [
        ['Reason for first visit', d.visitReason],
        ['Former dentist', d.formerDentistName],
        ['Former dentist contact', d.formerDentistContact],
        ['Former dentist address', d.formerDentistAddress],
        ['Last dental care', d.lastDentalCare && formatDate(d.lastDentalCare)],
        ['Symptoms', labels(SYMPTOMS, d.symptoms)],
        ['Brushing', d.brushFrequency],
        ['Flossing', d.flossFrequency],
    ];
}

function medicalSummary(m: Medical) {
    return (
        joined([m.medications, m.seriousIllnessDetails]) ||
        joined([
            count(m.conditions.length, 'condition', 'conditions'),
            count(m.allergies.length + (m.allergiesOther ? 1 : 0), 'allergy', 'allergies'),
            m.seriousIllness && 'Serious illness',
            m.bloodTransfusion && 'Blood transfusion',
            m.pregnant === true && 'Pregnant',
            m.nursing === true && 'Nursing',
            m.birthControl === true && 'Birth control pills',
        ]) ||
        'Nothing reported'
    );
}

function medicalRows(m: Medical): Row[] {
    const rows: Row[] = [['Serious illness or operation', yesNo(m.seriousIllness)]];
    if (m.seriousIllness) rows.push(['Illness or operation details', m.seriousIllnessDetails]);
    rows.push(['Blood transfusion', yesNo(m.bloodTransfusion)]);
    if (m.bloodTransfusion) rows.push(['Transfusion dates', m.transfusionDates]);
    // Asked only of female Patients, and null when not asked.
    if (m.pregnant !== null) rows.push(['Pregnant', yesNo(m.pregnant)]);
    if (m.nursing !== null) rows.push(['Nursing', yesNo(m.nursing)]);
    if (m.birthControl !== null) rows.push(['Birth control pills', yesNo(m.birthControl)]);
    rows.push(
        ['Conditions', labels(CONDITIONS, m.conditions)],
        ['Medications', m.medications],
        ['Allergies', labels(ALLERGIES, m.allergies)],
        ['Other allergies', m.allergiesOther],
    );
    return rows;
}
