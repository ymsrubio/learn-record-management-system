import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Ban, CalendarCheck, CheckCircle2, FileText, Loader2, RotateCcw, UserX, X } from 'lucide-react';
import { AppointmentWarnings, type Warnings } from '@/components/AppointmentWarnings';
import { WalkInStart } from '@/components/WalkInStart';
import { ArchivedNotice } from '@/components/ArchivedNotice';
import { DayPreview } from '@/components/DayPreview';
import { Field } from '@/components/Field';
import { MedicalAlerts } from '@/components/MedicalAlerts';
import { PatientPicker, type PickedPatient } from '@/components/PatientPicker';
import { PossibleDuplicates } from '@/components/PossibleDuplicates';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { appointmentDate } from '@/lib/appointment-time';
import { useAppointmentWarnings } from '@/lib/appointment-warnings';
import { useOpenNote } from '@/lib/open-note';
import { appointmentQuery, saveResult, type FieldErrors } from '@/lib/queries';
import { formatMinutes, minutesOf } from '@/lib/schedule';
import { useDebounced } from '@/lib/useDebounced';
import { useIsWide } from '@/lib/useIsWide';
import { cn } from '@/lib/utils';

type Saved = {
    appointment: { id: string; patientId: string; patientName: string; date: string; time: string };
    warnings: Warnings;
};

const DURATIONS = [15, 30, 45, 60, 90, 120];
const clinicToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());

// /appointments/new creates one (?patientId=, ?date=, ?time= prefill it; ?walkin=1 is the Walk-in
// shortcut, and the router's state may carry a `reason`). /appointments/:id edits one and carries the status actions.
// docs/design-brief.md section 7, canvas appointment-phone-create / -edit / -walkin.
export function AppointmentForm() {
    const { id } = useParams();
    return id ? <EditAppointment id={id} /> : <CreateAppointment />;
}

function Header({ title }: { title: string }) {
    const navigate = useNavigate();
    return (
        <div className="flex items-center gap-1">
            <button
                type="button"
                aria-label="Close"
                onClick={() => navigate(-1)}
                className="-ml-2 flex size-11 items-center justify-center rounded-full hover:bg-accent"
            >
                <X className="size-[22px]" aria-hidden />
            </button>
            <h1 className="text-[20px] font-bold leading-7 tracking-tight">{title}</h1>
        </div>
    );
}

function SaveBar({ pending, disabled = pending, label, pendingLabel }: { pending: boolean; disabled?: boolean; label: string; pendingLabel: string }) {
    return (
        <Button type="submit" disabled={disabled} className="h-12 text-base font-bold">
            {pending && <Loader2 className="animate-spin" aria-hidden />}
            {pending ? pendingLabel : label}
        </Button>
    );
}

// The server refuses to book only an Archived Patient, so a refusal links to where Restore is.
function SaveFailed({ error, patientId }: { error: Error; patientId?: string }) {
    return (
        <div role="alert" className="rounded-md bg-[var(--danger-soft)] p-3 text-destructive">
            <p>{failureText(error, true)}</p>
            {error instanceof Explained && patientId && (
                <Link to={`/patients/${patientId}`} className="flex h-11 w-fit items-center font-bold text-signal">
                    Open the Patient Record
                </Link>
            )}
        </div>
    );
}

