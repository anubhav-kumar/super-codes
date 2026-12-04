/** Label and value pairs. One column on phones, two from md. Empty values show "–". */
const isEmpty = (v) => v === null || v === undefined || v === '' || v === false;

export default function DetailList({ items }) {
    return (
        <dl className="grid gap-x-6 gap-y-3 md:grid-cols-2">
            {items.map(({ label, value, wide }) => (
                <div key={label} className={wide ? 'md:col-span-2' : ''}>
                    <dt className="text-xs font-medium text-ink-muted">{label}</dt>
                    <dd className="mt-0.5 text-sm break-words whitespace-pre-line text-ink">{isEmpty(value) ? '–' : value}</dd>
                </div>
            ))}
        </dl>
    );
}
