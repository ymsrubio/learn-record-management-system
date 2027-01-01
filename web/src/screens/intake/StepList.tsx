import { Check, ListChecks } from 'lucide-react';
import { cn } from '@/lib/utils';
import { stepTitle, type StepId } from './form';

// The desktop step list (canvas intake-desktop). A step opens from here once it has been visited;
// steps still ahead are plain text, so questions are not skipped by accident.
export function StepList({
    steps, current, visited, complete, onOpen,
}: { steps: StepId[]; current: StepId; visited: ReadonlySet<StepId>; complete: (step: StepId) => boolean; onOpen: (step: StepId) => void }) {
    return (
        <nav aria-label="Intake steps" className="hidden w-[208px] shrink-0 lg:sticky lg:top-8 lg:block">
            <ol className="flex flex-col gap-1">
                {steps.map((step, i) => {
                    const isCurrent = step === current;
                    const canOpen = !isCurrent && visited.has(step);
                    const isDone = canOpen && complete(step);
                    const content = (
                        <>
                            <span
                                className={cn(
                                    'flex size-6 shrink-0 items-center justify-center rounded-full text-xs',
                                    isCurrent ? 'bg-signal text-white' : isDone ? 'bg-success-soft text-success' : 'border border-input',
                                )}
                            >
                                {isDone ? <Check className="size-3.5" aria-hidden /> : step === 'review' ? <ListChecks className="size-3.5" aria-hidden /> : i + 1}
                            </span>
                            {stepTitle[step]}
                            {isDone && <span className="sr-only">, done</span>}
                        </>
                    );
                    const row = 'flex h-11 w-full items-center gap-3 rounded-full px-3 text-left text-sm';
                    return (
                        <li key={step}>
                            {canOpen ? (
                                <button type="button" onClick={() => onOpen(step)} className={cn(row, 'hover:bg-accent')}>
                                    {content}
                                </button>
                            ) : (
                                <span
                                    aria-current={isCurrent ? 'step' : undefined}
                                    className={cn(row, isCurrent ? 'bg-accent font-bold text-signal' : 'text-muted-foreground')}
                                >
                                    {content}
                                </span>
                            )}
                        </li>
                    );
                })}
            </ol>
        </nav>
    );
}
