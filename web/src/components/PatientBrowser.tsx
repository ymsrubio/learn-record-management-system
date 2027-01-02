import { useEffect, useRef, type ReactNode } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { groupByLetter, sortById, type ListFilters } from '@/lib/patient-list';
import { patientListQuery, recentPatientsQuery } from '@/lib/queries';
import { PatientCardList } from './PatientCardList';
import { PatientTable } from './PatientTable';
import { SortMenu } from './SortMenu';

type Props = { filters: ListFilters; onChange: (changes: Partial<ListFilters>) => void; chips: ReactNode };

// What the Patients tab shows while nothing is typed: Recently seen, then everyone. On a phone the
// filter chips sit above Recently seen and the count beside the order; on desktop the chips do.
export function PatientBrowser({ filters, onChange, chips }: Props) {
    const list = useInfiniteQuery(patientListQuery(filters));
    const sort = sortById(filters.sort);
    const filtered = filters.pendingIntake || filters.notSeen;
    const date = filters.notSeen ? 'seen' : sort.date;

    const patients = list.data?.pages.flatMap((page) => page.results) ?? [];
    const counts = list.data?.pages.at(-1);

    let count = list.isPending ? 'Loading patients…' : '';
    if (counts) count = filtered ? `${counts.matching} of ${patientCount(counts.total)}` : patientCount(counts.total);

    return (
        <>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 lg:mb-2">
                <div className="col-span-2 min-w-0 lg:col-span-1 lg:row-start-2">{chips}</div>
                {!filtered && <RecentlySeen />}
                <p role="status" className={cn('mt-2.5 text-sm font-semibold text-muted-foreground', patients.length > 0 && 'lg:sr-only')}>
                    {count}
                </p>
                <div className="mt-2.5 lg:col-start-2 lg:row-start-2">
                    <SortMenu sort={sort} onChange={(id) => onChange({ sort: id })} />
                </div>
            </div>

            {list.isPending && <Skeleton />}
            {list.isError && !list.data && <LoadError text="Couldn't load patients." onRetry={() => list.refetch()} />}
            {counts?.matching === 0 && (
                <div className="mt-2 rounded-lg bg-card px-5 py-6 text-center shadow-sm">
                    <p className="font-bold">{filtered ? 'No patients match these filters.' : 'No patients yet.'}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {filtered ? 'Turn one off to see more.' : 'Add the first one and they will show here.'}
                    </p>
                    {filtered && (
                        <Button variant="secondary" className="mt-4" onClick={() => onChange({ pendingIntake: false, notSeen: false })}>
                            Clear filters
                        </Button>
                    )}
                </div>
            )}
            {patients.length > 0 && (
                <>
                    <div className="lg:hidden">
                        {sort.id === 'name-asc' || sort.id === 'name-desc' ? (
                            groupByLetter(patients).map((group, i) => (
                                <section key={i} aria-label={group.letter}>
                                    <h2 className="mb-1.5 ml-1 mt-2.5 text-[13px] font-bold text-muted-foreground">{group.letter}</h2>
                                    <PatientCardList patients={group.patients} date={date} />
                                </section>
                            ))
                        ) : (
                            <PatientCardList patients={patients} date={date} />
                        )}
                    </div>
                    <div className="hidden lg:block">
                        <PatientTable patients={patients} label={count} date={date} />
                    </div>
                </>
            )}
            {list.isFetchNextPageError ? (
                <LoadError text="Couldn't load more patients." onRetry={() => list.fetchNextPage()} />
            ) : (
                list.hasNextPage && <LoadMore loading={list.isFetchingNextPage} onReach={() => list.fetchNextPage()} />
            )}
        </>
    );
}

const patientCount = (n: number) => `${n} ${n === 1 ? 'patient' : 'patients'}`;

function RecentlySeen() {
    const { data } = useQuery(recentPatientsQuery);
    if (!data || data.length === 0) return null;
    return (
        <section aria-label="Recently seen" className="col-span-2 mt-3 min-w-0 lg:row-start-1">
            <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Recently seen</h2>
            <ul className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pb-2 max-lg:[scrollbar-width:none] md:-mx-6 md:px-6">
                {data.map((p) => (
                    <li key={p.id} className="shrink-0">
                        <Link
                            to={`/patients/${p.id}`}
                            className="flex h-14 items-center gap-2.5 rounded-full bg-card pl-2 pr-4 text-sm font-bold shadow-sm"
                        >
                            <span className="flex size-10 items-center justify-center rounded-full bg-accent text-primary" aria-hidden>
                                {initials(p.fullName)}
                            </span>
                            <span className="max-w-48 truncate">{p.fullName}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}

const initials = (name: string) =>
    name
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join('');

// Loads the next page a little before the end of the list scrolls into view. It is a real button,
// so it also works by keyboard.
function LoadMore({ loading, onReach }: { loading: boolean; onReach: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    const reach = useRef(onReach);
    reach.current = onReach;
    useEffect(() => {
        if (loading || !ref.current) return;
        const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && reach.current(), { rootMargin: '600px' });
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [loading]);
    return (
        <div ref={ref} className="mt-4 flex justify-center">
            <Button variant="secondary" disabled={loading} onClick={onReach}>
                {loading ? 'Loading more…' : 'Load more'}
            </Button>
        </div>
    );
}

export function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
    return (
        <div role="alert" className="mt-2 rounded-lg bg-[var(--danger-soft)] p-4 text-destructive">
            <p className="font-semibold">{text}</p>
            <Button variant="secondary" className="mt-3" onClick={onRetry}>
                Try again
            </Button>
        </div>
    );
}

function Skeleton() {
    return (
        <div className="divide-y overflow-hidden rounded-lg bg-card shadow-sm" aria-hidden>
            {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="flex flex-col gap-2 px-4 py-4 motion-safe:animate-pulse">
                    <div className="h-3.5 w-1/2 rounded-full bg-border" />
                    <div className="h-3.5 w-2/5 rounded-full bg-border" />
                    <div className="h-3.5 w-3/5 rounded-full bg-border" />
                </div>
            ))}
        </div>
    );
}
