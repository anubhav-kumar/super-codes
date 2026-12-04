/**
 * Orders salary entries and finds the current one (F-19), from the device's today (YYYY-MM-DD).
 *   entries  - every entry, newest effectiveFrom first (ties, which the API rules out, by createdAt newest first)
 *   current  - the entry with the latest effectiveFrom on or before today, or null
 *   upcoming - ids of the entries with an effectiveFrom after today
 * YYYY-MM-DD strings compare correctly as strings.
 */
export function salaryTimeline(items, today) {
    const entries = [...(items || [])].sort(
        (a, b) =>
            String(b.effectiveFrom).localeCompare(String(a.effectiveFrom)) ||
            String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
    );
    const current = entries.find((s) => s.effectiveFrom <= today) || null;
    const upcoming = new Set(entries.filter((s) => s.effectiveFrom > today).map((s) => s.id));
    return { entries, current, upcoming };
}
