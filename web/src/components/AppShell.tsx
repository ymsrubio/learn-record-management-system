import type { ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NavLink, Link, Outlet, useLocation } from 'react-router';
import { CalendarDays, House, LogOut, Menu, Search, UserRound, Users, type LucideIcon } from 'lucide-react';
import { PopMenu } from '@/components/PopMenu';
import { QuickAddDesktop, QuickAddPhone } from '@/components/QuickAdd';
import { doctorName, meQuery, signOut } from '@/lib/auth';
import { dashboardQuery } from '@/lib/queries';
import { clinicToday, dayTitle } from '@/lib/schedule';
import { cn } from '@/lib/utils';

const navItems: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
    { to: '/', label: 'Dashboard', icon: House, end: true },
    { to: '/patients', label: 'Patients', icon: Users },
    { to: '/schedule', label: 'Schedule', icon: CalendarDays },
];

// The "+" menu is on these screens too. Opening one again from itself keeps the same component, so
// without a new key it would still show the last thing that was saved.
const FORMS = ['/patients/new', '/appointments/new'];

// One layout for every screen: bottom nav below 768px (the phone, main device), a
// side nav and a top bar from 768px up. Screens render into <Outlet />.
export function AppShell() {
    const { pathname, key } = useLocation();
    const onDashboard = pathname === '/';
    return (
        <div className="min-h-dvh md:pl-64">
            <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col gap-6 rounded-r-[32px] bg-primary py-7 pl-4 text-primary-foreground md:flex">
                <div className="px-2 text-lg font-bold leading-6">
                    ProSmile
                    <span className="block text-xs font-medium text-[#c9d5fb]">Dental Clinic</span>
                </div>
                <nav aria-label="Main" className="flex flex-col gap-1.5">
                    {navItems.map(({ to, label, icon: Icon, end }) => (
                        <NavLink
                            key={to}
                            to={to}
                            end={end}
                            className={({ isActive }) =>
                                cn(
                                    'flex h-12 items-center gap-3 rounded-l-full px-5 text-[15px] font-medium text-[#c9d5fb]',
                                    isActive && 'bg-background font-bold text-primary',
                                )
                            }
                        >
                            <Icon className="size-5" aria-hidden />
                            {label}
                        </NavLink>
                    ))}
                </nav>
                <div className="mt-auto flex items-center gap-3 pr-4">
                    <UserBlock />
                </div>
            </aside>

            <header className="sticky top-0 z-10 flex items-center justify-between bg-background px-5 pt-[env(safe-area-inset-top)] md:hidden">
                {onDashboard ? (
                    <>
                        <span className="text-sm text-muted-foreground">
                            <TodayTitle />
                        </span>
                        <AccountMenu
                            trigger={<Initials />}
                            triggerClassName="my-2 flex size-11 items-center justify-center rounded-full bg-card text-sm font-bold text-signal shadow-sm"
                            panelClassName="right-5 top-full"
                        />
                    </>
                ) : (
                    <>
                        <span className="text-lg font-bold">ProSmile</span>
                        <Link
                            to="/patients"
                            aria-label="Search patients"
                            className="flex size-11 items-center justify-center rounded-full text-foreground hover:bg-accent"
                        >
                            <Search className="size-5" aria-hidden />
                        </Link>
                    </>
                )}
            </header>

            <div className="mx-auto hidden max-w-[1280px] items-center gap-3 px-6 pt-5 md:flex">
                <div className="mr-auto shrink-0">
                    {onDashboard && (
                        <>
                            <h1 className="text-[28px] font-bold leading-[34px] tracking-tight">Dashboard</h1>
                            <p className="text-xs text-muted-foreground">
                                <TodayTitle />
                            </p>
                        </>
                    )}
                </div>
                {/* The Patients screen has its own search box. */}
                {pathname !== '/patients' && <SearchLink className="h-11 w-80 min-w-0 text-sm" />}
                <QuickAddDesktop />
            </div>

            <main className="mx-auto max-w-[1280px] px-5 pb-28 pt-4 md:px-6 md:pb-8 md:pt-6">
                <Outlet key={FORMS.includes(pathname) ? key : 'screen'} />
            </main>

            <nav
                aria-label="Main"
                className="fixed inset-x-0 bottom-0 z-10 grid h-[76px] grid-cols-5 items-center rounded-t-xl bg-card px-2 pb-2 shadow-nav md:hidden"
            >
                <BottomLink {...navItems[0]} />
                <BottomLink {...navItems[1]} />
                <QuickAddPhone />
                <BottomLink {...navItems[2]} />
                <AccountMenu
                    trigger={
                        <>
                            <Menu className="size-5" aria-hidden />
                            More
                        </>
                    }
                    triggerClassName="flex min-h-[52px] w-full flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground"
                    panelClassName="bottom-[84px] right-3"
                />
            </nav>
        </div>
    );
}

