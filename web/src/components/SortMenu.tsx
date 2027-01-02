import { useId, useRef } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { SORTS, type Sort, type SortId } from '@/lib/patient-list';
import { cn } from '@/lib/utils';

// A native <dialog> keeps the keyboard inside, closes on Escape and returns focus to the button.
export function SortMenu({ sort, onChange }: { sort: Sort; onChange: (id: SortId) => void }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const title = useId();
    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                aria-label={`Order by: ${sort.label}`}
                onClick={() => dialog.current?.showModal()}
                className="flex h-11 shrink-0 items-center gap-1.5 text-sm font-bold text-signal"
            >
                <ChevronsUpDown className="size-4" aria-hidden />
                {sort.label}
            </button>
            <dialog
                ref={dialog}
                aria-labelledby={title}
                // The padding is on the inner div, so a click on the dialog itself is a click on the backdrop.
                onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
                className="mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-xl bg-card text-foreground backdrop:bg-[#101828]/45 md:my-auto md:w-96 md:rounded-xl"
            >
                <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                    <h2 id={title} className="mb-2 text-lg font-bold">
                        Order by
                    </h2>
                    <ul className="divide-y border-t">
                        {SORTS.map((option) => {
                            const chosen = option.id === sort.id;
                            return (
                                <li key={option.id}>
                                    <button
                                        type="button"
                                        aria-current={chosen || undefined}
                                        onClick={() => {
                                            onChange(option.id);
                                            dialog.current?.close();
                                        }}
                                        className={cn(
                                            'flex h-12 w-full items-center justify-between text-left font-medium',
                                            chosen && 'font-bold text-signal',
                                        )}
                                    >
                                        {option.label}
                                        {chosen && <Check className="size-5" aria-hidden />}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            </dialog>
        </>
    );
}
