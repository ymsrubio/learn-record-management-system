import type { FieldErrors, Result } from '../patients/validate';
import { MAX_CENTAVOS } from './money';

// The screen makes the id, so saving again after a dropped connection can't charge twice.
export type ServiceInput = { id: string; description: string; amountCentavos: number };

const MAX_SERVICES = 20;
const MAX_DESCRIPTION = 200;
const MAX_REASON = 500;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

export function parseService(body: unknown): Result<ServiceInput> {
    const b = isObject(body) ? body : {};
    const errors: FieldErrors = {};
    const id = str(b.id);
    const description = str(b.description);
    const amountCentavos = b.amountCentavos;
    if (!UUID.test(id)) errors.id = 'The Service needs an id.';
    if (!description) errors.description = 'Write what was done.';
    else if (description.length > MAX_DESCRIPTION) errors.description = `Use ${MAX_DESCRIPTION} characters or fewer.`;
    if (typeof amountCentavos !== 'number' || !Number.isInteger(amountCentavos) || amountCentavos < 0) {
        errors.amountCentavos = 'Enter the price in pesos, like 2,500 or 2,500.50.';
    } else if (amountCentavos > MAX_CENTAVOS) {
        errors.amountCentavos = 'Enter ₱1,000,000 or less.';
    }
    return Object.keys(errors).length > 0
        ? { ok: false, errors }
        : { ok: true, value: { id, description, amountCentavos: amountCentavos as number } };
}

// Errors are keyed by line, like 'services.0.description', so each shows next to its own field.
export function parseServices(value: unknown): Result<ServiceInput[]> {
    if (value === undefined) return { ok: true, value: [] };
    if (!Array.isArray(value)) return { ok: false, errors: { services: 'Services must be a list.' } };
    if (value.length > MAX_SERVICES) return { ok: false, errors: { services: `Add up to ${MAX_SERVICES} Services at a time.` } };
    const errors: FieldErrors = {};
    const lines: ServiceInput[] = [];
    value.forEach((line, i) => {
        const parsed = parseService(line);
        if (parsed.ok) lines.push(parsed.value);
        else for (const [field, message] of Object.entries(parsed.errors)) errors[`services.${i}.${field}`] = message;
    });
    if (new Set(lines.map((l) => l.id)).size < lines.length) errors.services = 'Two Services have the same id.';
    return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, value: lines };
}

export function parseCrossOut(body: unknown): Result<{ reason: string }> {
    const reason = str(isObject(body) ? body.reason : undefined);
    if (!reason) return { ok: false, errors: { reason: 'Write why it is crossed out.' } };
    if (reason.length > MAX_REASON) return { ok: false, errors: { reason: `Use ${MAX_REASON} characters or fewer.` } };
    return { ok: true, value: { reason } };
}
