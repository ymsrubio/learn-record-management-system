import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { CalendarDays, Check, Hourglass, Info, Loader2, Phone, X } from 'lucide-react';
import { AppointmentWarnings } from '@/components/AppointmentWarnings';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/Field';
import { api } from '@/lib/api';
import { appointmentDate, spokenTime } from '@/lib/appointment-time';
import { useAppointmentWarnings } from '@/lib/appointment-warnings';
import { PossibleDuplicates } from '@/components/PossibleDuplicates';
import { saveResult, type FieldErrors } from '@/lib/queries';

// Quick add takes no duration, so the server books 30 minutes.
const DURATION = 30;

type Created = { patient: { id: string }; appointmentId: string | null };

// Quick add, for a phone call (docs/design-brief.md section 5): name and phone, and optionally
// the first Appointment in the same request. The new Patient is Pending Intake.
// `?name=` prefills the name, for "No patient matches" on the Patients screen.
export function AddPatient() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [params] = useSearchParams();
    const [fullName, setFullName] = useState(params.get('name') ?? '');
    const [mobilePhone, setMobilePhone] = useState('');
    const [withAppointment, setWithAppointment] = useState(false);
    const [date, setDate] = useState('');
    const [time, setTime] = useState('');
    const [reason, setReason] = useState('');
    const [errors, setErrors] = useState<FieldErrors>({});
    const [saved, setSaved] = useState<Created | null>(null);

    const check = useAppointmentWarnings({ date, time, durationMinutes: DURATION }, withAppointment && saved === null);

    const save = useMutation({
        // TanStack Query's useMutation wraps a write: it tracks pending/error state for us.
        // Under it is one request: POST /api/patients with this JSON body.
        mutationFn: async () => {
            const res = await api.api.patients.$post({
                json: {
                    fullName,
                    mobilePhone,
                    appointment: withAppointment ? { date, time, reason: reason.trim() || null } : null,
                },
            });
            return saveResult<Created>(res);
        },
        onSuccess: async (result) => {
            if (!result.ok) return setErrors(result.errors);
            setErrors({});
            await queryClient.invalidateQueries({ queryKey: ['patients'] });
            setSaved(result.data);
        },
    });

    // What was typed goes along to Create appointment. The reason is about someone's health, so it
    // travels in the router's state and never in the address.
    const bookingFor = (patientId: string) => {
        const to = new URLSearchParams({ patientId });
        if (withAppointment && date) to.set('date', date);
        if (withAppointment && time) to.set('time', time);
        return `/appointments/new?${to}`;
    };

    function onSubmit(event: FormEvent) {
        event.preventDefault();
        if (!save.isPending) save.mutate();
    }

    if (saved) {
        return (
            <div className="mx-auto flex max-w-[480px] flex-col gap-6 pt-6" role="status">
                <div className="flex flex-col items-center gap-2 text-center">
                    <span aria-hidden className="mb-4 flex size-16 items-center justify-center rounded-full bg-success-soft text-success">
                        <Check className="size-8" />
                    </span>
                    <h1 className="max-w-full text-[24px] font-bold leading-[30px] tracking-tight wrap-anywhere">{fullName.trim()} added</h1>
                    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-warning-soft px-2 text-xs font-semibold text-warning">
                        <Hourglass className="size-3.5" aria-hidden />
                        Pending Intake
                    </span>
                </div>
                {saved.appointmentId && (
                    <>
                        <Link to={`/appointments/${saved.appointmentId}`} className="flex flex-col gap-1 rounded-lg bg-card p-4 shadow-sm">
                            <span className="flex items-center justify-between">
                                <span className="text-xs font-semibold uppercase tracking-[0.06em] text-muted-foreground">Appointment</span>
                                <span className="inline-flex h-6 items-center gap-1 rounded-full bg-secondary px-2 text-xs font-semibold text-signal">
                                    <CalendarDays className="size-3.5" aria-hidden />
                                    Scheduled
                                </span>
                            </span>
                            <span className="text-xl font-semibold leading-7">{spokenTime(date, time, DURATION)}</span>
                            <span className="text-muted-foreground wrap-anywhere">
                                {appointmentDate(date)}
                                {reason.trim() && ` · ${reason.trim()}`}
                            </span>
                        </Link>
                        <p className="flex gap-2 text-sm text-muted-foreground">
                            <Phone className="mt-px size-[18px] shrink-0" aria-hidden />
                            Read the date and time back before you end the call.
                        </p>
                    </>
                )}
                <div className="flex flex-col gap-2">
                    {saved.appointmentId && (
                        <Button asChild variant="secondary" className="h-12 text-base font-bold">
                            <Link to={`/appointments/${saved.appointmentId}`}>View appointment</Link>
                        </Button>
                    )}
                    <Button asChild className="h-12 text-base font-bold">
                        <Link to={`/patients/${saved.patient.id}`}>Open Patient Record</Link>
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <form onSubmit={onSubmit} noValidate className="mx-auto flex max-w-[480px] flex-col gap-4">
            <div className="flex items-center gap-1">
                <button
                    type="button"
                    aria-label="Close"
                    onClick={() => navigate(-1)}
                    className="-ml-2 flex size-11 items-center justify-center rounded-full hover:bg-accent"
                >
                    <X className="size-[22px]" aria-hidden />
                </button>
                <h1 className="text-[20px] font-bold leading-7 tracking-tight">Add patient</h1>
            </div>

            <Field
                id="fullName"
                label="Full name"
                type="text"
                autoComplete="off"
                autoFocus
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                error={errors.fullName}
            />
            <Field
                id="mobilePhone"
                label="Phone"
                type="tel"
                inputMode="tel"
                placeholder="0917 123 4567"
                value={mobilePhone}
                onChange={(e) => setMobilePhone(e.target.value)}
                error={errors.mobilePhone}
            />

            <PossibleDuplicates
                name={fullName}
                phone={mobilePhone}
                action={(p) => (
                    <Button asChild variant="secondary" className="h-11 w-full font-bold">
                        <Link to={bookingFor(p.id)} state={withAppointment ? { reason } : null}>
                            Use this patient
                        </Link>
                    </Button>
                )}
            />

            <label className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg bg-card px-4 py-3 shadow-sm">
                <input
                    type="checkbox"
                    checked={withAppointment}
                    onChange={(e) => setWithAppointment(e.target.checked)}
                    className="size-6 shrink-0 accent-signal"
                />
                <span className="flex flex-col">
                    <span className="font-bold">Create an appointment now</span>
                    <span className="text-sm text-muted-foreground">Date, time and reason</span>
                </span>
            </label>

            {withAppointment && (
                <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-2 gap-3">
                        <Field
                            id="date"
                            label="Date"
                            type="date"
                            value={date}
                            onChange={(e) => setDate(e.target.value)}
                            error={errors['appointment.date']}
                        />
                        <Field
                            id="time"
                            label="Time"
                            type="time"
                            value={time}
                            onChange={(e) => setTime(e.target.value)}
                            error={errors['appointment.time']}
                        />
                    </div>
                    <AppointmentWarnings {...check} unsaved />
                    <Field
                        id="reason"
                        label="Reason (optional)"
                        type="text"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        error={errors['appointment.reason']}
                    />
                </div>
            )}

            <p className="flex gap-2 text-sm text-muted-foreground">
                <Info className="mt-px size-[18px] shrink-0" aria-hidden />
                The patient is saved as Pending Intake. The Intake is done at the clinic.
            </p>

            {save.isError && (
                <p role="alert" className="rounded-md bg-[var(--danger-soft)] p-3 text-destructive">
                    Couldn't save. Check your connection and try again.
                </p>
            )}

            <Button type="submit" disabled={save.isPending} className="h-12 text-base font-bold">
                {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
                {save.isPending ? 'Saving…' : 'Save patient'}
            </Button>
        </form>
    );
}
