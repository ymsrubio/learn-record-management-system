import { Link } from 'react-router';
import { Phone } from 'lucide-react';
import { MedicalAlerts } from '@/components/MedicalAlerts';
import { Button } from '@/components/ui/button';
import { telHref } from '@/lib/format';
import { formatMinutes, minutesOf } from '@/lib/schedule';
import type { Item } from '@/screens/dashboard/day';
import { DoneRing } from '@/screens/dashboard/parts';
import { useTimeLeft } from '@/screens/dashboard/useTimeLeft';

type Props = { appointment: Item; done: number; total: number; onActions: () => void };

const onDark = 'h-12 flex-1 bg-white/12 text-base hover:bg-white/20';

// Canvas `Main`: who is next and what to be careful about. Nothing here is cut short, because a
// hidden allergy is worse than a tall card.
export function NextPatientCard({ appointment: a, done, total, onActions }: Props) {
    const left = useTimeLeft(a);
    const phone = a.patient.mobilePhone;
    return (
        <section aria-labelledby="next-h" className="flex flex-col gap-4 rounded-xl bg-primary p-5 text-primary-foreground shadow-sm">
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-secondary">{left ? `Next · ${left}` : 'Now'}</p>
                    <h2 id="next-h" className="text-2xl font-bold leading-[30px] wrap-anywhere">
                        {a.patientName}
                    </h2>
                    <p className="text-[15px] leading-[22px] text-secondary wrap-anywhere">
                        {formatMinutes(minutesOf(a.time))}
                        {a.reason && ` · ${a.reason}`}
                    </p>
                </div>
                <DoneRing done={done} total={total} />
            </div>

            {/* The alerts take their text colour from the page, and this card's is white. */}
            <div className="text-foreground">
                <MedicalAlerts alerts={a.patient.alerts} pendingIntake={a.patient.pendingIntake} consentGivenOn={a.patient.consentGivenOn} />
            </div>

            <div className="flex flex-wrap gap-2">
                <Button asChild variant="secondary" className={`h-12 flex-1 border-0 text-base font-bold text-primary ${phone ? 'basis-full' : ''}`}>
                    <Link to={`/patients/${a.patientId}`}>Open Patient Record</Link>
                </Button>
                {phone && (
                    <Button asChild className={onDark}>
                        <a href={telHref(phone)} aria-label={`Call ${a.patientName}, ${phone}`}>
                            <Phone aria-hidden />
                            Call
                        </a>
                    </Button>
                )}
                <Button type="button" onClick={onActions} aria-haspopup="dialog" className={phone ? onDark : 'h-12 bg-white/12 text-base hover:bg-white/20'}>
                    Actions
                </Button>
            </div>
        </section>
    );
}
