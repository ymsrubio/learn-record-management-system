// The made-up clinic that `npm run seed:mock` loads. Pure: it takes "now" and a Dentist id and
// returns SQL text, so a test can check the result for any day of the week.
import { WORKING_HOURS, type Status } from '../worker/appointments/rules.ts';
import { clinicDate, clinicInstant } from '../worker/clock.ts';
import type {
    amendments,
    appointments,
    dentalHistories,
    guardians,
    medicalHistories,
    patients,
    treatmentNotes,
} from '../worker/db/schema';
import type { IntakeInput } from '../worker/intake/validate';
import { normalizeName, normalizePhone } from '../worker/patients/normalize.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

type Personal = IntakeInput['personal'];
type IntakeSpec = {
    sex: Personal['sex'];
    age: number;
    occupation: string;
    visitReason: string;
    previousSurname?: string;
    guardian?: keyof typeof GUARDIANS;
    medical?: Partial<IntakeInput['medical']>;
    symptoms?: string[];
};
// `since` is how many days ago the Patient was added. No `intake` means Pending Intake.
type PatientSpec = { name: string; phone: string; since: number; archivedDaysAgo?: number; intake?: IntakeSpec };

const GUARDIANS = {
    teresa: { name: 'Teresa Halimbawa', relationship: 'Mother', phone: '0900 000 0104' },
    ramon: { name: 'Ramon Kunwari', relationship: 'Father', phone: '0900 000 0206' },
};

// The surnames are Filipino words such as "halimbawa" (example) and "kunwari" (pretend).
const PATIENTS = {
    andres: {
        name: 'Andres Halimbawa', phone: '0900 000 0101', since: 180,
        intake: {
            sex: 'male', age: 58, occupation: 'Jeepney driver', visitReason: 'Toothache, lower right',
            medical: { conditions: ['diabetes', 'high-blood-pressure'], medications: 'Losartan 50 mg, Metformin 500 mg', allergies: ['penicillin'] },
            symptoms: ['bleeding-gums', 'sensitivity-cold'],
        },
    },
    corazon: {
        name: 'Corazon Kunwari', phone: '+63 900 000 0102', since: 95,
        intake: { sex: 'female', age: 34, occupation: 'Teacher', visitReason: 'Cleaning', previousSurname: 'Peña', medical: { pregnant: true } },
    },
    liza: {
        name: 'Liza Peña', phone: '0900-000-0103', since: 60,
        intake: { sex: 'female', age: 27, occupation: 'Call center agent', visitReason: 'Broken filling', symptoms: ['loose-teeth-broken-fillings'] },
    },
    miguel: {
        name: 'Miguel Halimbawa', phone: '0900 000 0104', since: 45,
        intake: { sex: 'male', age: 9, occupation: 'Student', visitReason: 'School dental check-up', guardian: 'teresa' },
    },
    sofia: {
        name: 'Sofia Halimbawa', phone: '0900 000 0104', since: 44,
        intake: {
            sex: 'female', age: 6, occupation: 'Student', visitReason: 'Loose baby tooth', guardian: 'teresa',
            medical: { conditions: ['asthma'], medications: 'Salbutamol inhaler as needed' },
        },
    },
    paolo: {
        name: 'Paolo Kunwari', phone: '0900 000 0106', since: 38,
        intake: { sex: 'male', age: 16, occupation: 'Student', visitReason: 'Wisdom tooth pain', guardian: 'ramon', symptoms: ['sensitivity-biting'] },
    },
    benigno: {
        name: 'Benigno Sampol', phone: '0900 000 0107', since: 150,
        intake: {
            sex: 'male', age: 71, occupation: 'Retired', visitReason: 'New dentures',
            medical: {
                seriousIllness: true, seriousIllnessDetails: 'Heart bypass operation, 2019',
                bloodTransfusion: true, transfusionDates: '2019',
                conditions: ['heart-problems', 'pacemaker'], medications: 'Clopidogrel 75 mg', allergies: ['aspirin'],
            },
        },
    },
    grace: {
        name: 'Grace Likha', phone: '0900 000 0108', since: 72,
        intake: { sex: 'female', age: 45, occupation: 'Baker', visitReason: 'Cleaning', medical: { allergiesOther: 'Latex' }, symptoms: ['grinding-teeth'] },
    },
    nilo: { name: 'Nilo Imbento', phone: '0900 000 0109', since: 10 },
    dalisay: { name: 'Dalisay Kathang-Isip', phone: '0900 000 0110', since: 9 },
    joy: { name: 'Joy Sampol', phone: '0900 000 0111', since: 8 },
    victor: {
        name: 'Victor Nakaraan', phone: '0900 000 0112', since: 400, archivedDaysAgo: 100,
        intake: { sex: 'male', age: 52, occupation: 'Seafarer', visitReason: 'Cleaning before leaving for work', medical: { allergies: ['codeine'] } },
    },
    elena: {
        name: 'Elena Lumang', phone: '0900 000 0113', since: 300, archivedDaysAgo: 40,
        intake: { sex: 'female', age: 39, occupation: 'Accountant', visitReason: 'Second opinion on braces' },
    },
    rey: { name: 'Rey Dating-Tawag', phone: '0900 000 0114', since: 130, archivedDaysAgo: 90 },
} satisfies Record<string, PatientSpec>;

