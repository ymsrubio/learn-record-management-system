import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { InferResponseType } from 'hono/client';
import { Link } from 'react-router';
import { Ban, CheckCircle2, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

type Appointment = InferResponseType<typeof api.api.dashboard.$get>['todaysAppointments'][number];

const ACTIONS = [
    { status: 'completed', label: 'Complete', icon: CheckCircle2 },
    { status: 'cancelled', label: 'Cancel', icon: Ban },
    { status: 'no_show', label: 'No-show', icon: UserX },
] as const;

type Props = { appointment: Pick<Appointment, 'id' | 'status'>; onChanged: () => void };

// What can be done to an Appointment from the Dashboard: change its status, or open it.
export function StatusActions({ appointment: a, onChanged }: Props) {
    const client = useQueryClient();
    const change = useMutation({
        mutationFn: async (status: (typeof ACTIONS)[number]['status']) => {
            const res = await api.api.appointments[':id'].status.$post({ param: { id: a.id }, json: { status } });
            if (!res.ok) throw new Error('status');
        },
        onSuccess: () => {
            onChanged();
            return client.invalidateQueries({ queryKey: ['appointments'] });
        },
    });

    return (
        <div className="flex flex-col gap-2">
            {change.isError && (
                <p role="alert" className="text-sm font-semibold text-destructive">
                    Couldn't update the status. Try again.
                </p>
            )}
            {a.status === 'scheduled' && (
                <div className="grid grid-cols-3 gap-2">
                    {ACTIONS.map(({ status, label, icon: Icon }) => (
                        <Button
                            key={status}
                            type="button"
                            variant="secondary"
                            className="h-14 flex-col gap-0.5 rounded-md px-1 md:h-12 md:flex-row md:gap-2 md:rounded-full"
                            disabled={change.isPending}
                            onClick={() => change.mutate(status)}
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
