// Fills the LOCAL database with a made-up clinic, for trying the app. The data is in mock-data.ts.
//
//   npm run seed:mock                             load it (refuses if it is already loaded)
//   npm run seed:mock -- --reset                  delete the mock Patients and load them again for this week
//   npm run seed:mock -- --persist-to <dir>       a verify run's own database
//
// Local only, with no way around it: the app cannot delete Patients, so fake ones must never reach
// a deployed database. Wrangler is always called with --local, and unknown options are refused.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { RESET_STATEMENTS, insertStatements, mockData } from './mock-data.ts';

function fail(message: string): never {
    console.error(message);
    process.exit(1);
}

function options() {
    try {
        return parseArgs({
            options: { local: { type: 'boolean' }, reset: { type: 'boolean' }, 'persist-to': { type: 'string' } },
        }).values;
    } catch (error) {
        return fail(`${(error as Error).message}\nMock data is local only. Allowed: --reset, --persist-to <dir>. Nothing was changed.`);
    }
}
const { reset, 'persist-to': persistTo } = options();

function d1(...args: string[]): string {
    const persistArgs = persistTo ? ['--persist-to', persistTo] : [];
    const result = spawnSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', ...persistArgs, '--json', ...args], { encoding: 'utf8' });
    if (result.status === 0) return result.stdout;
    const output = `${result.stdout}${result.stderr}`;
    if (output.includes('no such table')) fail('The local database has no tables yet. Run this first:\n\n  npm run db:migrate:local');
    return fail(`${output}\nwrangler failed; no mock data was loaded.`);
}

const [{ results }] = JSON.parse(
    d1(
        '--command',
        "SELECT (SELECT id FROM user WHERE role = 'dentist' ORDER BY created_at LIMIT 1) AS dentistId, (SELECT count(*) FROM patients WHERE id LIKE 'mock-%') AS loaded",
    ),
);
const { dentistId, loaded } = results[0] as { dentistId: string | null; loaded: number };
if (!dentistId) fail('There is no Dentist yet, and every record needs one as its author. Run this first:\n\n  npm run seed:dentist -- --local');
if (loaded > 0 && !reset) {
    fail(
        'The mock data is already loaded. Nothing was changed.\nTo delete the mock Patients, with anything you added to them, and load them again for this week:\n\n  npm run seed:mock -- --reset',
    );
}

const { rows } = mockData(new Date(), dentistId);
const dir = mkdtempSync(join(tmpdir(), 'seed-mock-'));
// On 'exit' rather than in a finally block, which fail() would skip.
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
const file = join(dir, 'seed.sql');
writeFileSync(file, [...(reset ? RESET_STATEMENTS : []), ...insertStatements(rows)].join('\n'));
d1('--file', file);
console.log(`Loaded ${rows.patients.length} mock Patients, ${rows.appointments.length} Appointments and ${rows.treatment_notes.length} Treatment Notes into the local database.`);
