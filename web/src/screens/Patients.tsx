import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import { Check, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ExactMatchCard } from '@/components/ExactMatchCard';
import { LoadError, PatientBrowser } from '@/components/PatientBrowser';
import { PatientCardList } from '@/components/PatientCardList';
import type { PatientHit } from '@/components/PatientRow';
import { PatientTable } from '@/components/PatientTable';
import { sortById, type ListFilters } from '@/lib/patient-list';
import { groupByPhoneMatch } from '@/lib/phone-match';
import { patientSearchQuery } from '@/lib/queries';
import { useDebounced } from '@/lib/useDebounced';
import { cn } from '@/lib/utils';

const SEARCH_CAP = 25;

// docs/design-brief.md section 3. Before typing: every Patient, in the chosen order. While typing:
// results from GET /api/patients/search, which the server ranks and caps at 25. Typing ignores the
// Pending Intake and Not seen filters, so a filter left on cannot hide the Patient being looked for.
export function Patients() {
    const [text, setText] = useState('');
    const [filters, change] = useListFilters();
    const typed = text.trim();
    const searching = typed !== '';

    // With a mouse, typing can start at once. On a touch screen the keyboard would cover the list.
    const input = useRef<HTMLInputElement>(null);
    useEffect(() => {
        if (matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true });
    }, []);

    const archivedChip = (
        <FilterChip on={filters.includeArchived} onToggle={(includeArchived) => change({ includeArchived })}>
            Include archived
        </FilterChip>
    );

    return (
        <>
            <div className="flex items-center justify-between gap-3">
                <h1 className="text-[28px] font-bold leading-[34px] tracking-tight">Patients</h1>
                <Button asChild className="px-4 font-bold">
                    <Link to={typed ? `/patients/new?name=${encodeURIComponent(typed)}` : '/patients/new'}>
                        <Plus aria-hidden />
                        Add patient
                    </Link>
                </Button>
            </div>
            <div className="mt-3.5 flex h-12 items-center gap-3 rounded-full bg-card px-4 shadow-sm">
                <Search className="size-5 text-muted-foreground" aria-hidden />
                <input
                    ref={input}
                    type="search"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Search by name or phone"
                    aria-label="Search patients"
                    className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#6b7385]"
                />
            </div>

            {searching ? (
                <>
                    <Chips>{archivedChip}</Chips>
                    <SearchResults typed={typed} includeArchived={filters.includeArchived} />
                </>
            ) : (
                <PatientBrowser
                    filters={filters}
                    onChange={change}
                    chips={
                        <Chips>
                            <FilterChip on={filters.pendingIntake} onToggle={(pendingIntake) => change({ pendingIntake })}>
                                Pending Intake
                            </FilterChip>
                            <FilterChip on={filters.notSeen} onToggle={(notSeen) => change({ notSeen })}>
                                Not seen in 6 months
                            </FilterChip>
                            {archivedChip}
                        </Chips>
                    }
                />
            )}
        </>
    );
}

// The order and filters live in the address, so going back from a Patient Record keeps them.
function useListFilters(): [ListFilters, (changes: Partial<ListFilters>) => void] {
    const [params, setParams] = useSearchParams();
    const filters: ListFilters = {
        sort: sortById(params.get('sort')).id,
        pendingIntake: params.get('pendingIntake') === 'true',
        notSeen: params.get('notSeen') === 'true',
        includeArchived: params.get('includeArchived') === 'true',
    };
    const change = (changes: Partial<ListFilters>) => {
        const next = { ...filters, ...changes };
        const address = new URLSearchParams();
        if (next.sort !== sortById(null).id) address.set('sort', next.sort);
        for (const key of ['pendingIntake', 'notSeen', 'includeArchived'] as const) {
            if (next[key]) address.set(key, 'true');
        }
        setParams(address, { replace: true });
    };
    return [filters, change];
}

// Runs to the screen's edges, so a chip cut off there shows that the row scrolls sideways.
function Chips({ children }: { children: ReactNode }) {
    return (
        <div role="group" aria-label="Filters" className="-mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5 py-1 [scrollbar-width:none] md:-mx-1 md:px-1">
            {children}
        </div>
    );
}

function FilterChip({ on, onToggle, children }: { on: boolean; onToggle: (on: boolean) => void; children: string }) {
    return (
        <button
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(!on)}
            className={cn(
                'flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-input bg-card px-[15px] text-sm font-semibold',
                on && 'border-primary bg-primary text-primary-foreground',
            )}
        >
            {on && <Check className="size-4" aria-hidden />}
            {children}
        </button>
    );
}

function SearchResults({ typed, includeArchived }: { typed: string; includeArchived: boolean }) {
    const q = useDebounced(typed);
    const search = useQuery({ ...patientSearchQuery(q, includeArchived), enabled: q !== '' });
    // Between a keystroke and its debounced request, the old results stay up; "No patient
    // matches" only shows once the answer for the text on screen has arrived.
    const settled = q === typed && !search.isFetching;
    const rows = search.data;

    return (
        <div className="mt-4" aria-live="polite">
            {search.isPending && <p className="text-muted-foreground">Loading patients…</p>}
            {search.isError && <LoadError text="Couldn't load patients." onRetry={() => search.refetch()} />}
            {rows?.length === 0 && settled && <p className="text-muted-foreground">No patient matches "{typed}".</p>}
            {rows && rows.length > 0 && (
                <>
                    <div className="lg:hidden">
                        <SearchCards patients={rows} label={foundLabel(rows.length)} />
                    </div>
                    <div className="hidden lg:block">
                        <PatientTable patients={rows} label={foundLabel(rows.length)} />
                    </div>
                </>
            )}
        </div>
    );
}

const foundLabel = (count: number) => (count === SEARCH_CAP ? `First ${SEARCH_CAP} matches` : `${count} found`);

function SearchCards({ patients, label }: { patients: PatientHit[]; label: string }) {
    const { highlighted, sameNumber, others } = groupByPhoneMatch(patients);
    return (
        <div className="flex flex-col gap-5">
            {highlighted.map((p) => (
                <ExactMatchCard key={p.id} patient={p} />
            ))}
            <LabelledCards patients={sameNumber} label="Same number" />
            <LabelledCards patients={others} label={highlighted.length > 0 ? 'Other matches' : label} />
        </div>
    );
}

function LabelledCards({ patients, label }: { patients: PatientHit[]; label: string }) {
    if (patients.length === 0) return null;
    return (
        <section>
            <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{label}</h2>
            <PatientCardList patients={patients} />
        </section>
    );
}
