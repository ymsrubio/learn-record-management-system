import { useEffect, useRef, useState, type ReactNode } from 'react';

type Props = {
    label: string;
    trigger: ReactNode;
    triggerClassName: string;
    // Where the panel sits. It is positioned from the nearest positioned ancestor of the button.
    panelClassName: string;
    children: (close: () => void) => ReactNode;
};

// A button that opens a small panel of links. Escape, a tap anywhere else, or moving the keyboard
// focus out of it closes it.
export function PopMenu({ label, trigger, triggerClassName, panelClassName, children }: Props) {
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const button = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) setOpen(false);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            setOpen(false);
            button.current?.focus();
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    return (
        <div
            ref={root}
            className="flex justify-center"
            onBlur={(event) => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
            }}
        >
            <button ref={button} type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)} className={triggerClassName}>
                {trigger}
            </button>
            {open && <div className={`absolute z-20 rounded-lg bg-card p-2 text-foreground shadow-md ring-1 ring-border ${panelClassName}`}>{children(() => setOpen(false))}</div>}
        </div>
    );
}
