import { eq } from 'drizzle-orm';
import type { getDb } from '../db/client';
import { dentalHistories, guardians, medicalHistories, patients } from '../db/schema';
import { medicalAlerts } from './alerts';
import type { IntakeInput } from './validate';

type Db = ReturnType<typeof getDb>;
type PatientRow = typeof patients.$inferSelect;
type MedicalAnswers = IntakeInput['medical'];
type DentalAnswers = IntakeInput['dental'];

// What the Patient Record shows beyond the header: personal details, consent date, the Guardian,
// the Medical History alerts and the Medical and Dental History answers. All empty for a Pending Intake Patient.
export async function intakeSummary(db: Db, patient: PatientRow) {
    const [history] = await db.select().from(medicalHistories).where(eq(medicalHistories.patientId, patient.id));
    const [dental] = await db.select().from(dentalHistories).where(eq(dentalHistories.patientId, patient.id));
    const [guardian] = patient.guardianId
        ? await db.select().from(guardians).where(eq(guardians.id, patient.guardianId))
        : [];
    return {
        alerts: history ? medicalAlerts(history) : [],
        medicalHistory: history ? medicalAnswers(history) : null,
        dentalHistory: dental ? dentalAnswers(dental) : null,
        details: {
            previousSurname: patient.previousSurname,
            sex: patient.sex,
            occupation: patient.occupation,
            landline: patient.landline,
            email: patient.email,
            address: patient.address,
            emergencyContactName: patient.emergencyContactName,
            emergencyContactPhone: patient.emergencyContactPhone,
            patientHistory: patient.patientHistory,
        },
        consentGivenOn: patient.consentGivenOn,
        guardian: guardian
            ? { id: guardian.id, name: guardian.name, relationship: guardian.relationship, phone: guardian.phone }
            : null,
    };
}

// Only the answers, in the shape the Intake submits them. The audit columns stay server-side.
function medicalAnswers(h: typeof medicalHistories.$inferSelect): MedicalAnswers {
    return {
        seriousIllness: h.seriousIllness,
        seriousIllnessDetails: h.seriousIllnessDetails,
        bloodTransfusion: h.bloodTransfusion,
        transfusionDates: h.transfusionDates,
        pregnant: h.pregnant,
        nursing: h.nursing,
        birthControl: h.birthControl,
        conditions: h.conditions,
        medications: h.medications,
        allergies: h.allergies,
        allergiesOther: h.allergiesOther,
    };
}

function dentalAnswers(h: typeof dentalHistories.$inferSelect): DentalAnswers {
    return {
        visitReason: h.visitReason,
        formerDentistName: h.formerDentistName,
        formerDentistContact: h.formerDentistContact,
        formerDentistAddress: h.formerDentistAddress,
        lastDentalCare: h.lastDentalCare,
        symptoms: h.symptoms,
        brushFrequency: h.brushFrequency,
        flossFrequency: h.flossFrequency,
    };
}
