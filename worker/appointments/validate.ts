import { clinicInstant } from '../clock';
import { isCalendarDate, type FieldErrors, type Result } from '../patients/validate';
import { DEFAULT_DURATION_MINUTES, MAX_DURATION_MINUTES, MIN_DURATION_MINUTES, STATUSES, type Status } from './rules';

// The validator hands back the same shape the client sent (date and time as text), so the RPC
// client's request type matches. `startOf` turns it into the UTC instant.
export type ScheduleInput = { date: string; time: string; durationMinutes: number; reason: string | null };
export type CreateInput = ScheduleInput & { patientId: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

function schedule(b: Record<string, unknown>, errors: FieldErrors): ScheduleInput {
    const date = str(b.date);
    const time = str(b.time);
    if (!isCalendarDate(date)) errors.date = 'Choose a date.';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) errors.time = 'Choose a time.';

    const durationMinutes = b.durationMinutes === undefined ? DEFAULT_DURATION_MINUTES : b.durationMinutes;
    if (
        typeof durationMinutes !== 'number' ||
        !Number.isInteger(durationMinutes) ||
        durationMinutes < MIN_DURATION_MINUTES ||
        durationMinutes > MAX_DURATION_MINUTES
    ) {
        errors.durationMinutes = `Enter a whole number of minutes from ${MIN_DURATION_MINUTES} to ${MAX_DURATION_MINUTES}.`;
    }

    return { date, time, durationMinutes: durationMinutes as number, reason: optionalReason(b, errors) };
}

function optionalReason(b: Record<string, unknown>, errors: FieldErrors): string | null {
    const reason = str(b.reason);
    if (reason.length > 500) errors.reason = 'Use 500 characters or fewer.';
    return reason || null;
}

export const startOf = (a: ScheduleInput) => clinicInstant(a.date, a.time);

export function parseCreate(body: unknown): Result<CreateInput> {
    const b = isObject(body) ? body : {};
    const errors: FieldErrors = {};
    const patientId = str(b.patientId);
    if (!patientId) errors.patientId = 'Choose a patient.';
    const value = schedule(b, errors);
    return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value: { ...value, patientId } };
}

export function parseEdit(body: unknown): Result<ScheduleInput> {
    const errors: FieldErrors = {};
    const value = schedule(isObject(body) ? body : {}, errors);
    return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value };
}

// The warnings check arrives as query text, so the duration is turned into a number first. Unlike
// create, it has no default: anything but digits becomes NaN and gets the usual message.
export function parseWarningsQuery(query: Record<string, unknown>): Result<ScheduleInput & { excludeId?: string }> {
    const minutes = str(query.durationMinutes);
    const parsed = parseEdit({ date: query.date, time: query.time, durationMinutes: /^\d+$/.test(minutes) ? Number(minutes) : NaN });
    return parsed.ok ? { ok: true, value: { ...parsed.value, excludeId: str(query.excludeId) || undefined } } : parsed;
}

export function parseWalkIn(body: unknown): Result<{ patientId: string; reason: string | null }> {
    const b = isObject(body) ? body : {};
    const errors: FieldErrors = {};
    const patientId = str(b.patientId);
    if (!patientId) errors.patientId = 'Choose a patient.';
    const reason = optionalReason(b, errors);
    return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value: { patientId, reason } };
}

export function parseStatus(body: unknown): Result<{ status: Status }> {
    const status = isObject(body) ? body.status : undefined;
    return STATUSES.includes(status as Status)
        ? { ok: true, value: { status: status as Status } }
        : { ok: false, errors: { status: 'Choose a status.' } };
}
