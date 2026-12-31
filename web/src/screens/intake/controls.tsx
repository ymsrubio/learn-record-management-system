import { useState, type ComponentProps } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Choice } from '../../../../worker/intake/lists';

function FieldError({ id, error }: { id: string; error?: string }) {
    if (!error) return null;
    return (
        <p id={`${id}-error`} className="text-sm text-destructive">
            {error}
        </p>
    );
}

// A labelled multi-line box. Labels are never placeholder-only (docs/design-brief.md).
export function TextArea({ id, label, error, ...rest }: Omit<ComponentProps<'textarea'>, 'id'> & { id: string; label: string; error?: string }) {
    return (
        <div className="flex flex-col gap-2">
            <label htmlFor={id} className="text-sm font-semibold leading-5">
                {label}
            </label>
            <textarea
                id={id}
                rows={3}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                className={cn('w-full min-w-0 rounded-md border bg-card px-3 py-3 text-base', error ? 'border-2 border-destructive' : 'border-input')}
                {...rest}
            />
            <FieldError id={id} error={error} />
        </div>
    );
}

type Option<T> = { value: T; label: string };

// Large side-by-side choices for a question with a few answers (yes/no, sex). Exposed to screen readers as a radio group.
// `pills` fits three or four short answers on one phone line (canvas intake-phone-dental).
export function Choices<T extends string | boolean>({
    id, label, options, value, onChange, error, pills,
}: { id: string; label: string; options: Option<T>[]; value: T | null | ''; onChange: (v: T) => void; error?: string; pills?: boolean }) {
    return (
        <div role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-error` : undefined} className="flex flex-col gap-2">
            <span id={`${id}-label`} className="text-sm font-semibold leading-5">
                {label}
            </span>
            <div className={pills ? 'flex flex-wrap gap-1.5' : 'grid grid-cols-2 gap-3'}>
                {options.map((o) => {
                    const on = value === o.value;
                    return (
                        <button
                            key={String(o.value)}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => onChange(o.value)}
                            className={cn(
                                'h-12 border',
                                pills ? 'flex-auto whitespace-nowrap rounded-full border-input px-2.5 text-[15px] font-medium' : 'rounded-md text-base font-bold',
                                pills && on && 'font-bold',
                                on ? 'border-signal bg-accent text-signal ring-2 ring-signal' : 'bg-card',
                                error && !on && 'border-2 border-destructive',
                            )}
                        >
                            {o.label}
                        </button>
                    );
                })}
            </div>
            <FieldError id={id} error={error} />
        </div>
    );
}

export const yesNo = [
    { value: true, label: 'Yes' },
    { value: false, label: 'No' },
];

function toggle(list: string[], key: string) {
    return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

function Ticks({ items, selected, onChange, className }: { items: Choice[]; selected: string[]; onChange: (keys: string[]) => void; className?: string }) {
    return (
        <div className={cn('overflow-hidden rounded-lg bg-card shadow-sm', className)}>
            {items.map((i) => (
                <label key={i.key} className="flex min-h-12 cursor-pointer items-center gap-3 border-b px-4 py-2 last:border-b-0">
                    <input
                        type="checkbox"
                        checked={selected.includes(i.key)}
                        onChange={() => onChange(toggle(selected, i.key))}
                        className="size-6 shrink-0 accent-signal"
                    />
                    <span>{i.label}</span>
                </label>
            ))}
        </div>
    );
}

// A tick list with 48px rows.
export function Checklist({
    id, legend, items, selected, onChange, error,
}: { id: string; legend: string; items: Choice[]; selected: string[]; onChange: (keys: string[]) => void; error?: string }) {
    return (
        <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-semibold leading-5">{legend}</legend>
            <Ticks items={items} selected={selected} onChange={onChange} />
            <FieldError id={id} error={error} />
        </fieldset>
    );
}

// A long tick list under headings, with a search box and a strip of what is already ticked. Searching
// only hides rows: ticked items stay ticked and stay in the strip.
export function GroupedChecklist({
    id, legend, searchLabel, groups, selected, onChange, error,
}: {
    id: string;
    legend: string;
    searchLabel: string;
    groups: { heading: string; items: Choice[] }[];
    selected: string[];
    onChange: (keys: string[]) => void;
    error?: string;
}) {
    const [query, setQuery] = useState('');
    const q = query.trim().toLowerCase();
    const shown = groups
        .map((g) => ({ ...g, items: g.items.filter((i) => i.label.toLowerCase().includes(q)) }))
        .filter((g) => g.items.length > 0);
    const ticked = groups.flatMap((g) => g.items).filter((i) => selected.includes(i.key));

    return (
        <fieldset className="flex min-w-0 flex-col gap-3">
            <legend className="mb-3 text-sm font-semibold leading-5">{legend}</legend>
            <label htmlFor={`${id}-search`} className="text-sm font-semibold leading-5">
                {searchLabel}
            </label>
            <div className="relative -mt-1 lg:max-w-[320px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input
                    id={`${id}-search`}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    className="h-12 w-full rounded-md border border-input bg-card pl-10 pr-3 text-base"
                />
            </div>
            <div className="flex items-start gap-3">
                <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                    {ticked.map((i) => (
                        <button
                            key={i.key}
                            type="button"
                            onClick={() => onChange(toggle(selected, i.key))}
                            aria-label={`Remove ${i.label}`}
                            className="inline-flex h-9 items-center gap-1 rounded-full bg-accent pl-3 pr-2 text-sm font-semibold text-primary"
                        >
                            {i.label}
                            <X className="size-4" aria-hidden />
                        </button>
                    ))}
                </div>
                <span aria-live="polite" className="shrink-0 py-2 text-sm font-semibold leading-5 text-muted-foreground">
                    {ticked.length} selected
                </span>
            </div>
            <div className="flex flex-col gap-5 lg:block lg:columns-2 lg:gap-6 xl:columns-3">
                {shown.map((g) => (
                    <fieldset key={g.heading} className="min-w-0 lg:mb-4 lg:break-inside-avoid">
                        <legend className="mb-2 text-xs font-bold uppercase leading-4 tracking-[0.07em] text-muted-foreground lg:mb-0">{g.heading}</legend>
                        <Ticks
                            items={g.items}
                            selected={selected}
                            onChange={onChange}
                            className="lg:rounded-none lg:shadow-none lg:[&_input]:size-[18px] lg:[&_label]:min-h-8 lg:[&_label]:border-0 lg:[&_label]:px-0 lg:[&_label]:py-0.5 lg:[&_label]:text-sm"
                        />
                    </fieldset>
                ))}
            </div>
            {shown.length === 0 && <p className="text-muted-foreground">No condition matches "{query}".</p>}
            <FieldError id={id} error={error} />
        </fieldset>
    );
}
