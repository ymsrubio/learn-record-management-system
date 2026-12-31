import { expect, it } from 'vitest';
import { formatDate } from '../web/src/lib/format';

it('prints a full date with its day and month', () => {
    expect(formatDate('2026-03-28')).toBe('28 Mar 2026');
    expect(formatDate('2024-01-01')).toBe('1 Jan 2024');
});

it('prints a bare year as only the year', () => {
    expect(formatDate('2024')).toBe('2024');
});