type Note = { findings: string; treatmentDone: string; nextSteps?: string };
type AppointmentSpec = {
    patient: keyof typeof PATIENTS;
    time: string;
    minutes?: number;
    reason?: string;
    // The status once the time has passed. Before that it is Scheduled, unless it was Cancelled.
    outcome?: Status;
    walkIn?: boolean;
    note?: Note;
    writtenToday?: boolean;
    amendment?: string;
};

// `day` counts from this week's Monday, so 7 is next Monday.
const WEEK: (AppointmentSpec & { day: number })[] = [
    { day: 0, patient: 'andres', time: '09:00', reason: 'Cleaning', note: { findings: 'Moderate tartar on lower front teeth.', treatmentDone: 'Scaling and polishing.', nextSteps: 'Recall in 6 months.' } },
    { day: 0, patient: 'liza', time: '10:00', minutes: 45, reason: 'Filling, upper left', note: { findings: 'Cavity on upper left 6.', treatmentDone: 'Composite filling.' } },
    { day: 0, patient: 'nilo', time: '14:00', reason: 'Consultation', outcome: 'no_show' },
    { day: 1, patient: 'grace', time: '08:30', reason: 'Night guard fitting', note: { findings: 'Wear on back teeth from grinding.', treatmentDone: 'Night guard fitted and adjusted.', nextSteps: 'Check fit in 2 weeks.' } },
    { day: 1, patient: 'benigno', time: '10:00', minutes: 60, reason: 'Denture try-in' },
    { day: 1, patient: 'miguel', time: '13:30', reason: 'Fluoride' },
    { day: 1, patient: 'corazon', time: '15:00', reason: 'Gum check' },
    // These two overlap on purpose.
    { day: 2, patient: 'paolo', time: '09:00', minutes: 60, reason: 'Wisdom tooth check' },
    { day: 2, patient: 'sofia', time: '09:30', reason: 'Loose tooth' },
    { day: 2, patient: 'corazon', time: '11:00', reason: 'Follow-up', outcome: 'cancelled' },
    { day: 2, patient: 'andres', time: '15:00', reason: 'Filling, lower right' },
    { day: 3, patient: 'liza', time: '08:00', minutes: 45, reason: 'Filling, upper right' },
    { day: 3, patient: 'dalisay', time: '10:30', reason: 'Toothache', outcome: 'no_show' },
    // After Working Hours on purpose.
    { day: 3, patient: 'grace', time: '17:30', reason: 'After-work visit' },
    { day: 4, patient: 'benigno', time: '09:00', minutes: 60, reason: 'Denture fitting' },
    { day: 4, patient: 'corazon', time: '13:00', minutes: 90, reason: 'Crown preparation' },
    { day: 4, patient: 'miguel', time: '16:00', reason: 'Check-up' },
    { day: 5, patient: 'sofia', time: '09:00', reason: 'Check-up' },
    { day: 5, patient: 'paolo', time: '10:00', reason: 'X-ray review' },
    { day: 5, patient: 'joy', time: '11:00', reason: 'Braces inquiry', outcome: 'no_show' },
    { day: 7, patient: 'andres', time: '10:00', reason: 'Follow-up' },
    { day: 9, patient: 'joy', time: '14:00', reason: 'Braces inquiry' },
    { day: 10, patient: 'liza', time: '09:00', reason: 'Cleaning' },
];

