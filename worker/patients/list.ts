import { sql, type SQL } from 'drizzle-orm';
import { clinicInstant } from '../clock';
import type { getDb } from '../db/client';
import { present, selectPatients, type PatientColumns } from './search';
import type { Result } from './validate';

const PAGE_SIZE = 50;
const NOT_SEEN_MONTHS = 6;

// Every order the list offers. A Patient with no birthdate, or never seen, comes last both ways.
const ORDERS = {
    'name-asc': sql`p.name_search`,
    'name-desc': sql`p.name_search DESC`,
    'added-desc': sql`p.created_at DESC`,
    'added-asc': sql`p.created_at`,
    youngest: sql`p.birthdate DESC NULLS LAST`,
    oldest: sql`p.birthdate ASC NULLS LAST`,
    'seen-desc': sql`last_seen_at DESC NULLS LAST`,
    'seen-asc': sql`last_seen_at ASC NULLS LAST`,
} satisfies Record<string, SQL>;

export type PatientSort = keyof typeof ORDERS;

export type ListQuery = {
    sort: PatientSort;
    pendingIntake: boolean;
    notSeen: boolean;
    includeArchived: boolean;
    offset: number;
};

const isSort = (value: string): value is PatientSort => Object.hasOwn(ORDERS, value);

export function parseListQuery(query: Record<string, string>): Result<ListQuery> {
    const sort = query.sort ?? 'name-asc';
    const offset = query.offset ?? '0';
    if (!isSort(sort)) return { ok: false, errors: { sort: 'Choose one of the listed orders.' } };
    if (!/^\d{1,9}$/.test(offset)) return { ok: false, errors: { offset: 'Enter a whole number, 0 or more.' } };
    return {
        ok: true,
        value: {
            sort,
            pendingIntake: query.pendingIntake === 'true',
            notSeen: query.notSeen === 'true',
            includeArchived: query.includeArchived === 'true',
            offset: Number(offset),
        },
    };
}

// '2026-08-31' less 6 months is '2026-02-28': a day the shorter month lacks becomes its last day.
function monthsBefore(date: string, months: number): string {
    const [year, month, day] = date.split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
    return new Date(Date.UTC(year, month - 1 - months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

// Unlike "last appointment", a Cancelled or No-show Appointment does not count as being seen.
const lastSeenAt = (now: Date) => sql`(SELECT max(a.start_at) FROM appointments a
    WHERE a.patient_id = p.id AND a.start_at <= ${now.getTime()} AND a.status IN ('scheduled', 'completed'))`;

const nothingBooked = (now: Date) => sql`NOT EXISTS (SELECT 1 FROM appointments a
    WHERE a.patient_id = p.id AND a.start_at > ${now.getTime()} AND a.status = 'scheduled')`;

type Row = PatientColumns & { created_at: number; last_seen_at: number | null };

// One page of Patients. `total` is everyone the filters choose from, `matching` is how many they keep.
export async function listPatients(db: ReturnType<typeof getDb>, q: ListQuery, now: Date, today: string) {
    const scope = q.includeArchived ? sql`1` : sql`p.archived_at IS NULL`;
    const filters = [sql`1`];
    if (q.pendingIntake) filters.push(sql`p.intake_completed_at IS NULL`);
    if (q.notSeen) {
        const cutoff = clinicInstant(monthsBefore(today, NOT_SEEN_MONTHS), '00:00').getTime();
        filters.push(sql`${lastSeenAt(now)} < ${cutoff}`, nothingBooked(now));
    }
    const kept = sql.join(filters, sql` AND `);

    const [rows, [counts]] = await Promise.all([
        // p.id settles ties, so namesakes never repeat or go missing between pages.
        db.all<Row>(sql`${selectPatients(now, sql`, p.created_at, ${lastSeenAt(now)} AS last_seen_at`)}
            WHERE ${scope} AND ${kept}
            ORDER BY ${ORDERS[q.sort]}, p.name_search, p.id
            LIMIT ${PAGE_SIZE} OFFSET ${q.offset}`),
        db.all<{ total: number; matching: number }>(sql`
            SELECT count(*) AS total, count(CASE WHEN ${kept} THEN 1 END) AS matching FROM patients p WHERE ${scope}`),
    ]);

    const end = q.offset + rows.length;
    return {
        results: rows.map((row) => ({
            ...present(row, today),
            addedAt: new Date(row.created_at).toISOString(),
            lastSeenAt: row.last_seen_at === null ? null : new Date(row.last_seen_at).toISOString(),
        })),
        total: counts.total,
        matching: counts.matching,
        nextOffset: rows.length > 0 && end < counts.matching ? end : null,
    };
}