function CreateAppointment() {
    const queryClient = useQueryClient();
    const [params] = useSearchParams();
    const walkIn = params.get('walkin') === '1';
    const presetId = params.get('patientId');

    const [patient, setPatient] = useState<PickedPatient | null>(null);
    const [adding, setAdding] = useState(false);
    const [newName, setNewName] = useState('');
    const [newPhone, setNewPhone] = useState('');
    const [date, setDate] = useState(params.get('date') ?? clinicToday());
    const [time, setTime] = useState(params.get('time') ?? '');
    const [duration, setDuration] = useState(30);
    const [reason, setReason] = useState((useLocation().state as { reason?: string } | null)?.reason ?? '');
    const [errors, setErrors] = useState<FieldErrors>({});
    const [saved, setSaved] = useState<Saved | null>(null);

    // ?patientId= arrives from the Patient Record's Create appointment action.
    const preset = useQuery({
        queryKey: ['patients', presetId],
        enabled: presetId !== null && patient === null,
        queryFn: async () => {
            const res = await api.api.patients[':id'].$get({ param: { id: presetId! } });
            return res.ok ? (await res.json()).patient : null;
        },
    });
    const picked = patient ?? (presetId && preset.data ? { id: preset.data.id, fullName: preset.data.fullName } : null);

    // A phone has no room for the day beside the form, so it does not ask for it either.
    const previewDate = useDebounced(date);
    const showPreview = useIsWide() && !walkIn && previewDate !== '';

    const check = useAppointmentWarnings({ date, time, durationMinutes: duration }, !walkIn && saved === null);

    const save = useMutation({
        mutationFn: async (): Promise<{ ok: true; data: Saved } | { ok: false; errors: FieldErrors }> => {
            let patientId = picked?.id;
            if (adding) {
                const created = await saveResult<{ patient: PickedPatient }>(
                    await api.api.patients.$post({ json: { fullName: newName, mobilePhone: newPhone, appointment: null } }),
                );
                if (!created.ok) return created;
                patientId = created.data.patient.id;
                // The Patient is saved now. Pick them, so that if the Appointment is refused, saving
                // again books this record instead of creating another one.
                setPatient({ id: patientId, fullName: created.data.patient.fullName });
                setAdding(false);
                void queryClient.invalidateQueries({ queryKey: ['patients'] });
            }
            if (!patientId) return { ok: false, errors: { patientId: 'Choose a patient.' } };

            const res = walkIn
                ? await api.api.appointments['walk-in'].$post({ json: { patientId, reason } })
                : await api.api.appointments.$post({ json: { patientId, date, time, durationMinutes: duration, reason } });
            await throwIfRefused(res);
            return saveResult<Saved>(res);
        },
        onSuccess: async (result) => {
            if (!result.ok) return setErrors(result.errors);
            setErrors({});
            await queryClient.invalidateQueries({ queryKey: ['patients'] });
            // Only mark them stale. Refetching here would run this form's own check again, which would
            // find the Appointment just saved and hold up the next line until it answered.
            await queryClient.invalidateQueries({ queryKey: ['appointments'], refetchType: 'none' });
            setSaved(result.data);
        },
    });

    function onSubmit(event: FormEvent) {
        event.preventDefault();
        if (!save.isPending) save.mutate();
    }

    if (saved) {
        return (
            <div className="mx-auto flex max-w-[480px] flex-col gap-4">
                <h1 className="text-[24px] font-bold leading-[30px] tracking-tight" role="status">
                    {walkIn ? 'Walk-in started' : 'Appointment saved'}
                </h1>
                <p className="text-muted-foreground">
                    {saved.appointment.patientName} · {appointmentDate(saved.appointment.date)}, {formatMinutes(minutesOf(saved.appointment.time))}
                </p>
                <AppointmentWarnings warnings={saved.warnings} />
                <Button asChild className="h-12">
                    <Link to={`/patients/${saved.appointment.patientId}`}>Go to Patient Record</Link>
                </Button>
                <Button asChild variant="secondary" className="h-12">
                    <Link to={`/appointments/${saved.appointment.id}`}>Edit appointment</Link>
                </Button>
            </div>
        );
    }

    return (
        <div className={cn(!walkIn && 'lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-6')}>
            <form onSubmit={onSubmit} noValidate className={cn('mx-auto flex w-full max-w-[480px] flex-col gap-4', !walkIn && 'lg:max-w-none')}>
                <Header title={walkIn ? 'Walk-in' : 'Create appointment'} />

                {walkIn && <WalkInStart />}

                {adding ? (
                    <div className="flex flex-col gap-4 rounded-lg bg-card p-4 shadow-sm">
                        <h2 className="font-bold">New patient</h2>
                        <Field id="new-name" label="Full name" autoComplete="off" autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} error={errors.fullName} />
                        <Field id="new-phone" label="Phone" type="tel" inputMode="tel" placeholder="0917 123 4567" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} error={errors.mobilePhone} />
                        <PossibleDuplicates
                            name={newName}
                            phone={newPhone}
                            action={(p) => (
                                <Button
                                    type="button"
                                    variant="secondary"
                                    className="h-11 w-full font-bold"
                                    onClick={() => {
                                        setPatient({ id: p.id, fullName: p.fullName });
                                        setAdding(false);
                                        setErrors({});
                                    }}
                                >
                                    Use this patient
                                </Button>
                            )}
                        />
                        <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
                            Pick an existing patient instead
                        </Button>
                    </div>
                ) : (
                    <PatientPicker value={picked} onChange={setPatient} onAddNew={() => setAdding(true)} error={errors.patientId} />
                )}

                {walkIn ? (
                    <Field
                        id="reason"
                        label="Reason (optional)"
                        placeholder="e.g. Toothache"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        error={errors.reason}
                    />
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-3">
                            <Field id="date" label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
                            <Field id="time" label="Start time" type="time" value={time} onChange={(e) => setTime(e.target.value)} error={errors.time} />
                        </div>
                        <div className="flex flex-col gap-2">
                            <label htmlFor="duration" className="text-sm font-semibold leading-5">
                                Duration
                            </label>
                            <select
                                id="duration"
                                value={duration}
                                onChange={(e) => setDuration(Number(e.target.value))}
                                className="h-12 w-full rounded-md border border-input bg-card px-3 text-base"
                            >
                                {DURATIONS.map((m) => (
                                    <option key={m} value={m}>
                                        {m} minutes
                                    </option>
                                ))}
                            </select>
                        </div>
                        <AppointmentWarnings {...check} unsaved />
                        <Field id="reason" label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} />
                    </>
                )}

                {save.isError && <SaveFailed error={save.error} patientId={picked?.id} />}
                <SaveBar pending={save.isPending} label={walkIn ? 'Start walk-in now' : 'Save appointment'} pendingLabel="Saving…" />
            </form>
            {showPreview && (
                <DayPreview date={previewDate} time={time} durationMinutes={duration} patientName={(adding ? newName.trim() : picked?.fullName) || null} />
            )}
        </div>
    );
}

