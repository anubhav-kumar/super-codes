/** White rounded box with an optional title row. */
export default function Card({ title, actions, children, padded = true, className = '' }) {
    return (
        <section className={`rounded-lg border border-line bg-surface ${className}`}>
            {(title || actions) && (
                <div className="flex min-h-11 items-center justify-between gap-3 border-b border-line px-4 py-2">
                    {title && <h2 className="text-base font-semibold text-ink">{title}</h2>}
                    {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
                </div>
            )}
            <div className={padded ? 'p-4' : ''}>{children}</div>
        </section>
    );
}
