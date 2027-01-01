import { useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router';
import { treatmentNoteQuery } from '@/lib/queries';

// Opens the Treatment Note of an Appointment that has just been Completed.
export function useOpenNote(appointmentId: string) {
    const client = useQueryClient();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    return () => {
        // On a slow connection the Dentist may have moved on already, and must not be pulled away.
        if (window.location.pathname !== pathname) return;
        // An answer cached while the Appointment was Scheduled would say that a note can't be written.
        client.removeQueries({ queryKey: treatmentNoteQuery(appointmentId).queryKey });
        void navigate(`/appointments/${appointmentId}/note`);
    };
}
