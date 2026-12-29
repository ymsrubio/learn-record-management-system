import { CircleCheck, TriangleAlert } from 'lucide-react';
import { formatDate } from '@/lib/format';

type Props = { alerts: string[]; pendingIntake: boolean; consentGivenOn: string | null };

// The Medical History strip (canvas page "Health warnings"), one alert per line. An empty
// list alone is ambiguous: the Intake may be missing, or done with nothing to alert on.
export function MedicalAlerts({ alerts, pendingIntake, consentGivenOn }: Props) {
    if (alerts.length === 0 && !pendingIntake) {
        return (
            <section aria-label="Medical History alerts" className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 ring-1 ring-border">
                <CircleCheck className="size-[18px] shrink-0 text-success" aria-hidden />
                <span className="flex flex-col">
                    <span className="font-bold">No Medical History alerts</span>
                    {consentGivenOn && <span className="text-xs text-muted-foreground">From Intake on {formatDate(consentGivenOn)}</span>}
                </span>
            </section>
        );
    }
    const lines = alerts.length > 0 ? alerts : ['No Medical History yet. Do the Intake before treating.'];
    return (
        <section aria-label="Medical History alerts" className="rounded-lg bg-warning-soft px-4 py-3 font-semibold text-warning">
            <ul className="flex flex-col gap-1.5">
                {lines.map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                        <TriangleAlert className="mt-[3px] size-[18px] shrink-0" aria-hidden />
                        <span className="min-w-0 wrap-anywhere">{line}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
