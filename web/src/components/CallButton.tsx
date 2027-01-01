import { Phone } from 'lucide-react';
import { telHref } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { PatientHit } from './PatientRow';

// Opens the phone's dialer. Shows nothing for a Patient with no phone number.
export function CallButton({ patient, className }: { patient: PatientHit; className?: string }) {
    if (!patient.mobilePhone) return null;
    return (
        <a
            href={telHref(patient.mobilePhone)}
            aria-label={`Call ${patient.fullName}, ${patient.mobilePhone}`}
            className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-full bg-background text-primary hover:bg-accent',
                className,
            )}
        >
            <Phone className="size-[18px]" aria-hidden />
        </a>
    );
}
