import { useState, type FormEvent, type KeyboardEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Loader2, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { Field } from '@/components/Field';
import { Button } from '@/components/ui/button';
import { TextArea } from '@/screens/intake/controls';
import { api } from '@/lib/api';
import { clinicDateOf, formatDate } from '@/lib/format';
import { Refused, saveResult, type FieldErrors } from '@/lib/queries';
import { cn } from '@/lib/utils';
import type { AppointmentServices, ServiceLine } from '../../../worker/services/load';
import { formatPesos, parsePesos } from '../../../worker/services/money';

// A Service being typed. The id is made once here and kept across retries, so the server can tell a
// repeated save from a second Service.
export type ServiceDraft = { id: string; description: string; price: string };

export const newDraft = (): ServiceDraft => ({ id: crypto.randomUUID(), description: '', price: '' });

// A price that can't be read becomes NaN, which JSON sends as null. The server answers with the message.
export const toInput = ({ id, description, price }: ServiceDraft) => ({ id, description, amountCentavos: parsePesos(price) });

const draftsTotal = (drafts: ServiceDraft[]) => drafts.reduce((sum, d) => sum + (parsePesos(d.price) || 0), 0);

function ServicesHeading({ count }: { count: number }) {
    return (
        <h2 id="services-heading" className="text-xl font-bold leading-7">
            Services <span className="font-medium text-muted-foreground">· {count}</span>
        </h2>
    );
}

function AddButton({ onClick }: { onClick: () => void }) {
    return (
        <Button type="button" variant="secondary" className="h-12 w-full text-base font-bold md:w-fit md:px-6" onClick={onClick}>
            <Plus aria-hidden />
            Add service
        </Button>
    );
}

// A saved Service can't be edited, so the phone keyboard's "Go" must not save a half-typed one.
const ignoreEnter = (event: KeyboardEvent) => {
    if (event.key === 'Enter') event.preventDefault();
};

function DraftFields({ draft, errors, onChange }: { draft: ServiceDraft; errors: { description?: string; price?: string }; onChange: (draft: ServiceDraft) => void }) {
    return (
        <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_160px] md:items-start md:gap-3">
            <Field
                id={`service-${draft.id}-description`}
                label="Description"
                placeholder="e.g. Extraction LR 8"
                value={draft.description}
                onKeyDown={ignoreEnter}
                onChange={(e) => onChange({ ...draft, description: e.target.value })}
                error={errors.description}
            />
            <Field
                id={`service-${draft.id}-price`}
                label="Amount due"
                leading="₱"
                inputMode="decimal"
                autoComplete="off"
                className="font-semibold tabular-nums"
                value={draft.price}
                onKeyDown={ignoreEnter}
                onChange={(e) => onChange({ ...draft, price: e.target.value })}
                error={errors.price}
            />
        </div>
    );
}

// The Services part of a new Treatment Note. Nothing is saved until the note is.
export function ServiceDrafts({ drafts, errors, onChange }: { drafts: ServiceDraft[]; errors: FieldErrors; onChange: (drafts: ServiceDraft[]) => void }) {
    const add = () => onChange([...drafts, newDraft()]);
    return (
        <section aria-labelledby="services-heading" className="flex flex-col gap-3">
            <ServicesHeading count={drafts.length} />
            {drafts.length === 0 && (
                <div className="flex flex-col items-center gap-3 rounded-lg bg-card p-4 pt-5 shadow-sm">
                    <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                        <ReceiptText className="size-[18px]" aria-hidden />
                    </span>
                    <p className="text-center text-sm text-muted-foreground">No Services — no charge for this Appointment</p>
                    <AddButton onClick={add} />
                </div>
            )}
            {drafts.map((draft, i) => (
                <article key={draft.id} aria-label={`Service ${i + 1}`} className="flex flex-col gap-3 rounded-lg bg-card p-4 pt-2 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase leading-4 tracking-[0.06em] text-muted-foreground">Service {i + 1}</span>
                        <button
                            type="button"
                            aria-label={`Remove Service ${i + 1}`}
                            className="-mr-2 flex size-11 items-center justify-center rounded-full text-destructive hover:bg-danger-soft"
                            onClick={() => onChange(drafts.filter((d) => d.id !== draft.id))}
                        >
                            <Trash2 className="size-[18px]" aria-hidden />
                        </button>
                    </div>
                    <DraftFields
                        draft={draft}
                        errors={{ description: errors[`services.${i}.description`], price: errors[`services.${i}.amountCentavos`] }}
                        onChange={(next) => onChange(drafts.map((d) => (d.id === next.id ? next : d)))}
                    />
                </article>
            ))}
            {errors.services && <p className="text-sm text-destructive">{errors.services}</p>}
            {drafts.length > 0 && <AddButton onClick={add} />}
        </section>
    );
}

