import { formatDate } from './format';
import { clinicToday, dayName, dayTitle, formatMinutes, minutesOf } from './schedule';

// '2026-09-29' -> 'Tue, 29 Sep 2026'
export const appointmentDate = (date: string) => `${dayName(date)}, ${formatDate(date)}`;

// ('16:30', 30) -> '4:30 – 5:00 PM', and ('11:45', 30) -> '11:45 AM – 12:15 PM'
export function timeRange(time: string, durationMinutes: number): string {
    const start = formatMinutes(minutesOf(time));
    const end = formatMinutes((minutesOf(time) + durationMinutes) % (24 * 60));
    const sameHalf = start.slice(-2) === end.slice(-2);
    return `${sameHalf ? start.slice(0, -3) : start} – ${end}`;
}

// 'Today, 4:30 – 5:00 PM', or 'Friday 2 Oct, 4:30 – 5:00 PM' on any other day.
export const spokenTime = (date: string, time: string, durationMinutes: number) =>
    `${date === clinicToday() ? 'Today' : dayTitle(date)}, ${timeRange(time, durationMinutes)}`;