// `daysAgo` counts back from today, so these exist whichever weekday the script runs on.
const HISTORY: (AppointmentSpec & { daysAgo: number })[] = [
    {
        daysAgo: 21, patient: 'andres', time: '10:00', minutes: 45, reason: 'Tooth extraction',
        note: { findings: 'Deep decay on lower right 7. Not restorable.', treatmentDone: 'Extracted lower right 7 under local anesthetic.', nextSteps: 'Soft food for 2 days. No Penicillin.' },
        amendment: 'The tooth extracted was lower right 8, not lower right 7.',
    },
    {
        daysAgo: 12, patient: 'benigno', time: '11:05', reason: 'Loose denture', walkIn: true,
        note: { findings: 'Lower denture loose, sore spot on the left.', treatmentDone: 'Denture relined and adjusted.' },
    },
    { daysAgo: 8, patient: 'grace', time: '14:00', reason: 'Jaw pain', outcome: 'scheduled' },
    {
        daysAgo: 1, patient: 'corazon', time: '16:30', reason: 'Bleeding gums', writtenToday: true,
        note: { findings: 'Mild gum swelling, common in pregnancy.', treatmentDone: 'Gentle cleaning. No X-ray taken.', nextSteps: 'Review after 1 month.' },
    },
    { daysAgo: 220, patient: 'elena', time: '15:00', reason: 'Follow-up', outcome: 'no_show' },
    { daysAgo: 120, patient: 'rey', time: '09:00', reason: 'Consultation', outcome: 'no_show' },
];

type Rows = {
    guardians: (typeof guardians.$inferInsert)[];
    patients: (typeof patients.$inferInsert)[];
    medical_histories: (typeof medicalHistories.$inferInsert)[];
    dental_histories: (typeof dentalHistories.$inferInsert)[];
    appointments: (typeof appointments.$inferInsert)[];
    treatment_notes: (typeof treatmentNotes.$inferInsert)[];
    amendments: (typeof amendments.$inferInsert)[];
};

