import { useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { SearchLink } from '@/components/AppShell';
import { doctorName, meQuery } from '@/lib/auth';
import { dashboardQuery } from '@/lib/queries';
import { clinicMinutesNow } from '@/lib/schedule';
import { DesktopDay } from './dashboard/DesktopDay';
import { PhoneDay } from './dashboard/PhoneDay';
import { greeting, readDay } from './dashboard/day';
import { NewClinic } from './dashboard/parts';

// The canvas draws two columns at 1280px. Tablets are not drawn yet and keep the single column.
const wideQuery = window.matchMedia('(min-width: 1280px)');
const useIsWide = () =>
    useSyncExternalStore(
        (onChange) => {
            wideQuery.addEventListener('change', onChange);
            return () => wideQuery.removeEventListener('change', onChange);
        },
        () => wideQuery.matches,
    );

// docs/design-brief.md section 2. One request feeds every section; the empty ones are hidden.
export function Dashboard() {
    const summary = useQuery(dashboardQuery);
    const me = useQuery(meQuery).data;
    const wide = useIsWide();
    const data = summary.data;

    const hello = data?.clinicIsEmpty ? 'Welcome' : greeting(clinicMinutesNow());
    let headline = 'Dashboard';
    if (data) headline = data.clinicIsEmpty ? 'Add your first patient' : readDay(data).headline;

    return (
        <div className="flex flex-col gap-6">
            {/* From 768px up the top bar carries the title and the search box. */}
            <div className="flex flex-col gap-4 md:hidden">
                <div className="flex flex-col gap-1">
                    <p className="text-muted-foreground">
                        {hello}
                        {me && `, ${doctorName(me.name)}`}
                    </p>
                    <h1 className="text-[28px] font-bold leading-[34px] tracking-tight">{headline}</h1>
                </div>
                {data && !data.clinicIsEmpty && <SearchLink className="h-[52px]" />}
            </div>

            {summary.isError && (
                <p role="alert" className="rounded-md bg-[var(--danger-soft)] p-3 text-destructive">
                    Couldn't load the Dashboard. Check your connection and try again.
                </p>
            )}
            {!data && !summary.isError && <p role="status" className="text-muted-foreground">Loading…</p>}
            {data && (data.clinicIsEmpty ? <NewClinic /> : wide ? <DesktopDay data={data} /> : <PhoneDay data={data} />)}
        </div>
    );
}
