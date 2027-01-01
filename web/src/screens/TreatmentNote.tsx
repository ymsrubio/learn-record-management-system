import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { ChevronLeft, Clock, Loader2, MessageSquarePlus, Pencil } from 'lucide-react';
import { ArchivedNotice } from '@/components/ArchivedNotice';
import { LockBadge } from '@/components/LockBadge';
import { MedicalAlerts } from '@/components/MedicalAlerts';
import { DraftsTotal, SavedServices, ServiceDrafts, ServicesTotal, toInput, type ServiceDraft } from '@/components/Services';
import { Button } from '@/components/ui/button';
import { TextArea } from '@/screens/intake/controls';
import { api } from '@/lib/api';
import { clinicParts, formatDate, clinicDateOf } from '@/lib/format';
import { Refused, saveResult, treatmentNoteQuery, type FieldErrors } from '@/lib/queries';

type Loaded = NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof treatmentNoteQuery>['queryFn']>>>>;
type Note = NonNullable<Loaded['note']>;

const writtenOn = (instant: string) => `${formatDate(clinicDateOf(instant))}, ${clinicParts(instant).time}`;

// /appointments/:id/note. docs/design-brief.md section 9, canvas note-phone-new / -editing / -amendments.
// Four states: writing a new note, editing one written today, Locked, Locked with Amendments.
// The server decides what is Locked (`note.locked`); the screen only follows it.
// Services are typed on the new note and saved with it. After that they have their own section, which
// follows different rules: add or cross out on any day, never edit.
export function TreatmentNote() {
    const { id = '' } = useParams();
    const { data, isPending, error, refetch } = useQuery(treatmentNoteQuery(id));
    const [editing, setEditing] = useState(false);
    const [amending, setAmending] = useState(false);
    const refresh = useRefreshNote(id);

    if (isPending) return <p className="text-muted-foreground">Loading Treatment Note…</p>;
    if (error) {
        return (
            <div className="rounded-lg bg-[var(--danger-soft)] p-4 text-destructive">
                <p className="font-semibold">Couldn't load this Treatment Note.</p>
                <Button variant="secondary" className="mt-3" onClick={() => refetch()}>
                    Try again
                </Button>
            </div>
        );
    }
    if (data === null) {
        return (
            <div>
                <h1 className="text-2xl font-bold">Appointment not found</h1>
                <Link to="/schedule" className="mt-2 inline-block font-bold text-signal">
                    Back to Schedule
                </Link>
            </div>
        );
    }

    const { appointment, alerts, pendingIntake, consentGivenOn, patientArchived, note, services } = data;
    const when = clinicParts(appointment.startAt);
    const canWrite = appointment.status === 'completed' && !patientArchived;

    return (
        <div className="mx-auto flex max-w-[640px] flex-col gap-4 pb-24 md:pb-0 lg:max-w-[984px]">
            <Link to={`/patients/${appointment.patientId}`} className="-ml-2 flex h-11 w-fit items-center gap-1 px-2 font-bold text-signal">
                <ChevronLeft className="size-5" aria-hidden />
                {appointment.patientName}
            </Link>

            <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[24px] font-bold leading-[30px] tracking-tight">Treatment Note and Services</h1>
                {note?.locked && <LockBadge />}
            </div>
            <p className="-mt-3 text-sm text-muted-foreground">
                {formatDate(clinicDateOf(appointment.startAt))}, {when.time}
                {appointment.reason ? ` · ${appointment.reason}` : ''}
            </p>

            <MedicalAlerts alerts={alerts} pendingIntake={pendingIntake} consentGivenOn={consentGivenOn} />

            {patientArchived && <ArchivedNotice patientId={appointment.patientId} />}

            {!note && patientArchived && (
                <p className="rounded-lg bg-card p-4 text-muted-foreground shadow-sm">No Treatment Note was written for this Appointment.</p>
            )}
            {!note && !canWrite && !patientArchived && (
                <p className="rounded-lg bg-card p-4 text-muted-foreground shadow-sm">
                    A Treatment Note can only be written on a Completed Appointment.{' '}
                    <Link to={`/appointments/${appointment.id}`} className="font-bold text-signal">
                        Open the Appointment
                    </Link>
                </p>
            )}
            {!note && canWrite && <NoteForm appointmentId={appointment.id} initial={null} onDone={() => {}} />}
            {note && (
                <div className={COLUMNS}>
                    <div className="flex min-w-0 flex-col gap-4">
                        {editing && !note.locked && !patientArchived ? (
                            <NoteForm appointmentId={appointment.id} initial={note} onDone={() => setEditing(false)} />
                        ) : (
                            <>
                                <NoteBody note={note} />
                                {!note.locked && !patientArchived && (
                                    <Button className="h-12" onClick={() => setEditing(true)}>
                                        <Pencil aria-hidden />
                                        Edit note
                                    </Button>
                                )}
                                {note.locked && !amending && !patientArchived && (
                                    <Button className="h-12" onClick={() => setAmending(true)}>
                                        <MessageSquarePlus aria-hidden />
                                        Add amendment
                                    </Button>
                                )}
                                {note.locked && amending && !patientArchived && (
                                    <AmendmentForm appointmentId={appointment.id} onDone={() => setAmending(false)} />
                                )}
                            </>
                        )}
                        <SavedServices appointmentId={appointment.id} services={services} readOnly={patientArchived} refresh={refresh} />
                    </div>
                    {services.lines.length > 0 && (
                        <div className={SIDE}>
                            <ServicesTotal centavos={services.totalCentavos} />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// One column on a phone. On desktop the total sits beside the note, as on canvas note-desktop.
const COLUMNS = 'flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6';
const SIDE = 'flex flex-col gap-4 lg:sticky lg:top-8';

function NoteBody({ note }: { note: Note }) {
    const sections: [string, string | null][] = [
        ['Findings', note.findings],
        ['Treatment done', note.treatmentDone],
        ['Next steps', note.nextSteps],
    ];
    return (
        <section aria-label="Treatment Note" className="flex flex-col overflow-hidden rounded-lg bg-card shadow-sm">
            {sections.map(([label, text]) => (
                <div key={label} className="flex flex-col border-b px-4 py-3">
                    <h2 className="text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-muted-foreground">{label}</h2>
                    <p className={`whitespace-pre-wrap ${text ? '' : 'text-muted-foreground'}`}>{text || 'None'}</p>
                </div>
            ))}
            <p className="px-4 py-3 text-sm text-muted-foreground">
                Written by {note.writtenBy ?? 'a former user'} · {writtenOn(note.writtenAt)}
            </p>
            {note.amendments.length > 0 && (
                <div aria-label="Amendments" className="flex flex-col gap-2 border-t bg-muted px-4 py-3">
                    <h2 className="font-bold">Amendments</h2>
                    {note.amendments.map((a) => (
                        <div key={a.id} className="rounded-md bg-card p-3 ring-1 ring-border">
                            <p className="whitespace-pre-wrap">{a.text}</p>
                            <p className="mt-1 text-sm text-muted-foreground">
                                {a.writtenBy ?? 'a former user'} · {writtenOn(a.writtenAt)}
                            </p>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}

function useRefreshNote(appointmentId: string) {
    const queryClient = useQueryClient();
    return async () => {
        await queryClient.invalidateQueries({ queryKey: ['appointments', appointmentId] });
        await queryClient.invalidateQueries({ queryKey: ['patients'] });
    };
}

function NoteForm({ appointmentId, initial, onDone }: { appointmentId: string; initial: Note | null; onDone: () => void }) {
    const refresh = useRefreshNote(appointmentId);
    const [findings, setFindings] = useState(initial?.findings ?? '');
    const [treatmentDone, setTreatmentDone] = useState(initial?.treatmentDone ?? '');
    const [nextSteps, setNextSteps] = useState(initial?.nextSteps ?? '');
    const [drafts, setDrafts] = useState<ServiceDraft[]>([]);
    const [errors, setErrors] = useState<FieldErrors>({});

    const save = useMutation({
        mutationFn: async () => {
            const json = { findings, treatmentDone, nextSteps };
            const res = initial
                ? await api.api.appointments[':id'].note.$patch({ param: { id: appointmentId }, json })
                : await api.api.appointments[':id'].note.$post({ param: { id: appointmentId }, json: { ...json, services: drafts.map(toInput) } });
            // 409 note_locked: the clinic day ended while the form was open. Refresh to show the Locked note.
            if (res.status === 409) {
                await refresh();
                throw new Refused(((await res.json()) as { error: string }).error);
            }
            return saveResult<unknown>(res);
        },
        onSuccess: async (result) => {
            if (!result.ok) return setErrors(result.errors);
            setErrors({});
            await refresh();
            onDone();
        },
    });

    // The form is longer than a phone screen, so a refused save goes to the first field to fix.
    const form = useRef<HTMLFormElement>(null);
    useEffect(() => {
        if (Object.keys(errors).length > 0) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
    }, [errors]);

    function onSubmit(event: FormEvent) {
        event.preventDefault();
        if (!save.isPending) save.mutate();
    }

    const fields = (
        <div className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-sm">
            <TextArea id="findings" label="Findings" rows={4} value={findings} onChange={(e) => setFindings(e.target.value)} error={errors.findings} />
            <TextArea id="treatment-done" label="Treatment done" rows={4} value={treatmentDone} onChange={(e) => setTreatmentDone(e.target.value)} error={errors.treatmentDone} />
            <TextArea id="next-steps" label="Next steps (optional)" rows={3} value={nextSteps} onChange={(e) => setNextSteps(e.target.value)} error={errors.nextSteps} />
        </div>
    );
    const failed = save.isError && (
        <p role="alert" className="rounded-md bg-[var(--danger-soft)] p-3 text-destructive">
            {save.error instanceof Refused ? save.error.message : "Couldn't save. Check your connection and try again."}
        </p>
    );
    const submit = (
        <Button type="submit" disabled={save.isPending} className="h-12 flex-1 text-base font-bold">
            {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {initial ? 'Save changes' : 'Save note'}
        </Button>
    );

    if (initial) {
        return (
            <form ref={form} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
                {/* An unlocked note was written today, so its last minute is always tonight, clinic time (worker/notes/rules.ts). */}
                <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-success-soft px-3 text-[13px] font-bold text-success">
                        <Clock className="size-3.5" aria-hidden />
                        Editable until 11:59 PM today
                    </span>
                    <span className="text-xs text-muted-foreground">Saved today, {clinicParts(initial.updatedAt).time}</span>
                </p>
                {fields}
                {failed}
                <div className="flex gap-2">
                    <Button type="button" variant="secondary" className="h-12 flex-1" onClick={onDone}>
                        Cancel
                    </Button>
                    {submit}
                </div>
            </form>
        );
    }

    // Line errors are numbered, so they no longer match once a line is added or removed.
    function changeDrafts(next: ServiceDraft[]) {
        if (next.length !== drafts.length && Object.keys(errors).some((key) => key.startsWith('services'))) {
            setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith('services'))));
        }
        setDrafts(next);
    }

    return (
        <form ref={form} onSubmit={onSubmit} noValidate className={COLUMNS}>
            <div className="flex min-w-0 flex-col gap-6">
                {fields}
                <ServiceDrafts drafts={drafts} errors={errors} onChange={changeDrafts} />
            </div>
            <div className={SIDE}>
                <DraftsTotal drafts={drafts} />
                <p className="flex gap-2 text-sm text-muted-foreground">
                    <Clock className="mt-px size-[18px] shrink-0" aria-hidden />
                    <span>You can edit the note until 11:59 PM today. After that it's Locked. Saved Services can't be edited, only crossed out with a reason.</span>
                </p>
                {failed}
                <div className="flex">{submit}</div>
            </div>
        </form>
    );
}

function AmendmentForm({ appointmentId, onDone }: { appointmentId: string; onDone: () => void }) {
    const refresh = useRefreshNote(appointmentId);
    const [text, setText] = useState('');
    const [errors, setErrors] = useState<FieldErrors>({});

    const save = useMutation({
        mutationFn: async () => saveResult<unknown>(await api.api.appointments[':id'].note.amendments.$post({ param: { id: appointmentId }, json: { text } })),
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

    return (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-sm">
            <TextArea id="amendment" label="Amendment" rows={3} value={text} onChange={(e) => setText(e.target.value)} error={errors.text} />
            <p className="-mt-2 text-sm text-muted-foreground">The original note stays as written. Amendments can't be changed later.</p>
            {save.isError && (
                <p role="alert" className="rounded-md bg-[var(--danger-soft)] p-3 text-destructive">
                    Couldn't save. Check your connection and try again.
                </p>
            )}
            <div className="flex gap-2">
                <Button type="button" variant="secondary" className="h-12 flex-1" onClick={onDone}>
                    Cancel
                </Button>
                <Button type="submit" disabled={save.isPending} className="h-12 flex-1 text-base font-bold">
                    {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
                    Save amendment
                </Button>
            </div>
        </form>
    );
}
