// Money is whole centavos everywhere except in what the Dentist types and reads.
// Shared by the Worker and the web app.

export const MAX_CENTAVOS = 100_000_000; // ₱1,000,000

// '2,500.50' -> 250050. NaN when it isn't a price. Commas must group thousands, so '2500,50' is
// refused rather than read as ₱250,050.
export function parsePesos(text: string): number {
    const match = /^₱?\s*(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(text.trim());
    if (!match) return NaN;
    const [, pesos, centavos = ''] = match;
    return Number(pesos.replaceAll(',', '')) * 100 + Number(centavos.padEnd(2, '0'));
}

// 250050 -> '₱2,500.50', 250000 -> '₱2,500'
export function formatPesos(centavos: number): string {
    const pesos = Math.floor(centavos / 100).toLocaleString('en-US');
    const rest = centavos % 100;
    return rest === 0 ? `₱${pesos}` : `₱${pesos}.${String(rest).padStart(2, '0')}`;
}