export function mockData(now: Date, dentistId: string) {
    const today = clinicDate(now);
    const addDays = (date: string, days: number) => clinicDate(new Date(clinicInstant(date, '12:00').getTime() + days * DAY));
    const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
    const monday = addDays(today, -((weekday(today) + 6) % 7));
    // Closed days move back to the last open one.
    const openDay = (date: string): string => (WORKING_HOURS[weekday(date)] ? date : openDay(addDays(date, -1)));
    const notAfterNow = (ms: number) => new Date(Math.min(ms, now.getTime()));
    const audit = (createdAt: Date, updatedAt = createdAt) => ({ createdAt, updatedAt, createdBy: dentistId, updatedBy: dentistId });

    const rows: Rows = { guardians: [], patients: [], medical_histories: [], dental_histories: [], appointments: [], treatment_notes: [], amendments: [] };
    // The Intakes as the app would receive them, so a test can run them through its real validation.
    const intakes: { submittedOn: string; input: IntakeInput }[] = [];

    function addAppointment(a: AppointmentSpec, date: string) {
        const id = `mock-appointment-${rows.appointments.length + 1}`;
        const patientId = `mock-patient-${a.patient}`;
        const patientAddedAt = rows.patients.find((p) => p.id === patientId)!.createdAt!.getTime();
        const start = clinicInstant(date, a.time);
        const end = start.getTime() + (a.minutes ?? 30) * MINUTE;
        const outcome = a.outcome ?? 'completed';
        const status = end <= now.getTime() || outcome === 'cancelled' ? outcome : 'scheduled';
        const createdAt = a.walkIn ? start : notAfterNow(Math.max(start.getTime() - 7 * DAY, patientAddedAt));
        rows.appointments.push({
            id,
            patientId,
            startAt: start,
            durationMinutes: a.minutes ?? 30,
            reason: a.reason ?? null,
            status,
            walkIn: a.walkIn ?? false,
            ...audit(createdAt, status === 'scheduled' ? createdAt : notAfterNow(end)),
        });
        if (!a.note || status !== 'completed') return;

        const noteId = `mock-note-${rows.treatment_notes.length + 1}`;
        const writtenAt = a.writtenToday ? now : notAfterNow(end + 10 * MINUTE);
        rows.treatment_notes.push({
            id: noteId,
            appointmentId: id,
            findings: a.note.findings,
            treatmentDone: a.note.treatmentDone,
            nextSteps: a.note.nextSteps ?? null,
            writtenBy: dentistId,
            writtenAt,
            updatedAt: writtenAt,
            updatedBy: dentistId,
        });
        if (a.amendment) {
            rows.amendments.push({
                id: `mock-amendment-${rows.amendments.length + 1}`,
                treatmentNoteId: noteId,
                text: a.amendment,
                writtenBy: dentistId,
                writtenAt: clinicInstant(addDays(date, 2), '09:00'),
            });
        }
    }

    for (const [key, g] of Object.entries(GUARDIANS)) {
        rows.guardians.push({ id: `mock-guardian-${key}`, ...g, phoneSearch: normalizePhone(g.phone), ...audit(clinicInstant(addDays(today, -60), '09:00')) });
    }

    for (const [key, p] of Object.entries<PatientSpec>(PATIENTS)) {
        const id = `mock-patient-${key}`;
        const addedOn = openDay(addDays(today, -p.since));
        const createdAt = clinicInstant(addedOn, '08:15');
        const archivedAt = p.archivedDaysAgo === undefined ? null : clinicInstant(addDays(today, -p.archivedDaysAgo), '16:00');
        const intakeCompletedAt = p.intake ? clinicInstant(addedOn, '08:45') : null;
        const intake = p.intake && intakeInput(p, p.intake, Number(today.slice(0, 4)));
        if (intake) {
            const { personal, guardian, medical, dental } = intake;
            intakes.push({ submittedOn: addedOn, input: intake });
            rows.patients.push({
                id,
                ...personal,
                nameSearch: normalizeName(personal.fullName),
                phoneSearch: normalizePhone(personal.mobilePhone),
                previousSurnameSearch: personal.previousSurname && normalizeName(personal.previousSurname),
                guardianId: guardian?.id ?? null,
                consentGivenOn: addedOn,
                intakeCompletedAt,
                archivedAt,
                ...audit(createdAt, archivedAt ?? intakeCompletedAt!),
            });
            rows.medical_histories.push({ patientId: id, ...medical, ...audit(intakeCompletedAt!) });
            rows.dental_histories.push({ patientId: id, ...dental, ...audit(intakeCompletedAt!) });
            addAppointment(
                {
                    patient: key as keyof typeof PATIENTS, time: '09:00', reason: dental.visitReason, walkIn: true,
                    note: { findings: 'First visit. Teeth charted on the Paper Record.', treatmentDone: 'Oral examination.', nextSteps: 'Plan treatment with the Patient.' },
                },
                addedOn,
            );
        } else {
            rows.patients.push({
                id,
                fullName: p.name,
                mobilePhone: p.phone,
                nameSearch: normalizeName(p.name),
                phoneSearch: normalizePhone(p.phone),
                archivedAt,
                ...audit(createdAt, archivedAt ?? createdAt),
            });
        }
    }

    for (const a of HISTORY) addAppointment(a, openDay(addDays(today, -a.daysAgo)));
    for (const a of WEEK) addAppointment(a, addDays(monday, a.day));

    return { rows, intakes };
}