function BottomLink({ to, label, icon: Icon, end }: (typeof navItems)[number]) {
    return (
        <NavLink
            to={to}
            end={end}
            className={({ isActive }) =>
                cn(
                    'flex min-h-[52px] flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted-foreground',
                    isActive && 'font-bold text-signal',
                )
            }
        >
            <Icon className="size-5" aria-hidden />
            {label}
        </NavLink>
    );
}

// Looks like a search box, and opens the Patients screen with the cursor already in the real one.
export function SearchLink({ className }: { className?: string }) {
    return (
        <Link to="/patients" className={cn('flex items-center gap-3 rounded-full bg-card px-[18px] text-muted-foreground shadow-sm', className)}>
            <Search className="size-5 shrink-0 text-foreground" aria-hidden />
            <span className="truncate">Search by name or phone</span>
        </Link>
    );
}

// Today at the clinic. The Dashboard's answer is used once it is there, so the date and the list below
// it always belong to the same day.
function TodayTitle() {
    const today = useQuery(dashboardQuery).data?.today;
    return dayTitle(today ?? clinicToday());
}

// Signs out: the server ends the session row, then every cached answer except "who am I" is dropped so the next
// person on this device cannot see the last Dentist's data, and App swaps back to the sign-in screen.
function useSignOut() {
    const queryClient = useQueryClient();
    return async () => {
        await signOut();
        queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== meQuery.queryKey[0] });
        queryClient.setQueryData(meQuery.queryKey, null);
    };
}

// Sidebar (768px and up): the name and Sign out sit at the bottom of the side nav.
function UserBlock() {
    const me = useQuery(meQuery).data;
    const handleSignOut = useSignOut();
    return (
        <div className="flex min-w-0 flex-1 items-center gap-3 px-2">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10">
                <UserRound className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{me ? doctorName(me.name) : ''}</span>
            <button
                type="button"
                onClick={handleSignOut}
                aria-label="Sign out"
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-[#c9d5fb] hover:bg-white/10"
            >
                <LogOut className="size-5" aria-hidden />
            </button>
        </div>
    );
}

function Initials() {
    const words = useQuery(meQuery).data?.name.trim().split(/\s+/) ?? [''];
    return (words.length > 1 ? words[0].charAt(0) : '') + words[words.length - 1].charAt(0);
}

// Phone: the name and Sign out, behind "More" on every screen and the initials on the Dashboard.
function AccountMenu({ trigger, triggerClassName, panelClassName }: { trigger: ReactNode; triggerClassName: string; panelClassName: string }) {
    const me = useQuery(meQuery).data;
    const handleSignOut = useSignOut();
    const name = me ? doctorName(me.name) : '';
    return (
        <PopMenu label={`More: ${name}, sign out`} trigger={trigger} triggerClassName={triggerClassName} panelClassName={`w-56 ${panelClassName}`}>
            {() => (
                <>
                    <p className="px-3 py-2 text-sm font-semibold">{name}</p>
                    <button type="button" onClick={handleSignOut} className="flex h-12 w-full items-center gap-3 rounded-md px-3 font-semibold hover:bg-accent">
                        <LogOut className="size-5" aria-hidden />
                        Sign out
                    </button>
                </>
            )}
        </PopMenu>
    );
}