// A failure whose message is written for the Dentist, by the server or here. Any other gets a general one.
class Explained extends Error {}
// Complete was tapped with edits the server will not take. The fields say what is wrong with each.
class InvalidEdits extends Explained {
    constructor(readonly fields: FieldErrors) {
        super('Not Completed. Fix the fields marked in red, then tap Complete again.');
    }
}

async function throwIfRefused(res: { status: number; json(): Promise<unknown> }) {
    if (res.status === 409) throw new Explained(((await res.json()) as { error: string }).error);
}

const statusActions = [
    { status: 'completed', label: 'Complete', icon: CheckCircle2 },
    { status: 'no_show', label: 'Mark no-show', icon: UserX },
    { status: 'cancelled', label: 'Cancel', icon: Ban },
] as const;

function EditAppointment({ id }: { id: string }) {
    const queryClient = useQueryClient();
    const { data, isPending, error, refetch } = useQuery(appointmentQuery(id));

    if (isPending) return <p className="text-muted-foreground">Loading appointment…</p>;
    if (error) {
        return (
            <div className="rounded-lg bg-[var(--danger-soft)] p-4 text-destructive">
                <p className="font-semibold">Couldn't load this appointment.</p>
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

    const apply = async (next: typeof data) => {
        queryClient.setQueryData(appointmentQuery(id).queryKey, next);
        await queryClient.invalidateQueries({ queryKey: ['patients'] });
    };

    return <EditForm key={data.appointment.id} data={data} onSaved={apply} />;
}

type Loaded = NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof appointmentQuery>['queryFn']>>>>;

function failureText(error: Error | null, saving: boolean) {
    if (error instanceof Explained) return error.message;
    if (saving) return "Couldn't save. Check your connection and try again.";
    return "Couldn't update the status. Try again.";
}

const statusLabel = { scheduled: 'Scheduled', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' } as const;

function EditForm({ data, onSaved }: { data: Loaded; onSaved: (next: Loaded) => Promise<void> }) {
    const { appointment, warnings } = data;
    const [date, setDate] = useState(appointment.date);
    const [time, setTime] = useState(appointment.time);
    const [duration, setDuration] = useState(appointment.durationMinutes);
    const [reason, setReason] = useState(appointment.reason ?? '');
    const [errors, setErrors] = useState<FieldErrors>({});
    const [notice, setNotice] = useState('');

    // The saved Appointment already carries its own warnings, so only other values need a check.
    const changed = date !== appointment.date || time !== appointment.time || duration !== appointment.durationMinutes;
    const check = useAppointmentWarnings({ date, time, durationMinutes: duration, excludeId: appointment.id }, changed);

    const edited = changed || reason.trim() !== (appointment.reason ?? '');

    const saveEdits = async () => {
        const res = await api.api.appointments[':id'].$patch({
            param: { id: appointment.id },
            json: { date, time, durationMinutes: duration, reason },
        });
        await throwIfRefused(res);
        return saveResult<Loaded>(res);
    };

    // Saving and changing the status share this key, so neither can start while the other runs.
    const changeKey = ['appointments', appointment.id, 'change'];
    const save = useMutation({
        mutationKey: changeKey,
        // Offline, the default would pause silently with the buttons disabled. Fail and say so instead.
        networkMode: 'always',
        mutationFn: saveEdits,
        onSuccess: async (result) => {
            if (!result.ok) return setErrors(result.errors);
            setErrors({});
            setNotice('Appointment saved.');
            await onSaved(result.data);
        },
    });

    const queryClient = useQueryClient();
    const openNote = useOpenNote(appointment.id);
    const changeStatus = useMutation({
        mutationKey: changeKey,
        networkMode: 'always',
        mutationFn: async (status: 'scheduled' | 'completed' | 'cancelled' | 'no_show') => {
            // Complete leaves this screen, so edits still in the form are saved first or it does not happen.
            const saveFirst = status === 'completed' && edited;
            if (saveFirst) {
                const result = await saveEdits().catch((error: Error) => {
                    if (error instanceof Explained) throw error;
                    throw new Explained("Couldn't save your changes, so this Appointment is not Completed. Check your connection and try again.");
                });
                if (!result.ok) throw new InvalidEdits(result.errors);
                setErrors({});
                await onSaved(result.data);
            }
            try {
                const res = await api.api.appointments[':id'].status.$post({ param: { id: appointment.id }, json: { status } });
                await throwIfRefused(res);
                if (!res.ok) throw new Error('status');
                return (await res.json()) as Loaded;
            } catch (error) {
                if (saveFirst && !(error instanceof Explained)) {
                    throw new Explained("Your changes are saved, but this Appointment couldn't be Completed. Try again.");
                }
                throw error;
            }
        },
        onError: (error) => {
            if (error instanceof InvalidEdits) setErrors(error.fields);
        },
        onSuccess: async (next, status) => {
            setNotice('');
            const refreshed = onSaved(next);
            if (status === 'completed') openNote();
            await refreshed;
        },
    });

    // `isPending` only updates on the next render, so a fast double tap could get past it.
    const tapStatus = (status: keyof typeof statusLabel) => {
        if (queryClient.isMutating({ mutationKey: changeKey }) > 0) return;
        save.reset();
        setNotice('');
        changeStatus.mutate(status);
    };

    function onSubmit(event: FormEvent) {
        event.preventDefault();
        if (queryClient.isMutating({ mutationKey: changeKey }) > 0) return;
        changeStatus.reset();
        setNotice('');
        save.mutate();
    }

    // On a phone the fields are above the status buttons, out of sight when Complete is tapped.
    const form = useRef<HTMLFormElement>(null);
    useEffect(() => {
        if (changeStatus.error instanceof InvalidEdits) form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();
    }, [changeStatus.error]);

    const busy = save.isPending || changeStatus.isPending;
    const archived = appointment.patientArchived;
    // Anything typed while Complete runs would be lost when the Treatment Note opens.
    const readOnly = archived || changeStatus.isPending;
    const offered = appointment.status === 'scheduled' ? statusActions : [];

    return (
        <form ref={form} onSubmit={onSubmit} noValidate className="mx-auto flex max-w-[480px] flex-col gap-4">
            <Header title="Edit appointment" />

            <section className="flex flex-col gap-1 rounded-lg bg-card px-4 py-3 shadow-sm" aria-label="Appointment">
                <Link to={`/patients/${appointment.patientId}`} className="font-bold text-signal">
                    {appointment.patientName}
                </Link>
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                    <CalendarCheck className="size-4" aria-hidden />
                    <span>Status: {statusLabel[appointment.status]}</span>
                    {appointment.walkIn && <span>· Walk-in</span>}
                </p>
            </section>

            <MedicalAlerts {...appointment.medical} />

            {archived && <ArchivedNotice patientId={appointment.patientId} />}

            <fieldset disabled={readOnly} className="grid min-w-0 grid-cols-2 gap-3">
                <Field id="date" label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={errors.date} />
                <Field id="time" label="Start time" type="time" value={time} onChange={(e) => setTime(e.target.value)} error={errors.time} />
            </fieldset>
            <div className="flex flex-col gap-2">
                <label htmlFor="duration" className="text-sm font-semibold leading-5">
                    Duration
                </label>
                <select
                    id="duration"
                    disabled={readOnly}
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                    className="h-12 w-full rounded-md border border-input bg-card px-3 text-base disabled:opacity-50"
                >
                    {[...new Set([...DURATIONS, appointment.durationMinutes])].sort((a, b) => a - b).map((m) => (
                        <option key={m} value={m}>
                            {m} minutes
                        </option>
                    ))}
                </select>
                {errors.durationMinutes && <p className="text-sm text-destructive">{errors.durationMinutes}</p>}
            </div>
            {changed ? <AppointmentWarnings {...check} unsaved /> : <AppointmentWarnings warnings={warnings} />}
            <Field id="reason" label="Reason (optional)" disabled={readOnly} value={reason} onChange={(e) => setReason(e.target.value)} error={errors.reason} />

            {notice && (
                <p role="status" className="text-sm font-semibold text-muted-foreground">
                    {notice}
                </p>
            )}
            {(save.isError || changeStatus.isError) && (
                <p role="alert" className="rounded-md bg-[var(--danger-soft)] p-3 text-destructive">
                    {failureText(save.error ?? changeStatus.error, save.isError)}
                </p>
            )}

            {!archived && <SaveBar pending={save.isPending} disabled={busy} label="Save changes" pendingLabel="Saving…" />}

            {archived && appointment.statusLocked && (
                <Button asChild variant="secondary" className="h-12">
                    <Link to={`/appointments/${appointment.id}/note`}>
                        <FileText aria-hidden />
                        Open Treatment Note
                    </Link>
                </Button>
            )}

            {!archived && (
                <section aria-label="Status" className="flex flex-col gap-2">
                    <h2 className="font-bold">Status</h2>
                    {offered.map(({ status, label, icon: Icon }) => (
                        <Button
                            key={status}
                            type="button"
                            variant={status === 'completed' ? 'default' : 'secondary'}
                            className="h-12"
                            disabled={busy}
                            onClick={() => tapStatus(status)}
                        >
                            <Icon aria-hidden />
                            {label}
                        </Button>
                    ))}
                    {appointment.status === 'completed' && (
                        <Button asChild className="h-12">
                            <Link to={`/appointments/${appointment.id}/note`}>
                                <FileText aria-hidden />
                                {appointment.statusLocked ? 'Open Treatment Note' : 'Write Treatment Note'}
                            </Link>
                        </Button>
                    )}
                    {appointment.statusLocked && (
                        <p className="text-sm text-muted-foreground">This Appointment has a Treatment Note, so it stays Completed.</p>
                    )}
                    {appointment.status !== 'scheduled' && (
                        <Button
                            type="button"
                            variant="secondary"
                            className="h-12"
                            disabled={busy || appointment.statusLocked}
                            onClick={() => tapStatus('scheduled')}
                        >
                            <RotateCcw aria-hidden />
                            Back to Scheduled
                        </Button>
                    )}
                </section>
            )}
        </form>
    );
}
