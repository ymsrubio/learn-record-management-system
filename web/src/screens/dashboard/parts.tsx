import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Ban, CalendarDays, Check, Hourglass, Plus, UserX, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { telHref } from '@/lib/format';
import { dayName, dayNumber, dayTitle, formatMinutes, minutesOf } from '@/lib/schedule';
import { cn } from '@/lib/utils';
import { plural, shortDay, type Item, type Summary } from './day';

const STATUS: Record<Item['status'], { label: string; icon: LucideIcon; className: string }> = {
    scheduled: { label: 'Scheduled', icon: CalendarDays, className: 'bg-secondary text-signal' },
    completed: { label: 'Completed', icon: Check, className: 'bg-success-soft text-success' },
    no_show: { label: 'No-show', icon: UserX, className: 'bg-warning-soft text-warning' },
    cancelled: { label: 'Cancelled', icon: Ban, className: 'bg-muted text-muted-foreground ring-1 ring-border' },
};

const badge = 'inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-semibold';

export function StatusBadge({ status, className }: { status: Item['status']; className?: string }) {
    const { label, icon: Icon, className: colours } = STATUS[status];
    return (
        <span className={cn(badge, colours, className)}>
            <Icon className="size-3.5" aria-hidden />
            {label}
        </span>
    );
}

export function PendingIntakeBadge() {
    return (
        <span className={cn(badge, 'bg-warning-soft text-warning')}>
            <Hourglass className="size-3.5" aria-hidden />
            Pending Intake
        </span>
    );
}

const RADIUS = 27;
const AROUND = 2 * Math.PI * RADIUS;

// How far along the day is. It takes its colour from the text around it, so it works on dark and light.
export function DoneRing({ done, total }: { done: number; total: number }) {
    return (
        <div role="img" aria-label={`${done} of ${plural(total, 'appointment', 'appointments')} done today`} className="relative size-16 shrink-0">
            <svg viewBox="0 0 64 64" className="size-16 -rotate-90 fill-none stroke-current stroke-[6]">
                <circle cx="32" cy="32" r={RADIUS} className="opacity-15" />
                {done > 0 && <circle cx="32" cy="32" r={RADIUS} strokeLinecap="round" strokeDasharray={`${(done / total) * AROUND} ${AROUND}`} />}
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center text-[15px] font-bold leading-4">
                {done}/{total}
                <span className="text-[11px] font-medium leading-3">done</span>
            </span>
        </div>
    );
}

const darkCard = 'flex flex-col items-start gap-3 rounded-xl bg-primary p-5 text-primary-foreground shadow-sm';
const eyebrow = 'text-xs font-bold uppercase tracking-[0.08em] text-secondary';

function DarkCardLink({ to, children }: { to: string; children: ReactNode }) {
    return (
        <Button asChild variant="secondary" className="mt-1 h-12 border-0 text-base font-bold text-primary">
            <Link to={to}>
                <Plus aria-hidden />
                {children}
            </Link>
        </Button>
    );
}

// Canvas `dashboard-phone-empty-today`.
export function OpenDay({ workingHours }: { workingHours: Summary['workingHours'] }) {
    const closed = workingHours.length === 0;
    return (
        <section aria-label="Today" className={darkCard}>
            <p className={eyebrow}>Working Hours</p>
            <p className="text-xl font-bold leading-7">
                {closed ? 'None today' : workingHours.map((p) => <span key={p.open} className="block">{`${formatMinutes(p.open)} – ${formatMinutes(p.close)}`}</span>)}
            </p>
            <p className="text-[15px] leading-[22px] text-secondary">
                {closed ? 'You can still book someone. It will be marked as outside Working Hours.' : 'No appointments today. A walk-in or a phone call can fill it.'}
            </p>
            <DarkCardLink to="/appointments/new">Create appointment</DarkCardLink>
        </section>
    );
}