export function DraftsTotal({ drafts }: { drafts: ServiceDraft[] }) {
    if (drafts.length > 0) return <ServicesTotal centavos={draftsTotal(drafts)} />;
    return (
        <section aria-label="Summary for this Appointment" className="flex items-baseline justify-between gap-3 rounded-lg bg-card p-4 shadow-sm">
            <span className="text-sm text-muted-foreground">Total due</span>
            <span className="font-bold tabular-nums">₱0</span>
        </section>
    );
}

export function ServicesTotal({ centavos }: { centavos: number }) {
    return (
        <section
            aria-label="Summary for this Appointment"
            className="flex flex-wrap items-baseline justify-between gap-x-3 rounded-xl bg-primary p-5 text-primary-foreground"
        >
            <span className="text-xs font-bold uppercase leading-4 tracking-[0.08em] text-secondary">Services total</span>
            <span aria-live="polite" className="text-[28px] font-bold leading-[34px] tracking-tight tabular-nums">
                {formatPesos(centavos)}
            </span>
        </section>
    );
}

type SavedProps = { appointmentId: string; services: AppointmentServices; readOnly: boolean; refresh: () => Promise<void> };

// Services already saved with the note. They can be added to and crossed out on any day, never edited.
export function SavedServices({ appointmentId, services, readOnly, refresh }: SavedProps) {
    const [adding, setAdding] = useState(false);
    const counted = services.lines.filter((l) => !l.crossedOut).length;
    return (
        <section aria-labelledby="services-heading" className="flex flex-col gap-3">
            <ServicesHeading count={counted} />
            {/* Not "no charge": a note from before Services existed may have been charged on paper. */}
            {services.lines.length === 0 && (
                <p className="rounded-lg bg-card p-4 text-muted-foreground shadow-sm">No Services recorded for this Appointment.</p>
            )}
            {services.lines.map((line) => (
                <SavedService key={line.id} appointmentId={appointmentId} line={line} readOnly={readOnly} refresh={refresh} />
            ))}
            {!readOnly && !adding && <AddButton onClick={() => setAdding(true)} />}
            {!readOnly && adding && <AddService appointmentId={appointmentId} refresh={refresh} onDone={() => setAdding(false)} />}
        </section>
    );
}

function SavedService({ appointmentId, line, readOnly, refresh }: Omit<SavedProps, 'services'> & { line: ServiceLine }) {
    const [crossing, setCrossing] = useState(false);
    const out = line.crossedOut;
    return (
        <article className={cn('flex flex-col rounded-lg bg-card px-4 shadow-sm', out || readOnly ? 'py-4' : 'pb-1 pt-4')}>
            <div className="flex items-start justify-between gap-3">
                <span className={cn('min-w-0 wrap-anywhere font-bold', out && 'font-medium text-muted-foreground line-through')}>{line.description}</span>
                <span className={cn('shrink-0 font-bold tabular-nums', out && 'font-medium text-muted-foreground line-through')}>
                    {formatPesos(line.amountCentavos)}
                </span>
            </div>
            {line.addedOn && <p className="text-sm text-muted-foreground">Added {formatDate(line.addedOn)}</p>}
            {out && (
                <p className="mt-1 text-sm wrap-anywhere">
                    <b className="text-destructive">Crossed out:</b> {out.reason}
                    <span className="block text-muted-foreground">
                        {out.by ?? 'a former user'} · {formatDate(clinicDateOf(out.at))}
                    </span>
                </p>
            )}
            {!out && !readOnly && !crossing && (
                <button
                    type="button"
                    aria-label={`Cross out ${line.description}`}
                    className="h-11 w-fit text-sm font-bold text-destructive"
                    onClick={() => setCrossing(true)}
                >
                    Cross out
                </button>
            )}
            {!out && !readOnly && crossing && <CrossOut appointmentId={appointmentId} line={line} refresh={refresh} onDone={() => setCrossing(false)} />}
        </article>
    );
}

