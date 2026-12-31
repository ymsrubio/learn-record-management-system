import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { CalendarPlus, ChevronDown, ChevronLeft, ClipboardCheck, Footprints, Hourglass, Archive, Loader2, MoreVertical, Pencil, Phone, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/Field';
import { IntakeHistory } from '@/components/IntakeHistory';
import { LockBadge } from '@/components/LockBadge';
import { MedicalAlerts } from '@/components/MedicalAlerts';
import { historySummary, otherYear, PatientHistory } from '@/components/PatientHistory';
import { TimelineServices } from '@/components/Services';
import { api } from '@/lib/api';
import { clinicDateOf, clinicParts, formatDate, telHref } from '@/lib/format';
import type { PresentedNote } from '../../../worker/notes/load';
import type { AppointmentServices } from '../../../worker/services/load';
import { patientRecordQuery, saveResult, type FieldErrors } from '@/lib/queries';

const statusLabel = { scheduled: 'Scheduled', completed: 'Completed', cancelled: 'Cancelled', no_show: 'No-show' } as const;

// docs/design-brief.md section 4, canvas record-phone / record-desktop.
export function PatientRecord() {
    const { id = '' } = useParams();
    const { data, isPending, error, refetch } = useQuery(patientRecordQuery(id));

    if (isPending) return <p className="text-muted-foreground">Loading Patient Record…</p>;
    if (error) {
        return (
            <div className="rounded-lg bg-[var(--danger-soft)] p-4 text-destructive">
                <p className="font-semibold">Couldn't load this Patient Record.</p>
                <Button variant="secondary" className="mt-3" onClick={() => refetch()}>
                    Try again
                </Button>
            </div>
        );
    }
    if (data === null) {
        return (
            <div>
                <h1 className="text-2xl font-bold">Patient not found</h1>
                <Link to="/patients" className="mt-2 inline-block font-bold text-signal">
                    Back to Patients
                </Link>
            </div>
        );
    }

    return <LoadedRecord key={data.patient.id} record={data} />;
}

type LoadedPatientRecord = NonNullable<Awaited<ReturnType<NonNullable<ReturnType<typeof patientRecordQuery>['queryFn']>>>>;

function LoadedRecord({ record }: { record: LoadedPatientRecord }) {
    const { patient, alerts, timeline, details, guardian, consentGivenOn, medicalHistory, dentalHistory } = record;
    const [editing, setEditing] = useState(false);
    // Only below lg, where Details would push the History down. On desktop they always show.
    const [detailsOpen, setDetailsOpen] = useState(false);
    const first = patient.fullName.split(/\s+/)[0];
    const archived = patient.flags.archived;
    const facts = [
        patient.birthdate ? `${patient.age} yrs · born ${formatDate(patient.birthdate)}` : 'No birthdate yet',
        details.sex && (details.sex === 'female' ? 'Female' : 'Male'),
    ];

    return (
        <div className="flex flex-col gap-3 pb-20 md:gap-4 md:pb-0">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 lg:grid-cols-[minmax(0,1fr)_auto_auto]">
                <Link to="/patients" className="-ml-2 flex h-11 w-fit items-center gap-1 px-2 font-bold text-signal lg:col-span-3">
                    <ChevronLeft className="size-5" aria-hidden />
                    Patients
                </Link>
                {!archived && (
                    <OverflowMenu
                        patientId={patient.id}
                        onEdit={() => {
                            setDetailsOpen(true);
                            setEditing(true);
                        }}
                    />
                )}
                <section aria-label="Patient" className="col-span-2 flex items-start gap-3.5 pt-1 lg:col-span-1 lg:col-start-1 lg:row-start-2">
                    <span
                        aria-hidden
                        className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-xl font-bold text-primary-foreground lg:hidden"
                    >
                        {initialsOf(patient.fullName)}
                    </span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                        <h1 className="text-[28px] font-bold leading-[34px] tracking-tight wrap-anywhere">{patient.fullName}</h1>
                        <p className="text-sm text-muted-foreground">
                            {facts.filter(Boolean).join(' · ')}
                            {patient.mobilePhone && (
                                <a href={telHref(patient.mobilePhone)} className="ml-3 hidden items-center gap-1.5 font-semibold text-signal lg:inline-flex">
                                    <Phone className="size-4" aria-hidden />
                                    {patient.mobilePhone}
                                </a>
                            )}
                        </p>
                        {(patient.flags.pendingIntake || archived) && (
                            <div className="mt-1 flex flex-wrap gap-2">
                                {patient.flags.pendingIntake && (
                                    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-warning-soft px-2 text-xs font-semibold text-warning">
                                        <Hourglass className="size-3.5" aria-hidden />
                                        Pending Intake
                                    </span>
                                )}
                                {archived && (
                                    <span className="inline-flex h-6 items-center rounded-full bg-muted px-2 text-xs font-semibold text-muted-foreground ring-1 ring-border">
                                        Archived
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                </section>
                {!archived && <Actions patientId={patient.id} pendingIntake={patient.flags.pendingIntake} />}
            </div>

            <MedicalAlerts alerts={alerts} pendingIntake={patient.flags.pendingIntake} consentGivenOn={consentGivenOn} />

            {archived && <ArchivedBanner patientId={patient.id} />}

            <div className="flex gap-2 lg:hidden">
                {patient.mobilePhone && (
                    <a
                        href={telHref(patient.mobilePhone)}
                        className="flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-card px-3 font-semibold shadow-sm"
                    >
                        <Phone className="size-[18px] shrink-0" aria-hidden />
                        <span className="min-w-0 wrap-anywhere">{patient.mobilePhone}</span>
                    </a>
                )}
                <button
                    type="button"
                    aria-expanded={detailsOpen}
                    aria-controls="patient-details"
                    onClick={() => setDetailsOpen(!detailsOpen)}
                    className={`flex h-12 items-center justify-center gap-1.5 rounded-full bg-card px-[18px] font-semibold shadow-sm ${patient.mobilePhone ? '' : 'flex-1'}`}
                >
                    Details
                    <ChevronDown className={`size-4 ${detailsOpen ? 'rotate-180' : ''}`} aria-hidden />
                </button>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start lg:gap-5">
                <div className="flex flex-col gap-3 lg:gap-4">
                    {patient.flags.pendingIntake && !archived && (
                        <section className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-sm">
                            <h2 className="flex items-center gap-3 font-bold">
                                <span className="flex size-10 items-center justify-center rounded-full bg-accent text-signal">
                                    <ClipboardCheck className="size-5" aria-hidden />
                                </span>
                                Intake not done yet
                            </h2>
                            <p>At the clinic, hand {first} the phone to fill in:</p>
                            <ul className="list-disc pl-5 text-muted-foreground">
                                <li>Personal details</li>
                                <li>Medical History</li>
                                <li>Consent under the Data Privacy Act</li>
                            </ul>
                        </section>
                    )}

                    <section
                        id="patient-details"
                        aria-label="Details"
                        className={`overflow-hidden rounded-lg bg-card shadow-sm lg:block ${detailsOpen ? '' : 'hidden'}`}
                    >
                        <h2 className="hidden px-4 pt-4 font-bold lg:block">Details</h2>
                        {editing ? (
                            <EditDetails
                                id={patient.id}
                                initial={patient}
                                onDone={() => setEditing(false)}
                            />
                        ) : (
                            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4 lg:grid-cols-1">
                                {guardian && (
                                    <Detail
                                        wide
                                        label="Guardian"
                                        value={
                                            <>
                                                {guardian.name} ({guardian.relationship})
                                                <PhoneLink phone={guardian.phone} />
                                            </>
                                        }
                                    />
                                )}
                                <Detail label="Landline" value={details.landline && <PhoneLink phone={details.landline} />} />
                                <Detail label="Occupation" value={details.occupation} />
                                <Detail wide label="Email" value={details.email} />
                                <Detail wide label="Address" value={details.address} />
                                <Detail
                                    wide
                                    label="Emergency contact"
                                    value={
                                        details.emergencyContactName && (
                                            <>
                                                {details.emergencyContactName}
                                                {details.emergencyContactPhone && <PhoneLink phone={details.emergencyContactPhone} />}
                                            </>
                                        )
                                    }
                                />
                                <Detail label="Previous surname" value={details.previousSurname} />
                                <Detail label="Consent given" value={consentGivenOn && formatDate(consentGivenOn)} />
                                <Detail wide label="Brief patient history" value={details.patientHistory} />
                            </dl>
                        )}
                        <IntakeHistory dental={dentalHistory} medical={medicalHistory} />
                    </section>

                    <section
                        aria-label="Odontogram"
                        className="flex items-center gap-3.5 rounded-lg border border-dashed border-input px-4 py-2.5 text-muted-foreground"
                    >
                        <ToothIcon />
                        <div>
                            <h2 className="font-bold text-foreground">Odontogram</h2>
                            <p className="text-sm">The tooth chart will appear here later.</p>
                        </div>
                    </section>
                </div>

                <section aria-label="Timeline" className="flex flex-col gap-2">
                    <div className="mt-2 flex items-baseline justify-between gap-3 lg:mt-0">
                        <h2 className="text-xl font-bold">History</h2>
                        <span className="text-sm text-muted-foreground">{historySummary(timeline)}</span>
                    </div>
                    {timeline.length === 0 && (
                        <p className="rounded-lg bg-card p-4 text-muted-foreground shadow-sm">
                            {archived ? 'No appointments.' : 'No appointments yet.'}
                        </p>
                    )}
                    <PatientHistory timeline={timeline}>
                        {(a) => <TimelineAppointment key={a.id} appointment={a} archived={archived} />}
                    </PatientHistory>
                </section>
            </div>
        </div>
    );
}

// 'Maria Santos' -> 'MS'
function initialsOf(fullName: string) {
    const words = fullName.trim().split(/\s+/);
    const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
    return picked.map((word) => [...word][0]?.toUpperCase()).join('');
}

// Above the bottom nav on a phone, beside the name on desktop. A Patient still Pending Intake needs the
// Intake first, so Start Intake is the main button there and the other two shrink to icons on a phone.
function Actions({ patientId, pendingIntake }: { patientId: string; pendingIntake: boolean }) {
    const label = pendingIntake ? 'sr-only lg:not-sr-only' : '';
    const size = pendingIntake ? 'h-12 w-12 px-0 lg:w-auto lg:px-5' : 'h-12 px-3 text-base font-bold max-[374px]:[&_svg]:hidden lg:px-5';
    return (
        <div className="fixed inset-x-0 bottom-[76px] z-10 flex gap-2 bg-background px-5 pb-3 pt-2 md:static md:col-span-2 md:p-0 md:pt-3 lg:col-span-1 lg:col-start-3 lg:row-start-2 lg:pt-0">
            <Button asChild variant="secondary" className={size}>
                <Link to={`/appointments/new?walkin=1&patientId=${patientId}`}>
                    <Footprints aria-hidden />
                    <span className={label}>Walk-in</span>
                </Link>
            </Button>
            <Button asChild variant={pendingIntake ? 'secondary' : 'default'} className={pendingIntake ? size : `${size} flex-1 px-2`}>
                <Link to={`/appointments/new?patientId=${patientId}`}>
                    <CalendarPlus aria-hidden />
                    <span className={label}>Create appointment</span>
                </Link>
            </Button>
            {pendingIntake && (
                <Button asChild className="h-12 flex-1 text-base font-bold">
                    <Link to={`/patients/${patientId}/intake`}>
                        <ClipboardCheck aria-hidden />
                        Start Intake
                    </Link>
                </Button>
            )}
        </div>
    );
}

// lucide-react has no tooth, so this is the one drawn on the canvas.
function ToothIcon() {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="size-5 shrink-0" aria-hidden>
            <path d="M7 3C4.8 3 3 4.8 3 7.2c0 2 .8 3.3 1.4 4.8.6 1.6.8 4 1.3 6.4.3 1.7 1 3.6 2.1 3.6 1.3 0 1.5-2.2 1.9-4 .3-1.4.8-2.5 2.3-2.5s2 1.1 2.3 2.5c.4 1.8.6 4 1.9 4 1.1 0 1.8-1.9 2.1-3.6.5-2.4.7-4.8 1.3-6.4.6-1.5 1.4-2.8 1.4-4.8C21 4.8 19.2 3 17 3c-1.9 0-3 1-5 1S8.9 3 7 3z" />
        </svg>
    );
}

function TimelineAppointment({ appointment: a, archived }: { appointment: LoadedPatientRecord['timeline'][number]; archived: boolean }) {
    const when = clinicParts(a.startAt);
    const year = otherYear(a.startAt);
    return (
        <div className="rounded-lg bg-card shadow-sm">
            <Link to={`/appointments/${a.id}`} className="flex items-start gap-3.5 px-4 py-3">
                <span className="flex w-9 shrink-0 flex-col items-center">
                    <span className="text-[22px] font-bold leading-[26px]">{when.day}</span>
                    <span className="text-[11px] font-bold leading-[14px] tracking-[0.08em] text-muted-foreground">
                        {when.month}
                    </span>
                    {year && <span className="text-[11px] font-semibold leading-[14px] text-muted-foreground">{year}</span>}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-bold">{a.reason ?? 'Appointment'}</span>
                        <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-signal">
                            {statusLabel[a.status]}
                        </span>
                    </span>
                    <span className="text-sm text-muted-foreground">{when.time}</span>
                </span>
            </Link>
            {a.note && <TimelineNote appointmentId={a.id} note={a.note} services={a.services} />}
            {!a.note && a.status === 'completed' && !archived && (
                <Link to={`/appointments/${a.id}/note`} className="flex h-11 items-center border-t px-4 font-bold text-signal">
                    Write Treatment Note
                </Link>
            )}
        </div>
    );
}

function TimelineNote({ appointmentId, note, services }: { appointmentId: string; note: PresentedNote; services: AppointmentServices }) {
    return (
        <div className="flex flex-col gap-2 border-t px-4 py-3">
            <Link to={`/appointments/${appointmentId}/note`} className="flex flex-col gap-1">
                <span className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Treatment Note</span>
                    {note.locked && <LockBadge />}
                </span>
                <span className="line-clamp-3 whitespace-pre-wrap"><b>Findings:</b> {note.findings}</span>
                <span className="line-clamp-3 whitespace-pre-wrap"><b>Treatment done:</b> {note.treatmentDone}</span>
                {note.nextSteps && <span className="line-clamp-3 whitespace-pre-wrap"><b>Next steps:</b> {note.nextSteps}</span>}
            </Link>
            {services.lines.length > 0 && (
                <Link to={`/appointments/${appointmentId}/note`} aria-label="Open the Services">
                    <TimelineServices services={services} />
                </Link>
            )}
            {note.amendments.map((am) => (
                <div key={am.id} className="rounded-md bg-muted p-3 ring-1 ring-border">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">Amendment</p>
                    <p className="whitespace-pre-wrap">{am.text}</p>
                    <p className="text-sm text-muted-foreground">
                        {am.writtenBy ?? 'a former user'} · {formatDate(clinicDateOf(am.writtenAt))}, {clinicParts(am.writtenAt).time}
                    </p>
                </div>
            ))}
        </div>
    );
}

// On its own line, so the tap target is a full 44px high and does not crowd the name above it.
function PhoneLink({ phone }: { phone: string }) {
    return (
        <a href={telHref(phone)} className="flex min-h-11 w-fit items-center font-bold text-signal">
            {phone}
        </a>
    );
}

function Detail({ label, value, wide }: { label: string; value?: ReactNode; wide?: boolean }) {
    return (
        <div className={`flex min-w-0 flex-col ${wide ? 'col-span-full' : ''}`}>
            <dt className="text-[11px] font-semibold uppercase leading-4 tracking-[0.06em] text-muted-foreground">{label}</dt>
            <dd className={value ? 'whitespace-pre-wrap wrap-anywhere' : 'text-muted-foreground'}>{value || 'Not recorded yet'}</dd>
        </div>
    );
}

type Details = { fullName: string; mobilePhone: string | null; birthdate: string | null };

function EditDetails({ id, initial, onDone }: { id: string; initial: Details; onDone: () => void }) {
    const queryClient = useQueryClient();
    const [fullName, setFullName] = useState(initial.fullName);
    const [mobilePhone, setMobilePhone] = useState(initial.mobilePhone ?? '');
    const [birthdate, setBirthdate] = useState(initial.birthdate ?? '');
    const [errors, setErrors] = useState<FieldErrors>({});

    const save = useMutation({
        mutationFn: async () => saveResult(await api.api.patients[':id'].$patch({ param: { id }, json: { fullName, mobilePhone, birthdate: birthdate || null } })),
        onSuccess: async (result) => {
            if (!result.ok) return setErrors(result.errors);
            await queryClient.invalidateQueries({ queryKey: ['patients'] });
            onDone();
        },
    });

    function onSubmit(event: FormEvent) {
        event.preventDefault();
        if (!save.isPending) save.mutate();
    }

    return (
        <form onSubmit={onSubmit} noValidate aria-label="Edit details" className="flex flex-col gap-4 p-4">
            <Field autoFocus id="edit-name" label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} error={errors.fullName} />
            <Field
                id="edit-phone"
                label="Phone"
                type="tel"
                inputMode="tel"
                value={mobilePhone}
                onChange={(e) => setMobilePhone(e.target.value)}
                error={errors.mobilePhone}
            />
            <Field id="edit-birthdate" label="Birthdate" type="date" value={birthdate} onChange={(e) => setBirthdate(e.target.value)} error={errors.birthdate} />
            {save.isError && (
                <p role="alert" className="text-destructive">
                    Couldn't save. Try again.
                </p>
            )}
            <div className="flex gap-2">
                <Button type="button" variant="secondary" className="h-12 flex-1" onClick={onDone}>
                    Cancel
                </Button>
                <Button type="submit" disabled={save.isPending} className="h-12 flex-1">
                    {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
                    Save details
                </Button>
            </div>
        </form>
    );
}

// Archive and Restore are plain POSTs that flip archived_at. Both refetch the record and the
// search lists, so the badge, the banner and the results stay in step with the server.
function useArchiveToggle(patientId: string, action: 'archive' | 'restore') {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => {
            const res = await api.api.patients[':id'][action].$post({ param: { id: patientId } });
            if (!res.ok) throw new Error(`${action} failed with ${res.status}`);
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['patients'] }),
    });
}

function OverflowMenu({ patientId, onEdit }: { patientId: string; onEdit: () => void }) {
    const [open, setOpen] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const archive = useArchiveToggle(patientId, 'archive');

    function close() {
        setOpen(false);
        setConfirming(false);
    }

    return (
        <div className="relative lg:col-start-2 lg:row-start-2">
            <Button variant="ghost" size="icon" className="size-11" aria-label="More actions" aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
                <MoreVertical aria-hidden />
            </Button>
            {open && (
                <div role="menu" className="absolute right-0 top-12 z-20 w-64 rounded-lg bg-card p-2 shadow-lg ring-1 ring-border">
                    {!confirming ? (
                        <>
                            <button
                                role="menuitem"
                                className="flex h-11 w-full items-center gap-2 rounded-md px-3 text-left font-bold hover:bg-muted"
                                onClick={() => {
                                    close();
                                    onEdit();
                                }}
                            >
                                <Pencil className="size-[18px]" aria-hidden />
                                Edit details
                            </button>
                            <button role="menuitem" className="flex h-11 w-full items-center gap-2 rounded-md px-3 text-left font-bold hover:bg-muted" onClick={() => setConfirming(true)}>
                                <Archive className="size-[18px]" aria-hidden />
                                Archive patient
                            </button>
                        </>
                    ) : (
                        <div className="flex flex-col gap-2 p-1">
                            <p className="text-sm">They will leave normal search. Their record stays and you can Restore it.</p>
                            {archive.isError && <p role="alert" className="text-sm text-destructive">Couldn't archive. Try again.</p>}
                            <div className="flex gap-2">
                                <Button variant="secondary" className="h-11 flex-1" onClick={close}>Cancel</Button>
                                <Button className="h-11 flex-1" disabled={archive.isPending} onClick={() => archive.mutate(undefined, { onSuccess: close })}>
                                    {archive.isPending && <Loader2 className="animate-spin" aria-hidden />}
                                    Archive
                                </Button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function ArchivedBanner({ patientId }: { patientId: string }) {
    const restore = useArchiveToggle(patientId, 'restore');
    return (
        <section aria-label="Archived" className="flex flex-col gap-3 rounded-lg bg-muted p-4 ring-1 ring-border sm:flex-row sm:items-center sm:justify-between">
            <p>
                <b>This Patient is Archived.</b> The record is read-only. Restore to make changes.
            </p>
            {restore.isError && <p role="alert" className="text-sm text-destructive">Couldn't restore. Try again.</p>}
            <Button className="h-12 sm:shrink-0" disabled={restore.isPending} onClick={() => restore.mutate()}>
                {restore.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
                Restore
            </Button>
        </section>
    );
}