const NEXT_STEPS = [
    { title: 'Create an appointment', text: 'It shows up here and on the Schedule.' },
    { title: 'Do the Intake at the clinic', text: "Personal details, Medical History and consent, at the patient's first appointment." },
];

// Canvas `dashboard-phone-new-clinic`.
export function NewClinic() {
    return (
        <div className="flex max-w-[560px] flex-col gap-6">
            <section aria-label="Step 1" className={darkCard}>
                <p className={eyebrow}>Step 1</p>
                <p className="text-xl font-bold leading-7">Just a name and phone</p>
                <p className="text-[15px] leading-[22px] text-secondary">They show as Pending Intake until the Intake is done.</p>
                <DarkCardLink to="/patients/new">Add patient</DarkCardLink>
            </section>
            <ol start={2} className="flex flex-col gap-3">
                {NEXT_STEPS.map((step, i) => (
                    <li key={step.title} className="flex gap-3.5 rounded-lg bg-card px-[18px] py-4 shadow-sm">
                        <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold text-signal">
                            {i + 2}
                        </span>
                        <span>
                            <span className="block font-bold">{step.title}</span>
                            <span className="block text-sm text-muted-foreground">{step.text}</span>
                        </span>
                    </li>
                ))}
            </ol>
        </div>
    );
}

// `boxed` is the desktop version: smaller, inside a card, with the day of the month.
export function NextDays({ days, boxed = false }: { days: Summary['nextDays']; boxed?: boolean }) {
    return (
        <ul className={cn('grid grid-cols-7', boxed ? 'gap-1' : 'gap-1.5')}>
            {days.map((d) => {
                // An Appointment can be booked on a closed day. Its count matters more than the word.
                const closed = d.closed && d.count === 0;
                const count = d.count === 0 ? 'no appointments' : plural(d.count, 'appointment', 'appointments');
                return (
                    <li key={d.date}>
                        <Link
                            to={`/schedule?date=${d.date}&view=day`}
                            aria-label={`${dayTitle(d.date)}: ${closed ? 'closed' : count}`}
                            className={cn(
                                'flex flex-col items-center whitespace-nowrap',
                                boxed ? 'rounded-md py-1.5' : 'rounded-lg py-2.5',
                                closed ? boxed && 'ring-1 ring-border' : boxed ? 'bg-muted' : 'bg-card shadow-sm',
                                d.count === 0 && 'text-muted-foreground',
                            )}
                        >
                            <span className={cn('text-muted-foreground', boxed ? 'text-[11px] leading-4 tracking-tight' : 'text-xs')}>
                                {dayName(d.date)}
                                {boxed && ` ${dayNumber(d.date)}`}
                            </span>
                            {closed ? (
                                <span className="text-[11px] font-semibold leading-7 tracking-tight">Closed</span>
                            ) : (
                                <span className="text-xl font-bold leading-7">{d.count}</span>
                            )}
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

export function PendingIntakeRow({ patient: p, today }: { patient: Summary['pendingIntake'][number]; today: string }) {
    const next = p.nextAppointment;
    return (
        <li className="flex items-center justify-between gap-3 px-[18px] py-2">
            <div className="min-w-0">
                <Link to={`/patients/${p.id}`} className="flex min-h-11 flex-col justify-center">
                    <span className="font-bold wrap-anywhere">{p.fullName}</span>
                    {next && (
                        <span className="text-xs text-muted-foreground">
                            {next.date === today ? 'Appointment today' : `Appointment ${shortDay(next.date)}`}, {formatMinutes(minutesOf(next.time))}
                        </span>
                    )}
                </Link>
                {p.mobilePhone && (
                    <a href={telHref(p.mobilePhone)} className="flex min-h-11 w-fit items-center text-sm font-bold text-signal">
                        {p.mobilePhone}
                    </a>
                )}
            </div>
            <Button asChild variant="secondary" className="h-11 shrink-0">
                <Link to={`/patients/${p.id}/intake`}>Start Intake</Link>
            </Button>
        </li>
    );
}
