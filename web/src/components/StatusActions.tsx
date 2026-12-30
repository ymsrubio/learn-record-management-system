import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { InferResponseType } from 'hono/client';
import { Link } from 'react-router';
import { Ban, CheckCircle2, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useOpenNote } from '@/lib/open-note';
import { cn } from '@/lib/utils';

type Appointment = InferResponseType<typeof api.api.dashboard.$get>['todaysAppointments'][number];

const ACTIONS = [
    { status: 'completed', label: 'Complete', icon: CheckCircle2 },
    { status: 'no_show', label: 'No-show', icon: UserX },
    { status: 'cancelled', label: 'Cancel', icon: Ban },
] as const;

type Props = { appointment: Pick<Appointment, 'id' | 'status'>; onChanged: () => void };

// What can be done to an Appointment from the Dashboard: change its status, or open it.
export function StatusActions({ appointment: a, onChanged }: Props) {
    const client = useQueryClient();
    const openNote = useOpenNote(a.id);
    const mutationKey = ['appointments', a.id, 'status'];
    const change = useMutation({
        mutationKey,
        mutationFn: async (status: (typeof ACTIONS)[number]['status']) => {
            const res = await api.api.appointments[':id'].status.$post({ param: { id: a.id }, json: { status } });
            if (!res.ok) throw new Error('status');
        },
        onSuccess: (_, status) => {
            onChanged();
            const refreshed = client.invalidateQueries({ queryKey: ['appointments'] });
            if (status === 'completed') openNote();
            return refreshed;
        },
    });

    // `isPending` only updates on the next render, so a fast double tap could get past it.
    const tap = (status: (typeof ACTIONS)[number]['status']) => {
        if (client.isMutating({ mutationKey }) === 0) change.mutate(status);
    };

    return (
        <div className="flex flex-col gap-2">
            {change.isError && (
                <p role="alert" className="text-sm font-semibold text-destructive">
                    Couldn't update the status. Try again.
                </p>
            )}
            {a.status === 'scheduled' && (
                <div className="grid grid-cols-2 gap-2">
                    {ACTIONS.map(({ status, label, icon: Icon }) => (
                        <Button
                            key={status}
                            type="button"
                            variant={status === 'completed' ? 'default' : 'secondary'}
                            className={cn('h-12', status === 'completed' && 'col-span-2 text-base font-bold')}
                            disabled={change.isPending}
                            onClick={() => tap(status)}
                        >
                            <Icon aria-hidden />
                            {label}
                        </Button>
                    ))}
                </div>
            )}
            <Button asChild variant="ghost" className="h-11">
                <Link to={`/appointments/${a.id}`}>Open appointment</Link>
            </Button>
        </div>
    );
}
