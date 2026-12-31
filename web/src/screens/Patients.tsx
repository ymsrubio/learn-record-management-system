import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CallButton } from '@/components/CallButton';
import { ExactMatchCard } from '@/components/ExactMatchCard';
import { PatientRow, type PatientHit } from '@/components/PatientRow';
import { PatientTable } from '@/components/PatientTable';
import { groupByPhoneMatch } from '@/lib/phone-match';
import { patientSearchQuery, recentPatientsQuery } from '@/lib/queries';
import { useDebounced } from '@/lib/useDebounced';

const SEARCH_CAP = 25;

// docs/design-brief.md section 3. Before typing: recently seen Patients. While typing: results
// from GET /api/patients/search, which the server ranks and caps at 25. Cards on a phone or
// tablet, a table where there is room for one.
export function Patients() {
    const [text, setText] = useState('');
    const [includeArchived, setIncludeArchived] = useState(false);
    const typed = text.trim();
    const q = useDebounced(typed);

    const recent = useQuery(recentPatientsQuery);
    const search = useQuery({ ...patientSearchQuery(q, includeArchived), enabled: q !== '' });
    const searching = typed !== '';
    // Between a keystroke and its debounced request, the old results stay up; "No patient
    // matches" only shows once the answer for the text on screen has arrived.
    const settled = q === typed && !search.isFetching;

    const list = searching ? search : recent;
    const rows = searching ? search.data : recent.data;

    return (
        <>
            <h1 className="text-[28px] font-bold leading-[34px] tracking-tight">Patients</h1>
            <div className="mt-4 flex h-12 items-center gap-3 rounded-full bg-card px-4 shadow-sm">
                <Search className="size-5 text-muted-foreground" aria-hidden />
                <input
                    autoFocus
                    type="search"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Search by name or phone"
                    aria-label="Search patients"
                    className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#6b7385]"
                />
            </div>

            <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3">
                <input
                    type="checkbox"
                    checked={includeArchived}
                    onChange={(e) => setIncludeArchived(e.target.checked)}
                    className="size-5 accent-signal"
                />
                <span className="text-sm font-semibold">Include archived</span>
            </label>

            <Button asChild className="mt-2 h-12 w-full text-base font-bold md:w-auto">
                <Link to={typed ? `/patients/new?name=${encodeURIComponent(typed)}` : '/patients/new'}>
                    <Plus aria-hidden />
                    Add patient
                </Link>
            </Button>

            <div className="mt-4" aria-live="polite">
                {list.isPending && list.fetchStatus !== 'idle' && <p className="text-muted-foreground">Loading patients…</p>}
                {list.isError && (
                    <div className="rounded-lg bg-[var(--danger-soft)] p-4 text-destructive">
                        <p className="font-semibold">Couldn't load patients.</p>
                        <Button variant="secondary" className="mt-3" onClick={() => list.refetch()}>
                            Try again
                        </Button>
                    </div>
                )}
                {!searching && rows?.length === 0 && (
                    <p className="text-muted-foreground">Search by name, phone, a Guardian's phone or a previous surname.</p>
                )}
                {searching && rows?.length === 0 && settled && (
                    <p className="text-muted-foreground">No patient matches "{typed}".</p>
                )}
                {rows && rows.length > 0 && (
                    <>
                        <div className="lg:hidden">
                            <PatientCards patients={rows} label={searching ? null : 'Recently seen'} />
                        </div>
                        <div className="hidden lg:block">
                            <PatientTable patients={rows} label={searching ? foundLabel(rows.length) : 'Recently seen'} />
                        </div>
                    </>
                )}
            </div>
        </>
    );
}

const foundLabel = (count: number) => (count === SEARCH_CAP ? `First ${SEARCH_CAP} matches` : `${count} found`);

function PatientCards({ patients, label }: { patients: PatientHit[]; label: string | null }) {
    const { highlighted, sameNumber, others } = groupByPhoneMatch(patients);
    return (
        <div className="flex flex-col gap-5">
            {highlighted.map((p) => (
                <ExactMatchCard key={p.id} patient={p} />
            ))}
            <CardList patients={sameNumber} label="Same number" />
            <CardList patients={others} label={highlighted.length > 0 ? 'Other matches' : label} />
        </div>
    );
}

function CardList({ patients, label }: { patients: PatientHit[]; label: string | null }) {
    if (patients.length === 0) return null;
    return (
        <section>
            {label && <h2 className="mb-2 text-sm font-semibold text-muted-foreground">{label}</h2>}
            <ul className="flex flex-col gap-3">
                {patients.map((p) => (
                    <li key={p.id}>
                        <PatientRow patient={p} side={p.mobilePhone && <CallButton patient={p} />} />
                    </li>
                ))}
            </ul>
        </section>
    );
}