// Both small forms below save the same way: field messages on a 400, the server's own words on a 409.
function useServiceSave(send: () => Promise<Parameters<typeof saveResult>[0]>, refresh: () => Promise<void>, onDone: () => void) {
    const [errors, setErrors] = useState<FieldErrors>({});
    const save = useMutation({
        mutationFn: async () => {
            const res = await send();
            if (res.status === 409) {
                await refresh();
                throw new Refused(((await res.json()) as { error: string }).error);
            }
            return saveResult<unknown>(res);
        },
        onSuccess: async (result) => {
            if (!result.ok) return setErrors(result.errors);
            await refresh();
            onDone();
        },
    });
    function onSubmit(event: FormEvent) {
        event.preventDefault();
        if (!save.isPending) save.mutate();
    }
    return { errors, save, onSubmit };
}

function SaveButtons({ save, label, onCancel }: { save: { isPending: boolean; error: Error | null }; label: string; onCancel: () => void }) {
    return (
        <>
            {save.error && (
                <p role="alert" className="rounded-md bg-danger-soft p-3 text-destructive">
                    {save.error instanceof Refused ? save.error.message : "Couldn't save. Check your connection and try again."}
                </p>
            )}
            <div className="flex gap-2">
                <Button type="button" variant="secondary" className="h-12 flex-1" disabled={save.isPending} onClick={onCancel}>
                    Cancel
                </Button>
                <Button type="submit" disabled={save.isPending} className="h-12 flex-1 text-base font-bold">
                    {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
                    {label}
                </Button>
            </div>
        </>
    );
}

function AddService({ appointmentId, refresh, onDone }: { appointmentId: string; refresh: () => Promise<void>; onDone: () => void }) {
    const [draft, setDraft] = useState(newDraft);
    const { errors, save, onSubmit } = useServiceSave(
        () => api.api.appointments[':id'].services.$post({ param: { id: appointmentId }, json: toInput(draft) }),
        refresh,
        onDone,
    );
    return (
        <form onSubmit={onSubmit} noValidate aria-label="Add service" className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-sm">
            <DraftFields draft={draft} errors={{ description: errors.description, price: errors.amountCentavos }} onChange={setDraft} />
            <SaveButtons save={save} label="Save service" onCancel={onDone} />
        </form>
    );
}

function CrossOut({ appointmentId, line, refresh, onDone }: { appointmentId: string; line: ServiceLine; refresh: () => Promise<void>; onDone: () => void }) {
    const [reason, setReason] = useState('');
    const { errors, save, onSubmit } = useServiceSave(
        () => api.api.appointments[':id'].services[':serviceId']['cross-out'].$post({ param: { id: appointmentId, serviceId: line.id }, json: { reason } }),
        refresh,
        onDone,
    );
    return (
        <form onSubmit={onSubmit} noValidate aria-label={`Cross out ${line.description}`} className="mb-3 mt-3 flex flex-col gap-4 border-t pt-3">
            <TextArea id={`cross-out-${line.id}`} label="Reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} />
            <p className="-mt-2 text-sm text-muted-foreground">The line stays visible and stops counting. This can't be undone.</p>
            <SaveButtons save={save} label="Cross out" onCancel={onDone} />
        </form>
    );
}

// The Services box under an Appointment on the Patient Record.
export function TimelineServices({ services }: { services: AppointmentServices }) {
    const showTotal = services.lines.length > 1 || services.lines.some((l) => l.crossedOut);
    return (
        <dl aria-label="Services" className="flex flex-col rounded-md bg-muted px-3 py-0.5 text-sm">
            {services.lines.map((l) => (
                <div key={l.id} className="flex min-h-9 items-center justify-between gap-3 border-t py-1.5 first:border-t-0">
                    <dt className={cn('min-w-0 wrap-anywhere', l.crossedOut && 'text-muted-foreground')}>
                        <span className={cn(l.crossedOut && 'line-through')}>{l.description}</span>
                        {l.crossedOut && <span className="block text-xs font-semibold text-destructive">Crossed out</span>}
                    </dt>
                    <dd className={cn('shrink-0 font-semibold tabular-nums', l.crossedOut && 'text-muted-foreground line-through')}>
                        {formatPesos(l.amountCentavos)}
                    </dd>
                </div>
            ))}
            {showTotal && (
                <div className="flex min-h-9 items-center justify-between gap-3 border-t py-1.5 font-bold">
                    <dt>Total</dt>
                    <dd className="tabular-nums">{formatPesos(services.totalCentavos)}</dd>
                </div>
            )}
        </dl>
    );
}
