import { CalendarPlus, ChevronDown, Footprints, Plus, UserPlus } from 'lucide-react';
import { Link } from 'react-router';
import { PopMenu } from '@/components/PopMenu';

const ACTIONS = [
    { to: '/patients/new', label: 'Add patient', icon: UserPlus },
    { to: '/appointments/new', label: 'Create appointment', icon: CalendarPlus },
    { to: '/appointments/new?walkin=1', label: 'Walk-in', icon: Footprints },
];

const LABEL = 'Add: patient, appointment or walk-in';

function Actions({ close }: { close: () => void }) {
    return (
        <ul>
            {ACTIONS.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                    <Link to={to} onClick={close} className="flex h-12 items-center gap-3 rounded-md px-3 font-semibold hover:bg-accent">
                        <Icon className="size-5 text-signal" aria-hidden />
                        {label}
                    </Link>
                </li>
            ))}
        </ul>
    );
}

// The round "+" in the middle of the phone's bottom nav (canvas `BottomNav`).
export function QuickAddPhone() {
    return (
        <PopMenu
            label={LABEL}
            trigger={<Plus className="size-6" strokeWidth={2.2} aria-hidden />}
            triggerClassName="flex size-[52px] items-center justify-center rounded-full bg-primary text-primary-foreground"
            panelClassName="bottom-[84px] left-1/2 w-60 -translate-x-1/2"
        >
            {(close) => <Actions close={close} />}
        </PopMenu>
    );
}

// The "Add" button at the top right from 768px up (canvas `dashboard-desktop`).
export function QuickAddDesktop() {
    return (
        <div className="relative">
            <PopMenu
                label={LABEL}
                trigger={
                    <>
                        <Plus className="size-[18px]" aria-hidden />
                        Add
                        <ChevronDown className="size-4" aria-hidden />
                    </>
                }
                triggerClassName="flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-[#1b2649]"
                panelClassName="right-0 top-[52px] w-60"
            >
                {(close) => <Actions close={close} />}
            </PopMenu>
        </div>
    );
}