// A full Intake with uneventful answers, plus whatever makes this Patient different.
function intakeInput(p: PatientSpec, i: IntakeSpec, thisYear: number): IntakeInput {
    const guardian = i.guardian ? { id: `mock-guardian-${i.guardian}`, ...GUARDIANS[i.guardian] } : null;
    const femaleAnswer = i.sex === 'female' ? false : null;
    return {
        personal: {
            fullName: p.name,
            previousSurname: i.previousSurname ?? null,
            birthdate: `${thisYear - i.age}-03-14`,
            sex: i.sex,
            occupation: i.occupation,
            mobilePhone: p.phone,
            landline: null,
            email: guardian ? null : `${p.name.split(' ')[0].toLowerCase()}@example.com`,
            address: '1 Sample Street, Barangay Halimbawa, Example City',
            emergencyContactName: guardian?.name ?? 'Pedro Halimbawa',
            emergencyContactPhone: guardian?.phone ?? '0900 000 0999',
            patientHistory: null,
        },
        guardian,
        medical: {
            seriousIllness: false,
            seriousIllnessDetails: null,
            bloodTransfusion: false,
            transfusionDates: null,
            pregnant: femaleAnswer,
            nursing: femaleAnswer,
            birthControl: femaleAnswer,
            conditions: [],
            medications: null,
            allergies: [],
            allergiesOther: null,
            ...i.medical,
        },
        dental: {
            visitReason: i.visitReason,
            formerDentistName: null,
            formerDentistContact: null,
            formerDentistAddress: null,
            lastDentalCare: null,
            symptoms: i.symptoms ?? [],
            brushFrequency: 'Twice a day',
            flossFrequency: 'Sometimes',
        },
        consent: true,
    };
}

function sqlValue(v: unknown): string {
    if (v === null || v === undefined) return 'NULL';
    if (v instanceof Date) return String(v.getTime());
    if (typeof v === 'boolean') return v ? '1' : '0';
    if (typeof v === 'number') return String(v);
    const text = typeof v === 'string' ? v : JSON.stringify(v);
    return `'${text.replaceAll("'", "''")}'`;
}

// Plain INSERTs with fixed ids: a second load hits the primary keys and fails instead of duplicating.
export function insertStatements(rows: Rows): string[] {
    const column = (key: string) => key.replace(/[A-Z]/g, (ch) => `_${ch.toLowerCase()}`);
    return Object.entries(rows).flatMap(([table, list]) =>
        list.map((row) => `INSERT INTO ${table} (${Object.keys(row).map(column).join(', ')}) VALUES (${Object.values(row).map(sqlValue).join(', ')});`),
    );
}

// Removes the mock Patients and everything attached to them, including rows added by hand in the
// app. Children go first, because each finds its rows through its parent.
const MOCK_APPOINTMENTS = "SELECT id FROM appointments WHERE patient_id LIKE 'mock-%'";
export const RESET_STATEMENTS = [
    `DELETE FROM amendments WHERE treatment_note_id IN (SELECT id FROM treatment_notes WHERE appointment_id IN (${MOCK_APPOINTMENTS}));`,
    `DELETE FROM treatment_notes WHERE appointment_id IN (${MOCK_APPOINTMENTS});`,
    "DELETE FROM appointments WHERE patient_id LIKE 'mock-%';",
    "DELETE FROM medical_histories WHERE patient_id LIKE 'mock-%';",
    "DELETE FROM dental_histories WHERE patient_id LIKE 'mock-%';",
    "DELETE FROM patient_views WHERE patient_id LIKE 'mock-%';",
    "DELETE FROM patients WHERE id LIKE 'mock-%';",
    "DELETE FROM guardians WHERE id LIKE 'mock-%';",
];
